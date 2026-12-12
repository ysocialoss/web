import { getVoiceVolume } from "./voice-volume";

export type CallSound = "join" | "leave" | "mute" | "unmute" | "deafen" | "undeafen";

const files: Record<CallSound, string> = {
  join: "/sounds/call_join.wav",
  leave: "/sounds/call_leave.wav",
  mute: "/sounds/mute.wav",
  unmute: "/sounds/unmute.wav",
  deafen: "/sounds/deafen.wav",
  undeafen: "/sounds/undeafen.wav",
};

const BASE_LEVEL = 0.6;
const cache = new Map<CallSound, HTMLAudioElement>();

function load(sound: CallSound) {
  let audio = cache.get(sound);
  if (!audio) {
    audio = new Audio(files[sound]);
    audio.preload = "auto";
    cache.set(sound, audio);
  }
  return audio;
}

export function preloadCallSounds() {
  for (const sound of Object.keys(files) as CallSound[]) load(sound);
}

export function playCallSound(sound: CallSound) {
  const { level, muted } = getVoiceVolume("voice-chat");
  if (muted || level <= 0 || typeof Audio === "undefined") return;
  const audio = load(sound).cloneNode() as HTMLAudioElement;
  audio.volume = Math.min(1, BASE_LEVEL * level);
  void audio.play().catch(() => undefined);
}
