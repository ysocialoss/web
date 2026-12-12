
import { dmApi, type DmUser, type SystemEvent, type WireMessage, type WireReaction, type WireReceipt, type WireVote } from "./dm-api";
import {
  DeviceTrustError, decryptMessage, encryptMessage, fingerprint, formatCode, matchDevice,
  verifyDirectory, type DeviceKeys, type EncryptedMessage, type LocalDevice, type ReceivedMessage,
} from "./dm-crypto";
import { acceptRoot, historicalSenderKeys, pinConversation, rememberRemovals, rootStatus, trustedRoot } from "./dm-storage";
import { decodePayload, type MessagePayload } from "./message-payload";
import { ApiError } from "@ysocialoss/shared";

export type DisplayMessage = Pick<ReceivedMessage, "id" | "senderId" | "sequence" | "createdAt">
  & Omit<MessagePayload, "text"> & {
    text: string | null; editedAt: string | null; reactions: WireReaction[]; votes: WireVote[];
    readBy: WireReceipt[]; system: SystemEvent | null;
  };

export type Context = Awaited<ReturnType<typeof readContext>>;

export async function readContext(id: string, device: LocalDevice, signal?: AbortSignal) {
  const { kind, name, members, former, devices, inviteStatus, invitedBy, requestSent, selfOptedOut, peerOptedOut } = await dmApi.context(id, device, signal);
  const self = members.find(({ id }) => id === device.userId);
  const others = members.filter(({ id }) => id !== device.userId);
  if (!self || (kind === "direct" && (others.length !== 1 || members.length !== 2)))
    throw new DeviceTrustError("The conversation participants could not be verified.");
  const own = await verifyDirectory(self.id, devices);
  if (!own || !await trustedRoot(self.id, own.root, false)) {
    throw new DeviceTrustError("This browser’s approval could not be verified.");
  }
  await rememberRemovals(self.id, own);
  if (!own.active.some((entry) => matchDevice(device, entry)))
    throw new DeviceTrustError("This browser’s approval could not be verified.");
  // Direct chats pin their one peer. Group rosters change, and the server announces each change as a system message.
  if (kind === "direct" && !await pinConversation(self.id, id, others[0]!.id))
    throw new DeviceTrustError("The conversation participants could not be verified.");
  const people = await Promise.all(others.map(async (member) => {
    const directory = await verifyDirectory(member.id, devices);
    // A new security code is accepted on its own; the chat shows a note that it changed.
    const trusted = directory ? await acceptRoot(self.id, directory.root) : false;
    if (directory && trusted) await rememberRemovals(self.id, directory);
    const identity = directory && !trusted ? await rootStatus(self.id, directory.root) : undefined;
    const code = directory ? formatCode(await fingerprint(directory.root)) : "";
    return { member, directory, trusted, identity, code };
  }));
  // Former members only ever send old messages, so their keys are used to read, never to encrypt.
  const departed = await Promise.all(former.map(async (person) => {
    const directory = await verifyDirectory(person.id, devices);
    return { directory, trusted: directory ? await acceptRoot(self.id, directory.root) : false };
  }));
  const senderKeys = new Map<string, DeviceKeys>(own.verified);
  for (const { directory, trusted } of [...people, ...departed]) {
    if (!directory) continue;
    for (const [key, sender] of await historicalSenderKeys(self.id, directory, devices)) senderKeys.set(key, sender);
    if (trusted) for (const [key, sender] of directory.verified) senderKeys.set(key, sender);
  }
  // The person whose security code can't be trusted, else the first other member, drives the code panel.
  const focus = people.find(({ identity }) => identity) ?? people[0];
  const theirs = focus?.directory;
  const receiving = people.filter(({ member }) => member.receives);
  return {
    id, kind, name, self, members, former, others, people, own, theirs,
    peer: focus?.member ?? self,
    /** Devices other than our own that every send must be encrypted for. */
    recipients: receiving.flatMap(({ directory }) => directory?.active ?? []),
    /** Receiving members with no verified device; a direct chat can't send until its peer has one. */
    unreachable: receiving.filter(({ directory }) => !directory?.active.length).map(({ member }) => member),
    inviteStatus, invitedBy, requestSent, selfOptedOut, peerOptedOut, senderKeys,
    peerIdentity: focus?.identity,
    peerCode: theirs ? formatCode(await fingerprint(theirs.root)) : "",
  };
}

/** Everyone who has been in the chat by id, so names resolve for people who since left too. */
export function memberById(context: Pick<Context, "members" | "former">) {
  return new Map<string, DmUser>([...context.former, ...context.members].map((person) => [person.id, person]));
}

export async function decryptPage(id: string, device: LocalDevice, context: Context, messages: WireMessage[]) {
  return Promise.all(messages.map(async (message): Promise<DisplayMessage> => {
    const { id: messageId, senderId, sequence, createdAt, editedAt, reactions, votes, readBy, envelope } = message;
    const system = message.system && message.call ? { ...message.system, call: message.call } : message.system;
    const unreadable = { id: messageId, senderId, sequence, createdAt, editedAt, reactions, votes, readBy, system, text: null };
    const sender = context.senderKeys.get(message.senderDeviceId);
    if (message.kind === "system" || !sender || !envelope) return unreadable;
    try {
      return { ...unreadable, ...decodePayload(await decryptMessage(id, device, sender, { ...message, envelope })) };
    } catch {
      return unreadable;
    }
  }));
}

export async function transmitMessage({ id, device, signal, peerId, messageId, payload, send, onStale }: {
  id: string;
  device: LocalDevice;
  signal: AbortSignal;
  peerId?: string;
  messageId: string;
  payload: string;
  send: (body: EncryptedMessage, signal: AbortSignal) => Promise<unknown>;
  onStale?: () => void;
}) {
  for (let attempt = 0; ; attempt++) {
    const next = await readContext(id, device, signal);
    if (peerId && next.kind === "direct" && next.peer.id !== peerId)
      throw new DeviceTrustError("The conversation participants changed. This conversation is locked.");
    if (next.peerIdentity) {
      onStale?.();
      throw new DeviceTrustError(next.kind === "group"
        ? `@${next.peer.handle}’s security code could not be verified.`
        : "The contact’s security code could not be verified.");
    }
    if (next.kind === "direct" && next.unreachable.length) throw new Error("The other person needs a verified device to receive messages.");
    const body = await encryptMessage(id, messageId, device, [...next.own.active, ...next.recipients], payload);
    try {
      await send(body, signal);
      return next;
    } catch (error) {
      if (attempt || !(error instanceof ApiError) || error.message !== "dm_device_roster_changed") throw error;
    }
  }
}
