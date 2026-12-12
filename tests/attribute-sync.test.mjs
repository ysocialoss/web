import assert from "node:assert/strict";
import test from "node:test";
import { createAttributeSync } from "../src/lib/attribute-sync.ts";

function harness({ fail = () => false, retryable = () => true, initial = false } = {}) {
  const sent = [];
  const waits = [];
  let value = initial;
  let release = null;
  let hold = false;
  const sync = createAttributeSync({
    read: () => value,
    initial,
    retryable,
    wait: async (ms) => {
      waits.push(ms);
    },
    send: async (next) => {
      if (hold) await new Promise((resolve) => (release = resolve));
      sent.push(next);
      if (fail(sent.length)) throw new Error(`fail ${sent.length}`);
    },
  });
  return {
    sync,
    sent,
    waits,
    set: (next) => (value = next),
    hold: () => (hold = true),
    release: () => {
      hold = false;
      release?.();
    },
  };
}

test("sends only when the wanted value differs from what the server has", async () => {
  const h = harness();
  await h.sync.flush();
  assert.deepEqual(h.sent, []);
  h.set(true);
  await h.sync.flush();
  await h.sync.flush();
  assert.deepEqual(h.sent, [true]);
});

test("retries temporary failures with backoff and gives up on others", async () => {
  const h = harness({ fail: (count) => count < 3 });
  h.set(true);
  await h.sync.flush();
  assert.deepEqual(h.sent, [true, true, true]);
  assert.deepEqual(h.waits, [500, 1000]);

  const fatal = harness({ fail: () => true, retryable: () => false });
  fatal.set(true);
  await fatal.sync.flush();
  assert.deepEqual(fatal.sent, [true]);
  assert.deepEqual(fatal.waits, []);
});

test("stops after the attempt limit", async () => {
  const h = harness({ fail: () => true });
  h.set(true);
  await h.sync.flush();
  assert.equal(h.sent.length, 8);
  assert.equal(Math.max(...h.waits), 8000);
});

test("changes made while a send is in flight go out right after it", async () => {
  const h = harness();
  h.set(true);
  h.hold();
  const first = h.sync.flush();
  h.set(false);
  await h.sync.flush();
  h.set(true);
  h.release();
  await first;
  assert.deepEqual(h.sent, [true]);
  h.set(false);
  await h.sync.flush();
  assert.deepEqual(h.sent, [true, false]);
});

test("a reset during a send resends, because the new participant lost the value", async () => {
  const h = harness();
  h.set(true);
  h.hold();
  const first = h.sync.flush();
  h.sync.reset();
  h.release();
  await first;
  assert.deepEqual(h.sent, [true, true]);
  h.sync.reset();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(h.sent, [true, true, true]);
});

test("stop ends the loop and blocks later sends", async () => {
  const h = harness({ fail: () => true });
  h.set(true);
  h.hold();
  const first = h.sync.flush();
  h.sync.stop();
  h.release();
  await first;
  assert.deepEqual(h.sent, [true]);
  await h.sync.flush();
  assert.deepEqual(h.sent, [true]);
});

test("compares structured values with the given equality", async () => {
  const h = harness({ initial: [] });
  const sync = createAttributeSync({
    read: () => ["a", "b"],
    initial: [],
    retryable: () => true,
    same: (a, b) => a.join() === b.join(),
    send: async (next) => {
      h.sent.push(next);
    },
  });
  await sync.flush();
  await sync.flush();
  assert.deepEqual(h.sent, [["a", "b"]]);
});
