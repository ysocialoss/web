import assert from "node:assert/strict";
import test from "node:test";
import { fitWaveBars, MAX_WAVE_BARS } from "../src/features/dms/wave-bars.ts";

test("short waves stay as they are", () => {
  assert.deepEqual(fitWaveBars([0.1, 0.5, 1]), [0.1, 0.5, 1]);
  assert.deepEqual(fitWaveBars([]), []);
});

test("long waves shrink to the bar limit and keep their peaks", () => {
  const levels = Array.from({ length: 128 }, (_, index) => (index === 77 ? 1 : 0.2));
  const bars = fitWaveBars(levels);
  assert.equal(bars.length, MAX_WAVE_BARS);
  assert.equal(Math.max(...bars), 1);
  assert.equal(bars.filter((bar) => bar === 1).length, 1);
});

test("a custom limit is respected", () => {
  assert.deepEqual(fitWaveBars([0, 1, 0, 0.5], 2), [1, 0.5]);
});
