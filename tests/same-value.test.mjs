import assert from "node:assert/strict";
import test from "node:test";
import { sameValue } from "../src/lib/same-value.ts";

test("equal posts from separate responses compare as the same", () => {
  const post = () => ({ id: "a", likes: 2, author: { id: "u", paint: null }, images: [{ url: "x" }], poll: undefined });
  assert.equal(sameValue(post(), post()), true);
});

test("any changed, added or missing field makes them differ", () => {
  const base = { id: "a", likes: 2, author: { id: "u" }, images: [{ url: "x" }] };
  assert.equal(sameValue(base, { ...base, likes: 3 }), false);
  assert.equal(sameValue(base, { ...base, author: { id: "v" } }), false);
  assert.equal(sameValue(base, { ...base, images: [{ url: "x" }, { url: "y" }] }), false);
  assert.equal(sameValue(base, { ...base, extra: true }), false);
  const { likes: _likes, ...withoutLikes } = base;
  assert.equal(sameValue(base, { ...withoutLikes, other: 2 }), false);
});

test("arrays, nulls and primitives are compared by value", () => {
  assert.equal(sameValue([1, [2]], [1, [2]]), true);
  assert.equal(sameValue([], {}), false);
  assert.equal(sameValue(null, {}), false);
  assert.equal(sameValue(NaN, NaN), true);
  assert.equal(sameValue("1", 1), false);
});
