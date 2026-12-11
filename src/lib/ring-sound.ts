import { isDoNotDisturb } from "./presence";

const RING = "/sounds/ringtone_loop.wav";
const LEVEL = 0.7;
let audio: HTMLAudioElement | null = null;

export function preloadRingtone() {
  if (typeof Audio === "undefined" || audio) return;
  audio = new Audio(RING);
  audio.loop = true;
  audio.preload = "auto";
}

export function startRinging() {
  if (isDoNotDisturb() || typeof Audio === "undefined") return;
  preloadRingtone();
  if (!audio) return;
  audio.volume = LEVEL;
  void audio.play().catch(() => undefined);
}

export function stopRinging() {
  if (!audio) return;
  audio.pause();
  audio.currentTime = 0;
}
