import { dmApi } from "./dm-api";
import { rewrapEnvelope, rewrapForDevice, type DeviceKeys, type LocalDevice } from "./dm-crypto";

const chunk = 16;

export async function backfillDevice(
  actor: LocalDevice,
  target: DeviceKeys,
  { signal, onShared }: { signal?: AbortSignal; onShared?: (count: number) => void } = {},
) {
  let after: string | undefined;
  let shared = 0;
  for (;;) {
    signal?.throwIfAborted();
    const page = await dmApi.backfill(actor, target.id, after, signal);
    const items: { messageId: string; envelope: string }[] = [];
    for (let start = 0; start < page.messages.length; start += chunk) {
      const results = await Promise.allSettled(page.messages.slice(start, start + chunk).map(async (message) => ({
        messageId: message.id,
        envelope: await rewrapEnvelope(actor, target, message),
      })));
      for (const result of results) if (result.status === "fulfilled") items.push(result.value);
    }
    signal?.throwIfAborted();
    if (items.length) {
      shared += (await dmApi.uploadEnvelopes(actor, target.id, items, signal)).stored;
      onShared?.(shared);
    }
    const last = page.messages.at(-1);
    if (!page.more || !last) return shared;
    after = last.sequence;
  }
}

export async function shareGroupHistory(
  actor: LocalDevice,
  conversationId: string,
  target: DeviceKeys,
  { signal }: { signal?: AbortSignal } = {},
) {
  let after: string | undefined;
  let shared = 0;
  for (;;) {
    signal?.throwIfAborted();
    const page = await dmApi.groupBackfill(actor, conversationId, target.id, after, signal);
    const items: { messageId: string; envelope: string }[] = [];
    for (let start = 0; start < page.messages.length; start += chunk) {
      const results = await Promise.allSettled(page.messages.slice(start, start + chunk).map(async (message) => ({
        messageId: message.id,
        envelope: await rewrapForDevice(actor, target, message),
      })));
      for (const result of results) if (result.status === "fulfilled") items.push(result.value);
    }
    signal?.throwIfAborted();
    if (items.length) shared += (await dmApi.uploadGroupEnvelopes(actor, conversationId, target.id, items, signal)).stored;
    const last = page.messages.at(-1);
    if (!page.more || !last) return shared;
    after = last.sequence;
  }
}
