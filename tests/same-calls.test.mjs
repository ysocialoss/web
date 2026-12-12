import assert from "node:assert/strict";
import test from "node:test";
import { sameCalls } from "../src/features/dms/same-calls.ts";

const user = (id) => ({ id, handle: id, displayName: id, avatarUrl: null });
const call = (overrides = {}) => ({
  id: "call-1",
  conversationId: "dm-1",
  startedBy: "a",
  startedAt: "2026-12-12T10:00:00.000Z",
  participants: [user("a")],
  ringing: [{ user: user("b"), until: 1000 }],
  myRingUntil: null,
  ...overrides,
});

test("a fresh copy of the same calls is unchanged", () => {
  assert.equal(sameCalls([call()], structuredClone([call()])), true);
  assert.equal(sameCalls([], []), true);
});

test("a joined participant counts as a change", () => {
  assert.equal(sameCalls([call()], [call({ participants: [user("a"), user("b")] })]), false);
});

test("a ring that ends counts as a change", () => {
  assert.equal(sameCalls([call()], [call({ ringing: [] })]), false);
  assert.equal(sameCalls([call()], [call({ myRingUntil: 2000 })]), false);
});

test("a started or ended call counts as a change", () => {
  assert.equal(sameCalls([call()], []), false);
  assert.equal(sameCalls([call()], [call(), call({ id: "call-2", conversationId: "dm-2" })]), false);
});
