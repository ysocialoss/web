import assert from "node:assert/strict";
import test from "node:test";
import {
  closeLoginPrompt,
  loginPromptCopy,
  openLoginPrompt,
  readLoginPrompt,
  subscribeLoginPrompt,
} from "../src/features/auth/login-prompt.ts";

test("every action explains why an account is needed", () => {
  for (const kind of ["like", "reply", "repost", "quote", "vote", "voice", "post", "follow", "login", "profile"]) {
    const copy = loginPromptCopy(kind);
    assert.ok(copy.title.length > 0, kind);
    assert.ok(copy.description.length > 0, kind);
  }
});

test("the handle prompt has no description", () => {
  assert.deepEqual(loginPromptCopy("join"), { title: "Grab your handle", description: "" });
});

test("the follow prompt names the person", () => {
  assert.equal(loginPromptCopy("follow", "Mira").title, "Keep up with Mira");
});

test("opening and closing notifies listeners and remembers the opener", () => {
  const opener = { focus() {} };
  let calls = 0;
  const stop = subscribeLoginPrompt(() => calls++);
  openLoginPrompt("vote", { opener });
  assert.equal(readLoginPrompt()?.kind, "vote");
  assert.equal(readLoginPrompt()?.title, "Cast your vote");
  assert.equal(readLoginPrompt()?.opener, opener);
  closeLoginPrompt();
  assert.equal(readLoginPrompt(), null);
  closeLoginPrompt();
  assert.equal(calls, 2);
  stop();
  openLoginPrompt("like", { opener });
  assert.equal(calls, 2);
  closeLoginPrompt();
});

test("opening without a document keeps no opener", () => {
  openLoginPrompt("post");
  assert.equal(readLoginPrompt()?.opener, null);
  closeLoginPrompt();
});
