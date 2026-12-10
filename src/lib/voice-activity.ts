export const SPEAK_ON_LEVEL = 0.012;
export const SPEAK_OFF_LEVEL = 0.007;
export const SPEAK_ATTACK_FRAMES = 2;
export const SPEAK_HOLD_MS = 240;
const POLL_MS = 40;
const WINDOW = 1024;

export type Activity = { speaking: boolean; loud: number; lastLoud: number };

export const silent: Activity = { speaking: false, loud: 0, lastLoud: -Infinity };

export function stepActivity(previous: Activity, level: number, now: number): Activity {
  if (previous.speaking) {
    if (level >= SPEAK_OFF_LEVEL) return { speaking: true, loud: SPEAK_ATTACK_FRAMES, lastLoud: now };
    if (now - previous.lastLoud < SPEAK_HOLD_MS) return previous;
    return { speaking: false, loud: 0, lastLoud: previous.lastLoud };
  }
  if (level < SPEAK_ON_LEVEL) return previous.loud === 0 ? previous : { ...previous, loud: 0 };
  const loud = previous.loud + 1;
  return { speaking: loud >= SPEAK_ATTACK_FRAMES, loud, lastLoud: now };
}

export function rmsLevel(samples: Float32Array) {
  let sum = 0;
  for (let index = 0; index < samples.length; index++) sum += samples[index] * samples[index];
  return Math.sqrt(sum / samples.length);
}

type Watch = { source: MediaStreamAudioSourceNode; analyser: AnalyserNode; activity: Activity };

export type ActivityDetector = {
  watch: (id: string, stream: MediaStream) => void;
  unwatch: (id: string) => void;
  isSpeaking: (id: string) => boolean;
  resume: () => void;
  close: () => void;
};

export function createActivityDetector(onChange: () => void): ActivityDetector | null {
  if (typeof AudioContext === "undefined") return null;
  let context: AudioContext;
  try {
    context = new AudioContext({ latencyHint: "interactive" });
  } catch {
    return null;
  }
  const watches = new Map<string, Watch>();
  const samples = new Float32Array(WINDOW);
  let timer: number | null = null;

  const poll = () => {
    if (document.hidden) return;
    const now = performance.now();
    let changed = false;
    for (const entry of watches.values()) {
      entry.analyser.getFloatTimeDomainData(samples);
      const next = stepActivity(entry.activity, rmsLevel(samples), now);
      if (next.speaking !== entry.activity.speaking) changed = true;
      entry.activity = next;
    }
    if (changed) onChange();
  };
  const start = () => {
    if (timer === null) timer = window.setInterval(poll, POLL_MS);
  };
  const stop = () => {
    if (timer === null) return;
    window.clearInterval(timer);
    timer = null;
  };
  const release = (entry: Watch) => {
    entry.source.disconnect();
    entry.analyser.disconnect();
  };

  return {
    watch(id, stream) {
      const existing = watches.get(id);
      if (existing) release(existing);
      if (stream.getAudioTracks().length === 0) {
        watches.delete(id);
        return;
      }
      const analyser = context.createAnalyser();
      analyser.fftSize = WINDOW;
      analyser.smoothingTimeConstant = 0;
      const source = context.createMediaStreamSource(stream);
      source.connect(analyser);
      watches.set(id, { source, analyser, activity: silent });
      void context.resume().catch(() => undefined);
      start();
    },
    unwatch(id) {
      const entry = watches.get(id);
      if (!entry) return;
      release(entry);
      watches.delete(id);
      if (watches.size === 0) stop();
      if (entry.activity.speaking) onChange();
    },
    isSpeaking: (id) => watches.get(id)?.activity.speaking ?? false,
    resume() {
      void context.resume().catch(() => undefined);
    },
    close() {
      stop();
      for (const entry of watches.values()) release(entry);
      watches.clear();
      void context.close().catch(() => undefined);
    },
  };
}
