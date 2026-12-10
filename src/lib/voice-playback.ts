import { useSyncExternalStore } from "react";
import {
  getVoiceVolume,
  subscribeVoiceVolume,
  type VolumeChannel,
} from "./voice-volume";

export type VoiceTrack = {
  id: string;
  preview?: boolean;
  channel?: Exclude<VolumeChannel, "voice-chat">;
  label: string;
  href?: string;
  onListened?: (milliseconds: number) => void;
};

export type VoicePlayback = {
  id: string | null;
  track: VoiceTrack | null;
  playing: boolean;
  starting: boolean;
  finished: boolean;
  position: number;
  duration: number;
  error: string;
};

const idle: VoicePlayback = {
  id: null,
  track: null,
  playing: false,
  starting: false,
  finished: false,
  position: 0,
  duration: 0,
  error: "",
};

let state = idle;
let element: HTMLAudioElement | null = null;
let ownedUrl: string | null = null;
let activeBlob: Blob | null = null;
let listeningSince: number | null = null;
const listeners = new Set<() => void>();

function commit(next: Partial<VoicePlayback>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function endListening() {
  if (listeningSince === null) return;
  const listened = performance.now() - listeningSince;
  listeningSince = null;
  state.track?.onListened?.(listened);
}

function applyVolume(player: HTMLAudioElement) {
  const { level, muted } = getVoiceVolume(state.track?.channel ?? "voice");
  player.volume = level;
  player.muted = muted;
}

function audio() {
  if (element) return element;
  const player = document.createElement("audio");
  player.preload = "auto";
  player.hidden = true;
  player.dataset.voicePlayback = "";
  document.body.append(player);
  applyVolume(player);
  subscribeVoiceVolume(() => applyVolume(player));
  player.addEventListener("playing", () => {
    listeningSince ??= performance.now();
    commit({ playing: true, starting: false, finished: false, error: "" });
  });
  player.addEventListener("pause", () => {
    endListening();
    commit({
      playing: false,
      starting: false,
      position: player.currentTime,
    });
  });
  player.addEventListener("ended", () => {
    endListening();
    commit({ playing: false, starting: false, finished: true, position: 0 });
  });
  player.addEventListener("seeked", () =>
    commit({ position: player.currentTime }),
  );
  player.addEventListener("timeupdate", () => {
    if (state.id !== null && !player.seeking)
      commit({ position: player.currentTime });
  });
  const syncDuration = () => {
    if (Number.isFinite(player.duration) && player.duration > 0)
      commit({ duration: player.duration });
  };
  player.addEventListener("durationchange", syncDuration);
  player.addEventListener("loadedmetadata", syncDuration);
  player.addEventListener("error", () => {
    if (state.id === null) return;
    endListening();
    commit({
      playing: false,
      starting: false,
      error: "Couldn't play this audio file.",
    });
  });
  element = player;
  return player;
}

function release() {
  if (ownedUrl) URL.revokeObjectURL(ownedUrl);
  ownedUrl = null;
  activeBlob = null;
}

export function playVoice({
  track,
  src,
  blob,
  startAt = 0,
}: {
  track: VoiceTrack;
  src?: string;
  blob?: Blob;
  startAt?: number;
}) {
  const player = audio();
  if (state.id !== track.id) {
    endListening();
    release();
    let url = src;
    if (blob) {
      url = URL.createObjectURL(blob);
      ownedUrl = url;
      activeBlob = blob;
    }
    if (!url) return;
    player.src = url;
    if (startAt > 0) player.currentTime = startAt;
    state = { ...idle, id: track.id, track, position: startAt };
    applyVolume(player);
  }
  commit({ starting: true, error: "" });
  player.play().catch((failure: unknown) => {
    if (failure instanceof DOMException && failure.name === "AbortError")
      return;
    commit({
      starting: false,
      error: "Couldn't start playback. Press play to try again.",
    });
  });
}

export function pauseVoice(id: string) {
  if (state.id !== id) return;
  element?.pause();
  commit({ starting: false });
}

export function resumeVoice(id: string) {
  if (state.id !== id || !element) return;
  commit({ starting: true, error: "" });
  element.play().catch((failure: unknown) => {
    if (failure instanceof DOMException && failure.name === "AbortError")
      return;
    commit({
      starting: false,
      error: "Couldn't start playback. Press play to try again.",
    });
  });
}

export function seekVoice(id: string, seconds: number) {
  if (state.id !== id || !element) return;
  element.currentTime = seconds;
  commit({ position: seconds });
}

export function stopVoice() {
  if (state.id === null) return;
  endListening();
  if (element) {
    element.pause();
    element.removeAttribute("src");
    element.load();
  }
  release();
  state = idle;
  for (const listener of listeners) listener();
}

export function stopVoiceFor(id: string) {
  if (state.id === id) stopVoice();
}

export function currentVoiceTime() {
  return element?.currentTime ?? 0;
}

export function activeVoiceBlob(id: string) {
  return state.id === id ? activeBlob : null;
}

export function useVoiceTrack(id: string | undefined) {
  return useSyncExternalStore(
    subscribe,
    () => (id !== undefined && state.id === id ? state : idle),
    () => idle,
  );
}

export function useVoicePlayback() {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => idle,
  );
}
