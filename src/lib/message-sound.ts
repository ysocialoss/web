import { unlockAudioOnGesture } from "./audio-unlock";
import { isDoNotDisturb } from "./presence";

const SOURCE = "/sounds/bloom.wav";
const LEVEL = 0.6;
let audio: HTMLAudioElement | null = null;

function element() {
  if (typeof Audio === "undefined") return null;
  if (!audio) {
    audio = new Audio(SOURCE);
    audio.preload = "auto";
  }
  return audio;
}

export function unlockMessageSound() {
  return unlockAudioOnGesture(element);
}

export function playMessageSound() {
  if (isDoNotDisturb()) return;
  const sound = element();
  if (!sound) return;
  sound.muted = false;
  sound.volume = LEVEL;
  sound.currentTime = 0;
  void sound.play().catch(() => undefined);
}
