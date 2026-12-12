import { useSyncExternalStore } from "react";

export type VoiceVolume = { level: number; muted: boolean };
export type VolumeChannel = "voice" | "songs" | "voice-chat" | "streams";

const keys: Record<VolumeChannel, string> = {
  voice: "ysocial:voice-volume",
  songs: "ysocial:song-volume",
  "voice-chat": "ysocial:voice-chat-volume",
  streams: "ysocial:stream-volume",
};
const changeEvent = "ysocial:voice-volume-change";
const fallback: VoiceVolume = { level: 1, muted: false };

const current: Record<VolumeChannel, VoiceVolume> = {
  voice: fallback,
  songs: fallback,
  "voice-chat": fallback,
  streams: fallback,
};
const currentRaw: Record<VolumeChannel, string | null> = {
  voice: null,
  songs: null,
  "voice-chat": null,
  streams: null,
};

function parse(raw: string | null): VoiceVolume {
  if (!raw) return fallback;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return fallback;
    const { level, muted } = value as Partial<VoiceVolume>;
    return {
      level: typeof level === "number" && level >= 0 && level <= 1 ? level : 1,
      muted: muted === true,
    };
  } catch {
    return fallback;
  }
}

export function subscribeVoiceVolume(onChange: () => void) {
  window.addEventListener(changeEvent, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(changeEvent, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function getVoiceVolume(channel: VolumeChannel) {
  try {
    const raw = window.localStorage.getItem(keys[channel]);
    if (raw !== currentRaw[channel]) {
      currentRaw[channel] = raw;
      current[channel] = parse(raw);
    }
  } catch {
    return current[channel];
  }
  return current[channel];
}

export function setVoiceVolume(channel: VolumeChannel, next: VoiceVolume) {
  current[channel] = next;
  try {
    const raw = JSON.stringify(next);
    window.localStorage.setItem(keys[channel], raw);
    currentRaw[channel] = raw;
  } catch {
    currentRaw[channel] = null;
  }
  window.dispatchEvent(new Event(changeEvent));
}

export function useVoiceVolume(channel: VolumeChannel) {
  return useSyncExternalStore(
    subscribeVoiceVolume,
    () => getVoiceVolume(channel),
    () => fallback,
  );
}
