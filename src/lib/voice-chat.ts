import { useSyncExternalStore } from "react";
import type {
  AudioProcessorOptions,
  LocalTrackPublication,
  Participant,
  RemoteParticipant,
  RemoteTrack,
  RemoteTrackPublication,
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
import { playCallSound, preloadCallSounds } from "./call-sounds";
import {
  MAX_PREVIEW_STREAMS,
  MAX_WATCHED_STREAMS,
  PREVIEW_LAYER,
  captureSize,
  hasPreviewLayer,
  parseWatching,
  pruneWatching,
  sameIds,
  saveScreenShareQuality,
  screenShareQuality,
  type ScreenShareQualityId,
} from "./screen-share";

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
  streaming: boolean;
  watching: string[];
};
export type VoiceChatStream = { ownerId: string; local: boolean; hasAudio: boolean; ready: boolean };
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
  sharing: boolean;
  streams: VoiceChatStream[];
  watching: string[];
  pendingShare: MediaStream | null;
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
  sharing: false,
  streams: [],
  watching: [],
  pendingShare: null,
};

let state = idle;
let kit: typeof import("livekit-client") | null = null;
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
let watchingSync: AttributeSync | null = null;
let watching: string[] = [];
const missingStreams = new Map<string, number>();
let watchGrace: ReturnType<typeof setTimeout> | undefined;
let screen: { video: MediaStreamTrack; audio: MediaStreamTrack | null } | null = null;
const listeners = new Set<() => void>();

function commit(next: Partial<VoiceChatSession>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

let micError = "";

function micLive() {
  const track = room && kit ? room.localParticipant.getTrackPublication(kit.Track.Source.Microphone)?.track : undefined;
  return track?.mediaStreamTrack.readyState === "live";
}

function reportMicError(error: unknown) {
  if (micLive()) return;
  micError = microphoneErrorMessage(error);
  commit({ error: micError });
}

function clearMicError() {
  if (micError && state.error === micError) commit({ error: "" });
  micError = "";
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
    streaming: kit ? Boolean(participant.getTrackPublication(kit.Track.Source.ScreenShare)) : false,
    watching: local ? watching : parseWatching(attributes.watching),
  };
}

function streamOf(participant: Participant, local: boolean): VoiceChatStream | null {
  if (!kit) return null;
  const video = participant.getTrackPublication(kit.Track.Source.ScreenShare);
  if (!video) return null;
  return {
    ownerId: participant.identity,
    local,
    hasAudio: Boolean(participant.getTrackPublication(kit.Track.Source.ScreenShareAudio)),
    ready: Boolean(video.videoTrack),
  };
}

const sameStreams = (a: VoiceChatStream[], b: VoiceChatStream[]) =>
  a.length === b.length &&
  a.every((stream, index) => (Object.keys(stream) as (keyof VoiceChatStream)[]).every((key) => stream[key] === b[index][key]));

// Recomputed only on join/leave/mute/speaker/attribute events, never per audio frame.
function syncPeople() {
  if (!room) return;
  const local = room.localParticipant;
  const remotes = [...room.remoteParticipants.values()];
  const present = new Set([local.identity, ...room.remoteParticipants.keys()]);
  const streams = [streamOf(local, true), ...remotes.map((participant) => streamOf(participant, false))].filter(
    (stream): stream is VoiceChatStream => stream !== null,
  );
  const live = new Set(streams.filter((stream) => !stream.local).map((stream) => stream.ownerId));
  const { kept, recheckIn } = pruneWatching(watching, live, missingStreams, Date.now());
  clearTimeout(watchGrace);
  watchGrace = recheckIn === null ? undefined : setTimeout(syncPeople, recheckIn + 50);
  if (!sameIds(kept, watching)) {
    watching = kept;
    applySubscriptions();
    void watchingSync?.flush();
  }
  const people = [
    person(local, true),
    ...remotes.map((participant) => person(participant, false)),
  ].map((entry) => ({ ...entry, kickVoters: entry.kickVoters.filter((id) => present.has(id)) }));
  const next = {
    people: samePeople(state.people, people) ? state.people : people,
    muted: !local.isMicrophoneEnabled,
    deafened,
    hostMuted: local.attributes.hostMuted === "1" || !local.permissions?.canPublish,
    audioBlocked: !room.canPlaybackAudio,
    sharing: streams.some((stream) => stream.local),
    streams: sameStreams(state.streams, streams) ? state.streams : streams,
    watching: sameIds(state.watching, watching) ? state.watching : watching,
  };
  if ((Object.keys(next) as (keyof typeof next)[]).every((key) => state[key] === next[key])) return;
  commit(next);
}

