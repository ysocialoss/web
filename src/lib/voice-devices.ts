import { useEffect, useState, useSyncExternalStore } from "react";

const STORAGE_KEY = "ysocial:voice-chat-devices";
export const MAX_INPUT_GAIN = 2;

export type DevicePrefs = { input: string; output: string; gain: number };
export type AudioDevice = { id: string; label: string };

const defaults: DevicePrefs = { input: "", output: "", gain: 1 };
const listeners = new Set<() => void>();

function read(): DevicePrefs {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<DevicePrefs> | null;
    if (!parsed) return defaults;
    return {
      input: typeof parsed.input === "string" ? parsed.input : "",
      output: typeof parsed.output === "string" ? parsed.output : "",
      gain:
        typeof parsed.gain === "number" && Number.isFinite(parsed.gain)
          ? Math.min(MAX_INPUT_GAIN, Math.max(0, parsed.gain))
          : 1,
    };
  } catch {
    return defaults;
  }
}

let prefs = read();

function update(patch: Partial<DevicePrefs>) {
  prefs = { ...prefs, ...patch };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Private mode: the choice just lasts until the tab closes.
  }
  for (const listener of listeners) listener();
}

export function getDevicePrefs() {
  return prefs;
}

export function subscribeDevicePrefs(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

export function useDevicePrefs() {
  return useSyncExternalStore(subscribeDevicePrefs, getDevicePrefs, getDevicePrefs);
}

export const setInputDevice = (input: string) => update({ input });
export const setOutputDevice = (output: string) => update({ output });
export const setInputGain = (gain: number) => update({ gain: Math.min(MAX_INPUT_GAIN, Math.max(0, gain)) });

export const canPickOutputDevice =
  typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype;

function toDevices(list: MediaDeviceInfo[], kind: MediaDeviceKind, fallback: string): AudioDevice[] {
  return list
    .filter((device) => device.kind === kind && device.deviceId !== "default" && device.deviceId !== "communications")
    .map((device, index) => ({ id: device.deviceId, label: device.label || `${fallback} ${index + 1}` }));
}

function defaultName(list: MediaDeviceInfo[], kind: MediaDeviceKind) {
  const real = list.filter((device) => device.kind === kind && device.deviceId !== "default" && device.deviceId !== "communications");
  const found = list.find((device) => device.kind === kind && device.deviceId === "default");
  const named = found?.label.replace(/^default\s*(-\s*)?/i, "").trim();
  if (named) return named;
  const sibling = found?.groupId ? real.find((device) => device.groupId === found.groupId) : undefined;
  return (sibling ?? real[0])?.label ?? "";
}

export function useAudioDevices() {
  const [devices, setDevices] = useState({
    inputs: [] as AudioDevice[],
    outputs: [] as AudioDevice[],
    inputDefault: "",
    outputDefault: "",
  });
  useEffect(() => {
    const media = navigator.mediaDevices;
    if (!media?.enumerateDevices) return;
    let alive = true;
    const refresh = () =>
      void media
        .enumerateDevices()
        .then((list) => {
          if (alive)
            setDevices({
              inputs: toDevices(list, "audioinput", "Microphone"),
              outputs: toDevices(list, "audiooutput", "Speaker"),
              inputDefault: defaultName(list, "audioinput"),
              outputDefault: defaultName(list, "audiooutput"),
            });
        })
        .catch(() => undefined);
    refresh();
    media.addEventListener("devicechange", refresh);
    return () => {
      alive = false;
      media.removeEventListener("devicechange", refresh);
    };
  }, []);
  return devices;
}
