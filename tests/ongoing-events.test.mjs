import assert from "node:assert/strict";
import test from "node:test";
import { ongoingEvents, ongoingLimit, phaseEndLabel } from "../src/features/events/ongoing.ts";

const now = Date.parse("2026-12-13T12:00:00Z");
const at = (hours) => new Date(now + hours * 3_600_000).toISOString();
const event = (slug, phase, kind, endsIn) => ({
  slug, title: slug, tagline: "", cover: null, coverSquare: null, phase,
  stage: kind ? { kind, title: kind, endsAt: endsIn === null ? null : at(endsIn) } : null,
  startsAt: at(-48), endsAt: at(240),
});

test("only live and judging events count, soonest phase end first", () => {
  const list = [
    event("later", "live", "submission", 50),
    event("upcoming", "upcoming", "info", 5),
    event("judged", "judging", "review", 3),
    event("over", "ended", "results", 1),
  ];
  assert.deepEqual(ongoingEvents(list, now).map(({ slug }) => slug), ["judged", "later"]);
});

test("events whose phase already ended are left out", () => {
  assert.deepEqual(ongoingEvents([event("stale", "live", "voting", -1)], now), []);
});

test("without a stage end the event end is used", () => {
  const list = [event("open", "live", "voting", null), event("soon", "live", "voting", 2)];
  assert.deepEqual(ongoingEvents(list, now).map(({ slug }) => slug), ["soon", "open"]);
});

test("at most a few events are shown", () => {
  const list = Array.from({ length: 6 }, (_, index) => event(`e${index}`, "live", "voting", index + 1));
  assert.equal(ongoingEvents(list, now).length, ongoingLimit);
});

test("the label names the phase and when it ends", () => {
  assert.equal(phaseEndLabel(event("a", "live", "voting", 0.25), now, "en"), "Voting closes in 15 minutes");
  assert.equal(phaseEndLabel(event("a", "live", "submission", 5), now, "en"), "Submissions close in 5 hours");
  assert.equal(phaseEndLabel(event("a", "judging", "review", 72), now, "en"), "Review ends in 3 days");
  assert.equal(phaseEndLabel(event("a", "live", null, 0), now, "en"), "Ends in 10 days");
});
