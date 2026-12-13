import assert from "node:assert/strict";
import test from "node:test";
import { onComposerFocusRequest, requestComposerFocus, shouldFocusComposer } from "../src/lib/composer-focus.ts";

const page = { body: null };
function element({ editable = false, keyboard = false, inside = null } = {}) {
  return {
    ownerDocument: page,
    matches: (selector) => (selector === ":focus-visible" ? keyboard : editable),
    closest: (selector) => (inside && selector.includes(inside) ? {} : null),
  };
}

const body = element();
page.body = body;
const target = element({ editable: true });
const base = { coarse: false, active: body, target, scroller: null, selecting: false, popupOpen: false };

test("hovering the chat focuses the composer when nothing else holds focus", () => {
  assert.equal(shouldFocusComposer(base), true);
  assert.equal(shouldFocusComposer({ ...base, active: null }), true);
  const scroller = element();
  assert.equal(shouldFocusComposer({ ...base, active: scroller, scroller }), true);
  assert.equal(shouldFocusComposer({ ...base, active: element() }), true);
});

test("hovering never steals focus from typing, selecting, menus or keyboard users", () => {
  assert.equal(shouldFocusComposer({ ...base, active: target }), false);
  assert.equal(shouldFocusComposer({ ...base, coarse: true }), false);
  assert.equal(shouldFocusComposer({ ...base, selecting: true }), false);
  assert.equal(shouldFocusComposer({ ...base, popupOpen: true }), false);
  assert.equal(shouldFocusComposer({ ...base, active: element({ editable: true }) }), false);
  assert.equal(shouldFocusComposer({ ...base, active: element({ keyboard: true }) }), false);
  assert.equal(shouldFocusComposer({ ...base, active: element({ inside: "dialog" }) }), false);
});

test("focus requests reach every listener until it unsubscribes", () => {
  let calls = 0;
  const stop = onComposerFocusRequest(() => calls++);
  requestComposerFocus();
  stop();
  requestComposerFocus();
  assert.equal(calls, 1);
});
