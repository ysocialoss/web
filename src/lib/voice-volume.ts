import { useSyncExternalStore } from "react";

export type VoiceVolume = { level: number; muted: boolean };

const key = "ysocial:voice-volume";
const changeEvent = "ysocial:voice-volume-change";
const fallback: VoiceVolume = { level: 1, muted: false };

let current = fallback;
let currentRaw: string | null = null;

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

export function getVoiceVolume() {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw !== currentRaw) {
      currentRaw = raw;
      current = parse(raw);
    }
  } catch {
    return current;
  }
  return current;
}

export function setVoiceVolume(next: VoiceVolume) {
  current = next;
  try {
    const raw = JSON.stringify(next);
    window.localStorage.setItem(key, raw);
    currentRaw = raw;
  } catch {
    currentRaw = null;
  }
  window.dispatchEvent(new Event(changeEvent));
}

export function useVoiceVolume() {
  return useSyncExternalStore(
    subscribeVoiceVolume,
    getVoiceVolume,
    () => fallback,
  );
}
