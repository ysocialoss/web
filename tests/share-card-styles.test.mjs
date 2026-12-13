import assert from "node:assert/strict";
import test from "node:test";
import { formatDuration, formatShareCount, normalizeWave, pollShares, textSize } from "../src/features/sharing/share-card-styles.ts";

test("text size shrinks as the text grows and attachments raise the minimum", () => {
  assert.equal(textSize(20, false), "xl");
  assert.equal(textSize(100, false), "l");
  assert.equal(textSize(200, false), "m");
  assert.equal(textSize(400, false), "s");
  assert.equal(textSize(20, true), "l");
  assert.equal(textSize(100, true), "m");
});

test("durations and counts are short", () => {
  assert.equal(formatDuration(214), "3:34");
  assert.equal(formatDuration(5), "0:05");
  assert.equal(formatShareCount(84), "84");
  assert.equal(formatShareCount(1234), "1.2k");
  assert.equal(formatShareCount(25_400), "25k");
});

test("poll shares are percentages and empty polls are zero", () => {
  assert.deepEqual(pollShares([{ votes: 1 }, { votes: 3 }]), [25, 75]);
  assert.deepEqual(pollShares([{ votes: 0 }, { votes: 0 }]), [0, 0]);
});

test("waves resample to a fixed number of bars with a floor", () => {
  const bars = normalizeWave([0, 50, 100], 6);
  assert.equal(bars.length, 6);
  assert.equal(Math.max(...bars), 100);
  assert.ok(Math.min(...bars) >= 12);
  assert.equal(normalizeWave([], 4).length, 4);
});
