import assert from "node:assert/strict";
import test from "node:test";
import { pronounsFor, pronounPresets } from "../src/features/auth/onboarding-choices.ts";
import { loginPageHref, readLoginIntent } from "../src/features/auth/login-prompt.ts";
import { cnsLoginHref } from "../src/features/auth/invite-intent.ts";

test("skipping pronouns sends nothing and custom pronouns are trimmed", () => {
  assert.equal(pronounsFor("skip", "ze/zir"), "");
  assert.equal(pronounsFor("custom", "  ze/zir  "), "ze/zir");
  for (const preset of pronounPresets) assert.equal(pronounsFor(preset, "ignored"), preset);
});

test("login links carry where people came from", () => {
  assert.equal(loginPageHref("like"), "/login?from=like");
  assert.equal(loginPageHref("follow", "Dust"), "/login?from=follow&name=Dust");
  assert.equal(readLoginIntent("?from=follow&name=Dust").title, "Keep up with Dust");
  assert.equal(readLoginIntent("?from=invite").title, "Skip the line");
  assert.equal(readLoginIntent("?from=nonsense").kind, "login");
  assert.equal(readLoginIntent("").title, "Welcome back");
});

test("an invite rides along to the CNS login", () => {
  assert.equal(cnsLoginHref(null), "/auth/login");
  assert.equal(cnsLoginHref({ code: "AbC", inviter: "Dust" }), "/auth/login?invite=AbC");
});
