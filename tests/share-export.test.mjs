import assert from "node:assert/strict";
import test from "node:test";
import { exportErrorMessage, exportScale, isCancel } from "../src/features/sharing/share-export.ts";

test("exports scale the preview up to the target width", () => {
  assert.equal(exportScale(270, 1080), 4);
  assert.equal(exportScale(0, 1080), 1);
});

test("blocked clipboard and share calls get a clear message, not a trace code", () => {
  const blocked = new DOMException("denied", "NotAllowedError");
  assert.match(exportErrorMessage(blocked, "copy"), /didn't allow copying/);
  assert.match(exportErrorMessage(blocked, "share"), /didn't allow sharing/);
  assert.match(exportErrorMessage(new DOMException("no", "NotSupportedError"), "copy"), /can't copy images/);
  assert.doesNotMatch(exportErrorMessage(new Error("boom"), "download"), /YS-/);
});

test("a dismissed share sheet is not an error", () => {
  assert.ok(isCancel(new DOMException("cancel", "AbortError")));
  assert.ok(!isCancel(new Error("cancel")));
});
