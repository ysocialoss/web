import { useSyncExternalStore } from "react";
import type {
  AudioProcessorOptions,
  Participant,
  RemoteParticipant,
  RemoteTrack,
  Room,
} from "livekit-client";
import { ApiError } from "@ysocialoss/shared";
import { api, errorMessage, retryRequest } from "./api";
import { createAttributeSync, type AttributeSync } from "./attribute-sync";
import { microphoneErrorMessage } from "./microphone";
import { getVoiceVolume, subscribeVoiceVolume } from "./voice-volume";
import { stopVoice } from "./voice-playback";
import { createActivityDetector, type ActivityDetector } from "./voice-activity";
import { getDevicePrefs, subscribeDevicePrefs } from "./voice-devices";
import { playCallSound } from "./call-sounds";

/**
 * The one live voice chat this tab is in. It lives outside React on purpose:
 * route changes, remounts and hidden tabs never touch the connection.
 */
export type VoiceChatPerson = {
  id: string;
  name: string;
  handle: string;
  avatarUrl: string | null;
  local: boolean;
  speaking: boolean;
  muted: boolean;
  /** Hears nobody (and is muted). Set by the person themselves. */
  deafened: boolean;
  /** Muted for everyone by the host. */
  hostMuted: boolean;
  /** Who in the room voted to remove this person. */
  kickVoters: string[];
  /** This tab's own playback settings for the person (0-4, where 1 is normal). */
  volume: number;
  mutedForMe: boolean;
};
export type VoiceChatStatus = "idle" | "connecting" | "live" | "reconnecting" | "ended" | "error";
export type VoiceChatSession = {
  status: VoiceChatStatus;
  postId: string | null;
  dmId: string | null;
  title: string;
  hostId: string | null;
  muted: boolean;
  deafened: boolean;
  /** The host muted us: the mic stays off until they undo it. */
  hostMuted: boolean;
  people: VoiceChatPerson[];
  /** The browser blocked autoplay; a click on "Enable audio" fixes it. */
  audioBlocked: boolean;
  startedAt: number | null;
  error: string;
};

const idle: VoiceChatSession = {
  status: "idle",
  postId: null,
  dmId: null,
  title: "",
  hostId: null,
  muted: false,
  deafened: false,
  hostMuted: false,
  people: [],
  audioBlocked: false,
  startedAt: null,
  error: "",
};

let state = idle;
let room: Room | null = null;
// Bumped on every join/leave, so late async work from an old session is ignored.
let generation = 0;
let audioHost: HTMLDivElement | null = null;
let stopVolume: (() => void) | null = null;
let detector: ActivityDetector | null = null;
let deafened = false;
// Whether the mic was on before deafening, so undeafening can bring it back.
let micBeforeDeafen = false;
let sessionAbort = new AbortController();
let deafenSync: AttributeSync | null = null;
const listeners = new Set<() => void>();

function commit(next: Partial<VoiceChatSession>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useVoiceChat() {
  return useSyncExternalStore(subscribe, () => state, () => idle);
}

export function useVoiceChatSelector<T>(select: (session: VoiceChatSession) => T) {
  return useSyncExternalStore(subscribe, () => select(state), () => select(idle));
}

export function currentVoiceChat() {
  return state;
}

let available = true;
let availabilityChecked = false;
const availabilityListeners = new Set<() => void>();

function setAvailable(next: boolean) {
  if (available === next) return;
  available = next;
  for (const listener of availabilityListeners) listener();
}

function subscribeAvailability(listener: () => void) {
  availabilityListeners.add(listener);
  if (!availabilityChecked) {
    availabilityChecked = true;
    api.voiceChatsAvailable().then(
      (result) => setAvailable(result.available),
      () => {
        availabilityChecked = false;
      },
    );
  }
  return () => {
    availabilityListeners.delete(listener);
  };
}

export function useVoiceChatsAvailable() {
  return useSyncExternalStore(subscribeAvailability, () => available, () => true);
}

export function noteVoiceChatFailure(cause: unknown) {
  if (cause instanceof ApiError && cause.message === "voice_chats_unavailable") setAvailable(false);
}

const isActive = (status: VoiceChatStatus) =>
  status === "connecting" || status === "live" || status === "reconnecting";

export const MAX_PERSON_VOLUME = 4;

// Per-person volume and "mute for me", remembered on this device across chats.
type PersonPrefs = { volume: number; muted: boolean };
const prefsKey = "ysocial:voice-chat-people";
let prefs: Record<string, PersonPrefs> = (() => {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(prefsKey) ?? "{}");
    return value && typeof value === "object" ? (value as Record<string, PersonPrefs>) : {};
  } catch {
    return {};
  }
})();
const prefsFor = (id: string): PersonPrefs => {
  const saved = prefs[id];
  return {
    volume: typeof saved?.volume === "number" && saved.volume >= 0 && saved.volume <= MAX_PERSON_VOLUME ? saved.volume : 1,
    muted: saved?.muted === true,
  };
};
function savePrefs(id: string, next: Partial<PersonPrefs>) {
  const merged = { ...prefsFor(id), ...next };
  prefs = { ...prefs };
  if (merged.volume === 1 && !merged.muted) delete prefs[id];
  else prefs[id] = merged;
  try {
    window.localStorage.setItem(prefsKey, JSON.stringify(prefs));
  } catch {
    // Private mode: the setting still applies for this chat.
  }
}

