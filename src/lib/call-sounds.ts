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
const buffers = new Map<CallSound, AudioBuffer>();
const loading = new Map<CallSound, Promise<void>>();
const fallbacks = new Map<CallSound, HTMLAudioElement>();
let context: AudioContext | null = null;

function audioContext() {
  if (context || typeof AudioContext === "undefined") return context;
  context = new AudioContext({ latencyHint: "interactive" });
  return context;
}

function load(sound: CallSound) {
  const pending = loading.get(sound);
  if (pending) return pending;
  const ctx = audioContext();
  if (!ctx) return Promise.resolve();
  const next = fetch(files[sound])
    .then((response) => response.arrayBuffer())
    .then((data) => ctx.decodeAudioData(data))
    .then((buffer) => {
      buffers.set(sound, buffer);
    })
    .catch(() => {
      loading.delete(sound);
    });
  loading.set(sound, next);
  return next;
}

export function preloadCallSounds() {
  void audioContext()?.resume().catch(() => undefined);
  for (const sound of Object.keys(files) as CallSound[]) void load(sound);
}

function playFallback(sound: CallSound, volume: number) {
  if (typeof Audio === "undefined") return;
  let audio = fallbacks.get(sound);
  if (!audio) {
    audio = new Audio(files[sound]);
    audio.preload = "auto";
    fallbacks.set(sound, audio);
  }
  const copy = audio.cloneNode() as HTMLAudioElement;
  copy.volume = volume;
  void copy.play().catch(() => undefined);
}

export function playCallSound(sound: CallSound) {
  const { level, muted } = getVoiceVolume("voice-chat");
  if (muted || level <= 0) return;
  const volume = Math.min(1, BASE_LEVEL * level);
  const ctx = audioContext();
  const buffer = buffers.get(sound);
  if (!ctx || !buffer) {
    playFallback(sound, volume);
    void load(sound);
    return;
  }
  if (ctx.state !== "running") void ctx.resume().catch(() => undefined);
  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  gain.gain.value = volume;
  source.buffer = buffer;
  source.connect(gain).connect(ctx.destination);
  source.start();
}
