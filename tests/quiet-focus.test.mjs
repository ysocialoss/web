import assert from "node:assert/strict";
import test from "node:test";
import { QUIET_FOCUS, quietFocus } from "../src/lib/quiet-focus.ts";

function fakeElement() {
  const attributes = new Map();
  const listeners = new Map();
  return {
    attributes,
    listeners,
    setAttribute: (name, value) => attributes.set(name, value),
    removeAttribute: (name) => attributes.delete(name),
    addEventListener: (name, listener) => listeners.set(name, listener),
    removeEventListener: (name, listener) => { if (listeners.get(name) === listener) listeners.delete(name); },
  };
}

test("marks the element until it loses focus", () => {
  const element = fakeElement();
  quietFocus(element);
  assert.equal(element.attributes.has(QUIET_FOCUS), true);
  element.listeners.get("blur")();
  assert.equal(element.attributes.has(QUIET_FOCUS), false);
  assert.equal(element.listeners.size, 0);
});

test("a key press brings the focus ring back", () => {
  const element = fakeElement();
  quietFocus(element);
  element.listeners.get("keydown")();
  assert.equal(element.attributes.has(QUIET_FOCUS), false);
});

test("does nothing without an element", () => {
  assert.doesNotThrow(() => quietFocus(null)());
});