function parseVoters(value: string | undefined) {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function person(participant: Participant, local: boolean): VoiceChatPerson {
  let handle = "";
  let avatarUrl: string | null = null;
  try {
    const meta: unknown = participant.metadata ? JSON.parse(participant.metadata) : null;
    if (meta && typeof meta === "object") {
      if ("handle" in meta && typeof meta.handle === "string") handle = meta.handle;
      if ("avatarUrl" in meta && typeof meta.avatarUrl === "string") avatarUrl = meta.avatarUrl;
    }
  } catch {
    // Metadata is ours, but a bad value must not break the list.
  }
  const { attributes } = participant;
  const mine = prefsFor(participant.identity);
  return {
    id: participant.identity,
    name: participant.name || handle || "Someone",
    handle,
    avatarUrl,
    local,
    speaking: detector ? detector.isSpeaking(participant.identity) : participant.isSpeaking,
    muted: !participant.isMicrophoneEnabled,
    deafened: local ? deafened : attributes.deafened === "1",
    hostMuted: attributes.hostMuted === "1",
    kickVoters: parseVoters(attributes.kickVotes),
    volume: mine.volume,
    mutedForMe: mine.muted,
  };
}

// Recomputed only on join/leave/mute/speaker/attribute events, never per audio frame.
function syncPeople() {
  if (!room) return;
  const local = room.localParticipant;
  const present = new Set([local.identity, ...room.remoteParticipants.keys()]);
  const people = [
    person(local, true),
    ...[...room.remoteParticipants.values()].map((participant) => person(participant, false)),
  ].map((entry) => ({ ...entry, kickVoters: entry.kickVoters.filter((id) => present.has(id)) }));
  const next = {
    people: samePeople(state.people, people) ? state.people : people,
    muted: !local.isMicrophoneEnabled,
    deafened,
    hostMuted: local.attributes.hostMuted === "1" || !local.permissions?.canPublish,
    audioBlocked: !room.canPlaybackAudio,
  };
  if ((Object.keys(next) as (keyof typeof next)[]).every((key) => state[key] === next[key])) return;
  commit(next);
}

function samePeople(before: VoiceChatPerson[], after: VoiceChatPerson[]) {
  return (
    before.length === after.length &&
    before.every((person, index) => {
      const other = after[index];
      return (Object.keys(person) as (keyof VoiceChatPerson)[]).every((key) =>
        key === "kickVoters" ? person.kickVoters.join() === other.kickVoters.join() : person[key] === other[key],
      );
    })
  );
}

// Everyone's loudness: the app-wide voice volume × this person's own slider, or silence.
function applyVolume(participant: RemoteParticipant) {
  const { level, muted } = getVoiceVolume("voice-chat");
  const mine = prefsFor(participant.identity);
  participant.setVolume(deafened || muted || mine.muted ? 0 : level * mine.volume);
}
function applyVolumes() {
  for (const participant of room?.remoteParticipants.values() ?? []) applyVolume(participant);
}

function ensureAudioHost() {
  if (audioHost) return audioHost;
  audioHost = document.createElement("div");
  audioHost.hidden = true;
  audioHost.dataset.voiceChatAudio = "";
  document.body.append(audioHost);
  stopVolume = subscribeVoiceVolume(applyVolumes);
  detector = createActivityDetector(syncPeople);
  return audioHost;
}

function teardownAudio() {
  stopVolume?.();
  stopVolume = null;
  detector?.close();
  detector = null;
  audioHost?.remove();
  audioHost = null;
}

function onPageHide() {
  void room?.disconnect();
}

function onBeforeUnload(event: BeforeUnloadEvent) {
  if (!isActive(state.status)) return;
  event.preventDefault();
  // Older browsers need a return value to show the prompt.
  event.returnValue = "";
}

type Target = { postId: string } | { dmId: string };

const TICKET_TIMEOUT_MS = 20_000;
const RETRYABLE_STATUSES = new Set([0, 408, 409, 425, 429, 500, 502, 503, 504]);
const retryableVoiceWrite = (error: unknown) => error instanceof ApiError && RETRYABLE_STATUSES.has(error.status);

function fetchTicket(target: Target, start: boolean, session: AbortSignal) {
  const signal = AbortSignal.any([session, AbortSignal.timeout(TICKET_TIMEOUT_MS)]);
  return retryRequest(
    () => ("dmId" in target ? api.dmCallJoin(target.dmId, start, signal) : api.voiceChatToken(target.postId, signal)),
    { context: "voice-chat-ticket", signal, maxDelayMs: 4000 },
  );
}

function sendDeafened(target: Target, next: boolean) {
  return "dmId" in target ? api.setDmCallDeafened(target.dmId, next) : api.setVoiceChatDeafened(target.postId, next);
}

async function connect(target: Target, mine: number, start = false) {
  const [{ Room, RoomEvent, AudioPresets, DisconnectReason, Track }, ticket] = await Promise.all([
    // Loaded on first join only, so the main bundle stays small.
    import("livekit-client"),
    fetchTicket(target, start, sessionAbort.signal),
  ]);
  if (mine !== generation) return;
  const next = new Room({
    adaptiveStream: true,
    dynacast: true,
    // Plays everyone through one Web Audio graph, so per-person volume can go past 100%.
    webAudioMix: true,
    disconnectOnPageLeave: false,
    audioOutput: { deviceId: getDevicePrefs().output || undefined },
    audioCaptureDefaults: {
      deviceId: getDevicePrefs().input || undefined,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      channelCount: 1,
    },
    publishDefaults: {
      audioPreset: AudioPresets.speech,
      // Silence costs nothing, and redundant packets hide loss on bad networks.
      dtx: true,
      red: true,
      stopMicTrackOnMute: false,
    },
  });
  room = next;
  appliedInput = getDevicePrefs().input;
  appliedOutput = getDevicePrefs().output;
  const host = ensureAudioHost();
  next
    .on(RoomEvent.TrackSubscribed, (track: RemoteTrack, _publication, participant: RemoteParticipant) => {
      if (track.kind !== Track.Kind.Audio) return;
      host.append(track.attach());
      applyVolume(participant);
      detector?.watch(participant.identity, track.mediaStream ?? new MediaStream([track.mediaStreamTrack]));
    })
    .on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack, _publication, participant: RemoteParticipant) => {
      for (const element of track.detach()) element.remove();
      if (track.kind === Track.Kind.Audio) detector?.unwatch(participant.identity);
    })
    .on(RoomEvent.ParticipantConnected, (participant: RemoteParticipant) => {
      applyVolume(participant);
      if (state.status === "live") playCallSound("join");
      syncPeople();
    })
    .on(RoomEvent.ParticipantDisconnected, () => {
      if (state.status === "live") playCallSound("leave");
      syncPeople();
    })
    .on(RoomEvent.TrackMuted, syncPeople)
    .on(RoomEvent.TrackUnmuted, syncPeople)
    .on(RoomEvent.LocalTrackPublished, (publication) => {
      const local = publication.track;
      if (local && local.kind === Track.Kind.Audio)
        detector?.watch(next.localParticipant.identity, local.mediaStream ?? new MediaStream([local.mediaStreamTrack]));
      void applyInputGain();
      syncPeople();
    })
    .on(RoomEvent.LocalTrackUnpublished, (publication) => {
      if (publication.kind === Track.Kind.Audio) detector?.unwatch(next.localParticipant.identity);
      syncPeople();
    })
    .on(RoomEvent.ActiveSpeakersChanged, syncPeople)
    .on(RoomEvent.ParticipantAttributesChanged, syncPeople)
    .on(RoomEvent.ParticipantPermissionsChanged, (_before, participant: Participant) => {
      // The host muted or unmuted us. Muting takes the mic away; unmuting leaves it off
      // until we choose to talk again.
      if (participant === next.localParticipant && !next.localParticipant.permissions?.canPublish)
        void next.localParticipant.setMicrophoneEnabled(false).catch(() => undefined);
      syncPeople();
    })
    .on(RoomEvent.AudioPlaybackStatusChanged, syncPeople)
    .on(RoomEvent.Reconnecting, () => commit({ status: "reconnecting" }))
    .on(RoomEvent.Reconnected, () => {
      commit({ status: "live" });
      // A full reconnect makes a new participant from the token, without our server-set attributes.
      deafenSync?.reset();
      syncPeople();
    })
    .on(RoomEvent.MediaDevicesError, (error: Error) => commit({ error: microphoneErrorMessage(error) }))
    .on(RoomEvent.Disconnected, (reason?: number) => {
      // Rooms we dropped ourselves (leave, failed attempts) set `room` elsewhere first.
      if (mine !== generation || room !== next) return;
      room = null;
      if (reason === DisconnectReason.CLIENT_INITIATED) return;
      if (reason === DisconnectReason.ROOM_DELETED) {
        finish({ status: "ended", error: "" });
        return;
      }
      if (reason === DisconnectReason.DUPLICATE_IDENTITY) {
        finish({ status: "error", error: "You joined this voice chat from another tab or device." });
        return;
      }
      if (reason === DisconnectReason.PARTICIPANT_REMOVED) {
        finish({ status: "error", error: "You were removed from this voice chat." });
        return;
      }
      // LiveKit gave up on its own reconnects (long network loss). Try again with a fresh token.
      void rejoin(target, mine);
    });
  await next.prepareConnection(ticket.url, ticket.token).catch(() => undefined);
  await next.connect(ticket.url, ticket.token);
  if (mine !== generation) {
    await next.disconnect();
    return;
  }
  deafenSync?.reset();
  if (!deafened && next.localParticipant.permissions?.canPublish !== false) {
    try {
      await next.localParticipant.setMicrophoneEnabled(true);
    } catch (error) {
      // Listening still works without a microphone.
      commit({ error: microphoneErrorMessage(error) });
    }
  }
  // Join is a click, so playback is allowed; this also unlocks Safari.
  await next.startAudio().catch(() => undefined);
  detector?.resume();
  const first = state.startedAt === null;
  commit({ status: "live", startedAt: state.startedAt ?? Date.now() });
  if (first) playCallSound("join");
  syncPeople();
}