function samePeople(before: VoiceChatPerson[], after: VoiceChatPerson[]) {
  return (
    before.length === after.length &&
    before.every((person, index) => {
      const other = after[index];
      return (Object.keys(person) as (keyof VoiceChatPerson)[]).every((key) => {
        const value = person[key];
        const otherValue = other[key];
        return Array.isArray(value) && Array.isArray(otherValue) ? sameIds(value, otherValue) : value === otherValue;
      });
    })
  );
}

// Everyone's loudness: the app-wide voice volume × this person's own slider, or silence.
function applyVolume(participant: RemoteParticipant) {
  const { level, muted } = getVoiceVolume("voice-chat");
  const mine = prefsFor(participant.identity);
  participant.setVolume(deafened || muted || mine.muted ? 0 : level * mine.volume);
  if (!kit) return;
  const streams = getVoiceVolume("streams");
  participant.setVolume(deafened || muted || streams.muted ? 0 : level * streams.level, kit.Track.Source.ScreenShareAudio);
}

function setDesired(publication: RemoteTrackPublication, want: boolean) {
  if (publication.isDesired !== want) publication.setSubscribed(want);
}

function applySubscriptions() {
  if (!room || !kit) return;
  const { Source } = kit.Track;
  const { LOW, HIGH } = kit.VideoQuality;
  let previews = 0;
  for (const participant of room.remoteParticipants.values()) {
    const watched = watching.includes(participant.identity);
    for (const publication of participant.trackPublications.values()) {
      if (publication.source === Source.Microphone) setDesired(publication, true);
      else if (publication.source === Source.ScreenShareAudio) setDesired(publication, watched);
      else if (publication.source === Source.ScreenShare) {
        const want = watched || previews < MAX_PREVIEW_STREAMS;
        if (want && !watched) previews++;
        setDesired(publication, want);
        const quality = watched ? HIGH : LOW;
        if (want && publication.videoQuality !== quality) publication.setVideoQuality(quality);
      }
    }
  }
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

function sendWatching(target: Target, next: string[]) {
  return "dmId" in target ? api.setDmCallWatching(target.dmId, next) : api.setVoiceChatWatching(target.postId, next);
}

async function connect(target: Target, mine: number, start = false) {
  const [livekit, ticket] = await Promise.all([
    // Loaded on first join only, so the main bundle stays small.
    import("livekit-client"),
    fetchTicket(target, start, sessionAbort.signal),
  ]);
  if (mine !== generation) return;
  kit = livekit;
  const { Room, RoomEvent, AudioPresets, DisconnectReason, Track } = livekit;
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
    .on(RoomEvent.TrackSubscribed, (track: RemoteTrack, publication: RemoteTrackPublication, participant: RemoteParticipant) => {
      if (track.kind !== Track.Kind.Audio) {
        syncPeople();
        return;
      }
      host.append(track.attach());
      applyVolume(participant);
      if (publication.source === Track.Source.Microphone)
        detector?.watch(participant.identity, track.mediaStream ?? new MediaStream([track.mediaStreamTrack]));
    })
    .on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack, publication: RemoteTrackPublication, participant: RemoteParticipant) => {
      if (track.kind !== Track.Kind.Audio) {
        track.detach();
        syncPeople();
        return;
      }
      for (const element of track.detach()) element.remove();
      if (publication.source === Track.Source.Microphone) detector?.unwatch(participant.identity);
    })
    .on(RoomEvent.TrackPublished, () => {
      applySubscriptions();
      syncPeople();
    })
    .on(RoomEvent.TrackUnpublished, () => {
      applySubscriptions();
      syncPeople();
    })
    .on(RoomEvent.ParticipantConnected, (participant: RemoteParticipant) => {
      applyVolume(participant);
      applySubscriptions();
      if (state.status === "live") playCallSound("join");
      syncPeople();
    })
    .on(RoomEvent.ParticipantDisconnected, () => {
      if (state.status === "live") playCallSound("leave");
      syncPeople();
      applySubscriptions();
    })
    .on(RoomEvent.TrackMuted, syncPeople)
    .on(RoomEvent.TrackUnmuted, syncPeople)
    .on(RoomEvent.LocalTrackPublished, (publication) => {
      const local = publication.track;
      if (local && local.kind === Track.Kind.Audio)
        detector?.watch(next.localParticipant.identity, local.mediaStream ?? new MediaStream([local.mediaStreamTrack]));
      if (publication.source === Track.Source.Microphone) clearMicError();
      void applyInputGain();
      syncPeople();
    })
    .on(RoomEvent.LocalTrackUnpublished, (publication: LocalTrackPublication) => {
      if (publication.source === Track.Source.Microphone) detector?.unwatch(next.localParticipant.identity);
      if (publication.source === Track.Source.ScreenShare && screen?.video.readyState === "ended" && room === next)
        void stopScreenShare();
      syncPeople();
    })
    .on(RoomEvent.ActiveSpeakersChanged, syncPeople)
    .on(RoomEvent.ParticipantAttributesChanged, syncPeople)
    .on(RoomEvent.ParticipantPermissionsChanged, (_before, participant: Participant) => {
      // The host muted or unmuted us. Muting takes the mic away; unmuting leaves it off
      // until we choose to talk again.
      if (participant === next.localParticipant && !next.localParticipant.permissions?.canPublish) {
        void next.localParticipant.setMicrophoneEnabled(false).catch(() => undefined);
        void stopScreenShare();
      }
      syncPeople();
    })
    .on(RoomEvent.AudioPlaybackStatusChanged, syncPeople)
    .on(RoomEvent.Reconnecting, () => commit({ status: "reconnecting" }))
    .on(RoomEvent.Reconnected, () => {
      commit({ status: "live" });
      // A full reconnect makes a new participant from the token, without our server-set attributes.
      deafenSync?.reset();
      watchingSync?.reset();
      if (screen && room === next && !next.localParticipant.getTrackPublication(Track.Source.ScreenShare)?.track)
        void stopScreenShare();
      applySubscriptions();
      syncPeople();
    })
    .on(RoomEvent.MediaDevicesError, (error: Error, kind?: MediaDeviceKind) => {
      if (kind === "audioinput") reportMicError(error);
    })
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
  await next.connect(ticket.url, ticket.token, { autoSubscribe: false });
  if (mine !== generation) {
    await next.disconnect();
    return;
  }
  applySubscriptions();
  deafenSync?.reset();
  watchingSync?.reset();
  if (!deafened && next.localParticipant.permissions?.canPublish !== false) {
    try {
      await next.localParticipant.setMicrophoneEnabled(true);
    } catch (error) {
      // Listening still works without a microphone.
      reportMicError(error);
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
  watchingSync?.stop();
  watchingSync = null;
  watching = [];
  missingStreams.clear();
  clearTimeout(watchGrace);
  stopCapture();
  if (state.pendingShare) discardScreenCapture(state.pendingShare);
  deafened = false;
  commit({
    ...next,
    people: [],
    muted: false,
    deafened: false,
    hostMuted: false,
    audioBlocked: false,
    startedAt: null,
    sharing: false,
    streams: [],
    watching: [],
    pendingShare: null,
  });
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
  preloadCallSounds();
  await leaveVoiceChat();
  const mine = ++generation;
  deafenSync = createAttributeSync({
    read: () => deafened,
    send: (next) => sendDeafened(target, next),
    initial: false,
    retryable: retryableVoiceWrite,
  });
  watchingSync = createAttributeSync<string[]>({
    read: () => watching,
    send: (next) => sendWatching(target, next),
    initial: [],
    same: sameIds,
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
  const leftDm = current ? state.dmId : null;
  room = null;
  finish({});
  state = idle;
  for (const listener of listeners) listener();
  await current?.disconnect();
  if (leftDm) void api.leftDmCall(leftDm).catch(() => undefined);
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
    micError = "";
  } catch (error) {
    if (enabled) reportMicError(error);
    else commit({ error: microphoneErrorMessage(error) });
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
  if (!enabled && !undeafened) playCallSound("unmute");
  if (undeafened) await setDeafened(false);
  await setMic(!enabled);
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

type DisplayCaptureOptions = DisplayMediaStreamOptions & {
  systemAudio?: "include" | "exclude";
  selfBrowserSurface?: "include" | "exclude";
  surfaceSwitching?: "include" | "exclude";
};

export function canShareScreen() {
  return typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getDisplayMedia === "function";
}

async function pickScreenShare(): Promise<MediaStream | null> {
  const options: DisplayCaptureOptions = {
    video: { frameRate: { max: 60 } },
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    systemAudio: "include",
    selfBrowserSurface: "exclude",
    surfaceSwitching: "include",
  };
  try {
    return await navigator.mediaDevices.getDisplayMedia(options);
  } catch (error) {
    if (error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "AbortError")) return null;
    commit({ error: "Could not share your screen." });
    return null;
  }
}

let pendingPreview: HTMLVideoElement | null = null;

function startPreview(stream: MediaStream) {
  const track = stream.getVideoTracks()[0];
  const element = document.createElement("video");
  element.muted = true;
  element.playsInline = true;
  element.autoplay = true;
  if (track) element.srcObject = new MediaStream([track]);
  void element.play().catch(() => undefined);
  pendingPreview = element;
}

function endPreview() {
  if (pendingPreview) pendingPreview.srcObject = null;
  pendingPreview = null;
}

export function screenSharePreview() {
  return pendingPreview;
}

function discardScreenCapture(stream: MediaStream) {
  endPreview();
  for (const track of stream.getTracks()) track.stop();
}

function stopCapture() {
  screen?.video.stop();
  screen?.audio?.stop();
  screen = null;
}

/** Opens the browser's picker. Call it straight from a click, so the browser allows it. */
export async function requestScreenShare() {
  const mine = generation;
  const stream = await pickScreenShare();
  if (!stream) return;
  if (mine !== generation || state.status !== "live") {
    discardScreenCapture(stream);
    return;
  }
  if (state.pendingShare) discardScreenCapture(state.pendingShare);
  stream.getVideoTracks()[0]?.addEventListener("ended", () => {
    if (state.pendingShare === stream) cancelScreenShare();
  });
  startPreview(stream);
  commit({ pendingShare: stream });
}

export function cancelScreenShare() {
  if (state.pendingShare) discardScreenCapture(state.pendingShare);
  commit({ pendingShare: null });
}

export function confirmScreenShare(options: { quality: ScreenShareQualityId; audio: boolean }) {
  const stream = state.pendingShare;
  if (!stream) return Promise.resolve(false);
  endPreview();
  commit({ pendingShare: null });
  return startScreenShare(stream, options);
}

async function startScreenShare(stream: MediaStream, options: { quality: ScreenShareQualityId; audio: boolean }) {
  const target = room;
  const livekit = kit;
  const mine = generation;
  const video = stream.getVideoTracks()[0];
  const audio = options.audio ? (stream.getAudioTracks()[0] ?? null) : null;
  for (const track of stream.getAudioTracks()) if (track !== audio) track.stop();
  if (!target || !livekit || !video || video.readyState !== "live" || state.hostMuted) {
    discardScreenCapture(stream);
    return false;
  }
  if (screen) await stopScreenShare();
  const quality = screenShareQuality(options.quality);
  const { Source } = livekit.Track;
  video.contentHint = quality.contentHint;
  const size = captureSize(video.getSettings(), quality);
  await video
    .applyConstraints({ width: { max: size.width }, height: { max: size.height }, frameRate: { max: quality.fps } })
    .catch(() => undefined);
  screen = { video, audio };
  try {
    const preview = hasPreviewLayer(quality);
    await target.localParticipant.publishTrack(video, {
      source: Source.ScreenShare,
      name: "screen",
      videoCodec: "vp8",
      backupCodec: false,
      simulcast: preview,
      screenShareEncoding: { maxBitrate: quality.bitrate, maxFramerate: quality.fps, priority: "high" },
      screenShareSimulcastLayers: preview
        ? [new livekit.VideoPreset(PREVIEW_LAYER.width, PREVIEW_LAYER.height, PREVIEW_LAYER.bitrate, PREVIEW_LAYER.fps)]
        : [],
      degradationPreference: quality.degradation,
    });
    if (audio && audio.readyState === "live")
      await target.localParticipant.publishTrack(audio, {
        source: Source.ScreenShareAudio,
        name: "screen-audio",
        audioPreset: livekit.AudioPresets.musicHighQualityStereo,
        dtx: false,
        red: false,
        forceStereo: true,
      });
  } catch {
    if (mine === generation && room === target) {
      await stopScreenShare();
      commit({ error: "Could not start your stream. Try again." });
    } else {
      discardScreenCapture(stream);
    }
    return false;
  }
  if (mine !== generation || room !== target) {
    discardScreenCapture(stream);
    return false;
  }
  saveScreenShareQuality(quality.id);
  syncPeople();
  return true;
}

export async function stopScreenShare() {
  const target = room;
  const livekit = kit;
  const current = screen;
  screen = null;
  if (target && livekit) {
    for (const source of [livekit.Track.Source.ScreenShare, livekit.Track.Source.ScreenShareAudio]) {
      const track = target.localParticipant.getTrackPublication(source)?.track;
      if (track) await target.localParticipant.unpublishTrack(track, true).catch(() => undefined);
    }
  }
  current?.video.stop();
  current?.audio?.stop();
  syncPeople();
}

export function toggleWatch(ownerId: string, on = !watching.includes(ownerId)) {
  if (!room || ownerId === room.localParticipant.identity) return;
  const rest = watching.filter((id) => id !== ownerId);
  const next = on ? [...rest, ownerId].slice(-MAX_WATCHED_STREAMS) : rest;
  if (sameIds(next, watching)) return;
  watching = next;
  applySubscriptions();
  syncPeople();
  void watchingSync?.flush();
}

export function attachStream(ownerId: string, element: HTMLVideoElement) {
  if (!room || !kit) return () => undefined;
  const participant =
    ownerId === room.localParticipant.identity ? room.localParticipant : room.remoteParticipants.get(ownerId);
  const track = participant?.getTrackPublication(kit.Track.Source.ScreenShare)?.videoTrack;
  if (!track) return () => undefined;
  track.attach(element);
  return () => {
    track.detach(element);
  };
}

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
