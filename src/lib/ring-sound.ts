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
  if (typeof document === "undefined") return () => undefined;
  const unlock = () => {
    preloadRingtone();
    if (!audio || !audio.paused) return;
    audio.muted = true;
    void audio.play().then(() => {
      if (audio && audio.muted) {
        audio.pause();
        audio.currentTime = 0;
      }
    }).catch(() => undefined).finally(() => {
      if (audio) audio.muted = false;
    });
  };
  document.addEventListener("pointerdown", unlock, { once: true });
  document.addEventListener("keydown", unlock, { once: true });
  return () => {
    document.removeEventListener("pointerdown", unlock);
    document.removeEventListener("keydown", unlock);
  };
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