async function rejoin(target: Target, mine: number) {
  commit({ status: "reconnecting" });
  for (let attempt = 0; attempt < 6; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, Math.min(1000 * 2 ** attempt, 15_000)));
    if (mine !== generation) return;
    if (!navigator.onLine) {
      attempt--;
      await new Promise<void>((resolve) => window.addEventListener("online", () => resolve(), { once: true }));
      continue;
    }
    try {
      await connect(target, mine);
      return;
    } catch (error) {
      const failed = room;
      room = null;
      void failed?.disconnect();
      if (error instanceof ApiError && [403, 404, 410].includes(error.status)) {
        finish(error.status === 410 ? { status: "ended", error: "" } : { status: "error", error: errorMessage(error) });
        return;
      }
    }
  }
  if (mine === generation) finish({ status: "error", error: "Lost the connection to the voice chat." });
}

function finish(next: Partial<VoiceChatSession>) {
  if (state.startedAt !== null) playCallSound("leave");
  window.removeEventListener("beforeunload", onBeforeUnload);
  window.removeEventListener("pagehide", onPageHide);
  teardownAudio();
  deafenSync?.stop();
  deafenSync = null;
  deafened = false;
  commit({ ...next, people: [], muted: false, deafened: false, hostMuted: false, audioBlocked: false, startedAt: null });
}

