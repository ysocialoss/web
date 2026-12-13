import assert from "node:assert/strict";
import test from "node:test";
import { deckProgress, inlineFeatureAt, railStates, waveHeights } from "../src/features/landing/landing-scroll.ts";

test("the deck flattens over the first 70 percent of the viewport", () => {
  assert.equal(deckProgress(0, 1000), 0);
  assert.equal(deckProgress(350, 1000), 0.5);
  assert.equal(deckProgress(700, 1000), 1);
  assert.equal(deckProgress(5000, 1000), 1);
  assert.equal(deckProgress(-40, 1000), 0);
});

test("an unmeasured viewport counts as fully scrolled", () => {
  assert.equal(deckProgress(0, 0), 1);
});

const base = { count: 5, keep: null, stageTop: 1000, viewportHeight: 1000, lead: 0 };

test("no rail card shows before the stage is reached", () => {
  assert.deepEqual(railStates({ ...base, scrollTop: 0 }), ["next", "next", "next", "next", "next"]);
});

test("rail cards take turns as the reader scrolls", () => {
  assert.deepEqual(railStates({ ...base, scrollTop: 1000 }), ["in", "next", "next", "next", "next"]);
  assert.deepEqual(railStates({ ...base, scrollTop: 1000 + 900 * 2 }), ["out", "out", "in", "next", "next"]);
});

test("every card leaves once the reader scrolls past the last one", () => {
  assert.deepEqual(railStates({ ...base, scrollTop: 1000 + 900 * 9 }), ["out", "out", "out", "out", "out"]);
});

test("a kept card stays once reached", () => {
  const kept = { ...base, keep: 4 };
  assert.deepEqual(railStates({ ...kept, scrollTop: 1000 + 900 * 4 }), ["out", "out", "out", "out", "in"]);
  assert.deepEqual(railStates({ ...kept, scrollTop: 1000 + 900 * 40 }), ["out", "out", "out", "out", "in"]);
});

test("a lead shows a card earlier", () => {
  assert.deepEqual(railStates({ ...base, scrollTop: 500, lead: 0.55 }), ["in", "next", "next", "next", "next"]);
});

test("inline features sit after every third post from the third one", () => {
  const at = Array.from({ length: 12 }, (_, index) => inlineFeatureAt(index, 3));
  assert.deepEqual(at, [null, null, 0, null, null, 1, null, null, 2, null, null, null]);
});

test("speaking waves keep every bar visible", () => {
  const heights = waveHeights(28);
  assert.equal(heights.length, 28);
  assert.ok(heights.every((height) => height >= 30 && height <= 100));
});
