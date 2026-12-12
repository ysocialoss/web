import { unlockAudioOnGesture } from "./audio-unlock";
import { isDoNotDisturb } from "./presence";

const RING = "/sounds/ringtone_loop.wav";
const LEVEL = 0.7;
const CYCLE = 4;
let audio: HTMLAudioElement | null = null;

export function preloadRingtone() {
  if (typeof Audio === "undefined" || audio) return;
  audio = new Audio(RING);
  audio.loop = true;
  audio.preload = "auto";
}

export function unlockRingtone() {
  return unlockAudioOnGesture(() => {
    preloadRingtone();
    return audio;
  });
}

export function startRinging() {
  if (isDoNotDisturb() || typeof Audio === "undefined") return;
  preloadRingtone();
  if (!audio) return;
  audio.volume = LEVEL;
  audio.muted = false;
  void audio.play().catch(() => undefined);
}

export function stopRinging() {
  if (!audio) return;
  audio.pause();
  audio.currentTime = 0;
}

export function ringPhase() {
  return audio && !audio.paused ? audio.currentTime % CYCLE : 0;
}