export function joinVoiceChat(chat: { postId: string; title: string; hostId: string }) {
  return enter({ postId: chat.postId }, { title: chat.title, hostId: chat.hostId }, false);
}

export function joinDmCall(call: { conversationId: string; title: string }, start: boolean) {
  return enter({ dmId: call.conversationId }, { title: call.title, hostId: null }, start);
}

async function enter(target: Target, info: { title: string; hostId: string | null }, start: boolean) {
  const postId = "postId" in target ? target.postId : null;
  const dmId = "dmId" in target ? target.dmId : null;
  if (isActive(state.status) && state.postId === postId && state.dmId === dmId) return;
  await leaveVoiceChat();
  const mine = ++generation;
  deafenSync = createAttributeSync({
    read: () => deafened,
    send: (next) => sendDeafened(target, next),
    initial: false,
    retryable: retryableVoiceWrite,
  });
  stopVoice();
  state = { ...idle, status: "connecting", postId, dmId, title: info.title, hostId: info.hostId };
  for (const listener of listeners) listener();
  window.addEventListener("beforeunload", onBeforeUnload);
  window.addEventListener("pagehide", onPageHide);
  try {
    await connect(target, mine, start);
  } catch (error) {
    if (mine !== generation) return;
    const current = room;
    room = null;
    await current?.disconnect();
    finish({
      status: error instanceof ApiError && error.status === 410 ? "ended" : "error",
      error: error instanceof ApiError || !(error instanceof Error) ? errorMessage(error) : "Could not connect to the voice chat. Try again.",
    });
  }
}

