import { isDoNotDisturb } from "./presence";

const SOURCE = "/sounds/bloom.wav";
const LEVEL = 0.6;
let template: HTMLAudioElement | null = null;

export function playMessageSound() {
  if (isDoNotDisturb() || typeof Audio === "undefined") return;
  template ??= new Audio(SOURCE);
  const audio = template.cloneNode() as HTMLAudioElement;
  audio.volume = LEVEL;
  void audio.play().catch(() => undefined);
}
