import assert from "node:assert/strict";
import test from "node:test";
import { seenPositions } from "../src/features/dms/seen-markers.ts";

const at = (minute) => `2026-01-01T00:0${minute}:00.000Z`;
const message = (id, senderId, minute, readBy = []) => ({ id, senderId, createdAt: at(minute), readBy });

test("a reader's marker sits on the newest message they read", () => {
  const messages = [message("m1", "me", 1, [{ userId: "a", readAt: at(2) }]), message("m2", "me", 3)];
  const positions = seenPositions(messages, "me");
  assert.equal(positions.get("a").messageId, "m1");
});

test("a reader's own newer message moves their marker", () => {
  const messages = [message("m1", "me", 1, [{ userId: "a", readAt: at(2) }]), message("m2", "a", 3)];
  const positions = seenPositions(messages, "me");
  assert.equal(positions.get("a").messageId, "m2");
  assert.equal(positions.get("a").receipt.readAt, at(3));
});

test("a later read beats an earlier message by the same person", () => {
  const messages = [message("m1", "a", 1), message("m2", "me", 2, [{ userId: "a", readAt: at(3) }])];
  assert.equal(seenPositions(messages, "me").get("a").messageId, "m2");
});

test("system events and the viewer are ignored", () => {
  const messages = [{ ...message("m1", "a", 1), system: { kind: "joined" } }, message("m2", "me", 2, [{ userId: "me", readAt: at(3) }])];
  assert.equal(seenPositions(messages, "me").size, 0);
});