export async function leaveVoiceChat() {
  generation++;
  sessionAbort.abort();
  sessionAbort = new AbortController();
  const current = room;
  room = null;
  finish({});
  state = idle;
  for (const listener of listeners) listener();
  await current?.disconnect();
}

/** Clears an "ended" or "error" notice. */
export function dismissVoiceChat() {
  if (isActive(state.status)) return;
  state = idle;
  for (const listener of listeners) listener();
}

let appliedInput = "";
let appliedOutput = "";
let gainProcessor: ReturnType<typeof createInputGain> | null = null;

function createInputGain() {
  let context: AudioContext | null = null;
  let gain: GainNode | null = null;
  let destination: MediaStreamAudioDestinationNode | null = null;
  const processor = {
    name: "input-gain",
    processedTrack: undefined as MediaStreamTrack | undefined,
    build(options: AudioProcessorOptions) {
      context = options.audioContext;
      const source = context.createMediaStreamSource(new MediaStream([options.track]));
      gain = context.createGain();
      gain.gain.value = getDevicePrefs().gain;
      destination = context.createMediaStreamDestination();
      source.connect(gain).connect(destination);
      processor.processedTrack = destination.stream.getAudioTracks()[0];
    },
    async init(options: AudioProcessorOptions) {
      processor.build(options);
    },
    async restart(options: AudioProcessorOptions) {
      await processor.destroy();
      processor.build(options);
    },
    async destroy() {
      destination?.disconnect();
      gain?.disconnect();
      gain = null;
      destination = null;
      processor.processedTrack = undefined;
    },
    setGain(value: number) {
      if (gain) gain.gain.value = value;
    },
  };
  return processor;
}

async function applyInputGain() {
  const publication = room ? [...room.localParticipant.audioTrackPublications.values()][0] : undefined;
  const track = publication?.audioTrack;
  if (!track) return;
  const wanted = getDevicePrefs().gain;
  try {
    if (wanted === 1 && !gainProcessor) return;
    if (!gainProcessor) {
      gainProcessor = createInputGain();
      await track.setProcessor(gainProcessor);
    }
    gainProcessor.setGain(wanted);
  } catch {
    gainProcessor = null;
  }
}

