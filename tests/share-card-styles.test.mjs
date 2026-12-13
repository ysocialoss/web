import assert from "node:assert/strict";
import test from "node:test";
import { cardAvatarUrl, carouselSlots, echoLine, formatDuration, formatShareCount, normalizeWave, paletteName, pollShares, textSize } from "../src/features/sharing/share-card-styles.ts";

test("text size shrinks as the text grows and attachments raise the minimum", () => {
  assert.equal(textSize(20, false), "xl");
  assert.equal(textSize(100, false), "l");
  assert.equal(textSize(200, false), "m");
  assert.equal(textSize(400, false), "s");
  assert.equal(textSize(20, true), "l");
  assert.equal(textSize(100, true), "m");
});

test("durations and counts are short", () => {
  assert.equal(formatDuration(214), "3:34");
  assert.equal(formatDuration(5), "0:05");
  assert.equal(formatShareCount(84), "84");
  assert.equal(formatShareCount(1234), "1.2k");
  assert.equal(formatShareCount(25_400), "25k");
});

test("poll shares are percentages and empty polls are zero", () => {
  assert.deepEqual(pollShares([{ votes: 1 }, { votes: 3 }]), [25, 75]);
  assert.deepEqual(pollShares([{ votes: 0 }, { votes: 0 }]), [0, 0]);
});

test("waves resample to a fixed number of bars with a floor", () => {
  const bars = normalizeWave([0, 50, 100], 6);
  assert.equal(bars.length, 6);
  assert.equal(Math.max(...bars), 100);
  assert.ok(Math.min(...bars) >= 12);
  assert.equal(normalizeWave([], 4).length, 4);
});

test("echo lines repeat short names so the rows run across the card", () => {
  assert.equal(echoLine("Mira Kowalski"), "Mira Kowalski Mira Kowalski Mira Kowalski");
  const short = echoLine("azy");
  assert.ok(short.length >= 40);
  assert.ok(short.split(" ").every((word) => word === "azy"));
  assert.ok(echoLine("  ").startsWith("ysocial ysocial"));
});

test("card avatars stay on the same origin", () => {
  assert.equal(cardAvatarUrl({ id: "u1", avatarUrl: null }), null);
  assert.equal(cardAvatarUrl({ id: "u1", avatarUrl: "/api/avatars/a.png" }), "/api/avatars/a.png");
  assert.equal(cardAvatarUrl({ id: "u1", avatarUrl: "https://avatars.example.test/1" }), "/api/avatars/identity/u1");
  assert.equal(cardAvatarUrl({ id: "u1", avatarUrl: "//evil.test/a.png" }), "/api/avatars/identity/u1");
});

test("palette names read as words", () => {
  assert.equal(paletteName("bubblegum"), "Bubblegum");
});

test("the carousel shows neighbours on both sides and wraps around", () => {
  assert.deepEqual(carouselSlots(0, 8), [{ index: 6, offset: -2 }, { index: 7, offset: -1 }, { index: 0, offset: 0 }, { index: 1, offset: 1 }, { index: 2, offset: 2 }]);
  assert.deepEqual(carouselSlots(1, 3).map(({ index }) => index), [0, 1, 2]);
  assert.deepEqual(carouselSlots(0, 1), [{ index: 0, offset: 0 }]);
});
