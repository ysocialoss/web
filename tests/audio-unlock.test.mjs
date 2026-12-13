import assert from "node:assert/strict";
import test from "node:test";
import { unlockAudioOnGesture } from "../src/lib/audio-unlock.ts";

function fakeTarget() {
  const listeners = new Map();
  return {
    listeners,
    addEventListener(name, listener) {
      listeners.set(name, listener);
    },
    removeEventListener(name, listener) {
      if (listeners.get(name) === listener) listeners.delete(name);
    },
    fire(name) {
      listeners.get(name)?.();
    },
  };
}

function fakeAudio(allowed) {
  const audio = {
    paused: true,
    muted: false,
    currentTime: 3,
    plays: [],
    play() {
      audio.plays.push(audio.muted);
      if (!allowed()) return Promise.reject(new Error("NotAllowedError"));
      audio.paused = false;
      return Promise.resolve();
    },
    pause() {
      audio.paused = true;
    },
  };
  return audio;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

test("a tap plays the sound muted once, stops it and stops listening", async () => {
  const target = fakeTarget();
  const audio = fakeAudio(() => true);
  unlockAudioOnGesture(() => audio, target);
  assert.deepEqual([...target.listeners.keys()].sort(), ["click", "keydown", "pointerup", "touchend"]);
  target.fire("pointerup");
  await settle();
  assert.deepEqual(audio.plays, [true]);
  assert.equal(audio.paused, true);
  assert.equal(audio.muted, false);
  assert.equal(audio.currentTime, 0);
  assert.equal(target.listeners.size, 0);
});

test("a blocked attempt keeps listening for the next gesture", async () => {
  const target = fakeTarget();
  let allowed = false;
  const audio = fakeAudio(() => allowed);
  unlockAudioOnGesture(() => audio, target);
  target.fire("touchend");
  await settle();
  assert.equal(target.listeners.size, 4);
  assert.equal(audio.muted, false);
  allowed = true;
  target.fire("click");
  await settle();
  assert.equal(target.listeners.size, 0);
  assert.deepEqual(audio.plays, [true, true]);
});

test("a sound that starts for real during the unlock keeps playing", async () => {
  const target = fakeTarget();
  const audio = fakeAudio(() => true);
  unlockAudioOnGesture(() => audio, target);
  target.fire("keydown");
  audio.muted = false;
  await settle();
  assert.equal(audio.paused, false);
});

test("the cleanup removes every listener", () => {
  const target = fakeTarget();
  const stop = unlockAudioOnGesture(() => null, target);
  target.fire("click");
  assert.equal(target.listeners.size, 4);
  stop();
  assert.equal(target.listeners.size, 0);
});