function applyDevices() {
  const target = room;
  if (!target) return;
  const prefs = getDevicePrefs();
  if (prefs.input !== appliedInput) {
    appliedInput = prefs.input;
    void target.switchActiveDevice("audioinput", prefs.input || "default").catch(() => undefined);
  }
  if (prefs.output !== appliedOutput) {
    appliedOutput = prefs.output;
    void target.switchActiveDevice("audiooutput", prefs.output || "default").catch(() => undefined);
  }
  void applyInputGain();
}

subscribeDevicePrefs(applyDevices);

export function currentMicTrack() {
  const publication = room ? [...room.localParticipant.audioTrackPublications.values()][0] : undefined;
  return publication?.audioTrack?.mediaStreamTrack ?? null;
}

async function setMic(enabled: boolean) {
  if (!room) return;
  try {
    await room.localParticipant.setMicrophoneEnabled(enabled);
    commit({ error: "" });
  } catch (error) {
    commit({ error: microphoneErrorMessage(error) });
  }
}

export async function toggleVoiceChatMute() {
  if (!room) return;
  const enabled = room.localParticipant.isMicrophoneEnabled;
  if (!enabled && state.hostMuted) {
    commit({ error: "The host muted you." });
    return;
  }
  // Talking means hearing again, like in any voice app.
  const undeafened = !enabled && deafened;
  if (enabled) playCallSound("mute");
  if (undeafened) await setDeafened(false);
  await setMic(!enabled);
  if (!enabled && !undeafened && room && room.localParticipant.isMicrophoneEnabled) playCallSound("unmute");
  syncPeople();
}

async function setDeafened(next: boolean) {
  if (!room || deafened === next) return;
  deafened = next;
  applyVolumes();
  playCallSound(next ? "deafen" : "undeafen");
  if (next) {
    micBeforeDeafen = room.localParticipant.isMicrophoneEnabled;
    if (micBeforeDeafen) await setMic(false);
  } else if (micBeforeDeafen && !state.hostMuted) {
    await setMic(true);
  }
  syncPeople();
  void deafenSync?.flush();
}

export function toggleVoiceChatDeafen() {
  return setDeafened(!deafened);
}

/** This tab's loudness for one person, 0-4 (1 is normal). Remembered on this device. */
export function setPersonVolume(id: string, volume: number) {
  savePrefs(id, { volume: Math.min(MAX_PERSON_VOLUME, Math.max(0, volume)), ...(volume > 0 ? { muted: false } : {}) });
  const participant = room?.remoteParticipants.get(id);
  if (participant) applyVolume(participant);
  syncPeople();
}

export function togglePersonMutedForMe(id: string) {
  savePrefs(id, { muted: !prefsFor(id).muted });
  const participant = room?.remoteParticipants.get(id);
  if (participant) applyVolume(participant);
  syncPeople();
}

export async function enableVoiceChatAudio() {
  await room?.startAudio();
  syncPeople();
}

async function act(run: (postId: string) => Promise<unknown>) {
  const postId = state.postId;
  if (!postId) return;
  try {
    await run(postId);
  } catch (error) {
    commit({ error: errorMessage(error) });
  }
}

export async function endVoiceChat() {
  await act(async (postId) => {
    await api.endVoiceChat(postId);
    await leaveVoiceChat();
  });
}

/** Host only: removes someone for good. */
export const kickFromVoiceChat = (userId: string) =>
  act((postId) => api.removeFromVoiceChat(postId, userId));

/** Host only: mutes someone for everyone. */
export const setHostMuted = (userId: string, muted: boolean) =>
  act((postId) => api.hostMuteInVoiceChat(postId, userId, muted));

export const voteToKick = (userId: string, vote: boolean) =>
  act((postId) => api.voteToKickFromVoiceChat(postId, userId, vote));

/** How many votes remove someone: three quarters of the others, and at least two. */
export function kickVotesNeeded(people: number) {
  const others = people - 1;
  const needed = Math.max(2, Math.ceil(others * 0.75));
  return others >= needed ? needed : null;
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    window.removeEventListener("beforeunload", onBeforeUnload);
    window.removeEventListener("pagehide", onPageHide);
    generation++;
    void room?.disconnect();
    room = null;
  });
}
