import assert from "node:assert/strict";
import test from "node:test";
import { createThreadCache, keepSame } from "../src/features/dms/thread-cache.ts";

const message = (id, text = id) => ({ id, sequence: id, text });

test("a cached thread comes back as it was saved", () => {
  const cache = createThreadCache();
  const snapshot = { context: { id: "c" }, messages: [message("1")], more: false, cursor: "1" };
  cache.write("u:d:c", snapshot);
  assert.equal(cache.read("u:d:c"), snapshot);
  assert.equal(cache.read("other:d:c"), undefined);
});

test("long threads keep only their newest messages and remember there are older ones", () => {
  const cache = createThreadCache(5, 3);
  cache.write("k", { context: {}, messages: ["1", "2", "3", "4", "5"].map((id) => message(id)), more: false, cursor: "5" });
  const saved = cache.read("k");
  assert.deepEqual(saved.messages.map(({ id }) => id), ["3", "4", "5"]);
  assert.equal(saved.more, true);
  assert.equal(saved.cursor, "5");
});

test("the least recently opened thread is dropped first", () => {
  const cache = createThreadCache(2);
  const snapshot = (id) => ({ context: {}, messages: [message(id)], more: false, cursor: id });
  cache.write("a", snapshot("a"));
  cache.write("b", snapshot("b"));
  cache.read("a");
  cache.write("c", snapshot("c"));
  assert.equal(cache.size, 2);
  assert.ok(cache.read("a"));
  assert.equal(cache.read("b"), undefined);
  cache.clear();
  assert.equal(cache.size, 0);
});

test("refetched messages that did not change keep their old objects", () => {
  const before = [message("1"), message("2")];
  const fetched = [message("1"), message("2")];
  assert.equal(keepSame(before, fetched), before);
  const edited = [message("1"), message("2", "edited")];
  const merged = keepSame(before, edited);
  assert.notEqual(merged, before);
  assert.equal(merged[0], before[0]);
  assert.equal(merged[1], edited[1]);
  const grown = keepSame(before, [...fetched, message("3")]);
  assert.equal(grown[0], before[0]);
  assert.equal(grown[1], before[1]);
  assert.equal(grown.length, 3);
  assert.equal(keepSame(undefined, fetched), fetched);
});
