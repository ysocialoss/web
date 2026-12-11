import { isDoNotDisturb } from "./presence";

const sources: { ring: string | null } = { ring: null };
let audio: HTMLAudioElement | null = null;

export function startRinging() {
  if (!sources.ring || isDoNotDisturb()) return;
  if (!audio) {
    audio = new Audio(sources.ring);
    audio.loop = true;
  }
  void audio.play().catch(() => undefined);
}

export function stopRinging() {
  if (!audio) return;
  audio.pause();
  audio.currentTime = 0;
}
