import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_SCREEN_SHARE_QUALITY,
  SCREEN_SHARE_QUALITIES,
  formatBitrate,
  gridLayout,
  hasPreviewLayer,
  parseWatching,
  pruneWatching,
  sameIds,
  saveScreenShareQuality,
  savedScreenShareQuality,
  screenShareQuality,
} from "../src/lib/screen-share.ts";

test("qualities top out at 1080p30 or 720p60 and get cheaper down the list", () => {
  const top = SCREEN_SHARE_QUALITIES.map(({ width, height, fps }) => `${width}x${height}@${fps}`);
  assert.deepEqual(top.slice(0, 2), ["1920x1080@30", "1280x720@60"]);
  for (const quality of SCREEN_SHARE_QUALITIES) {
    assert.ok(quality.width * quality.height * quality.fps <= Math.max(1920 * 1080 * 30, 1280 * 720 * 60));
    assert.ok(quality.bitrate >= 600_000 && quality.bitrate <= 6_000_000);
  }
  const rates = SCREEN_SHARE_QUALITIES.map((quality) => quality.bitrate);
  assert.deepEqual(rates, [...rates].sort((a, b) => b - a));
  assert.equal(screenShareQuality("720p60").contentHint, "motion");
  assert.equal(screenShareQuality("720p60").degradation, "maintain-framerate");
  assert.equal(screenShareQuality("1080p30").degradation, "maintain-resolution");
});

test("unknown or missing quality ids fall back to the default", () => {
  assert.equal(screenShareQuality("4k").id, DEFAULT_SCREEN_SHARE_QUALITY);
  assert.equal(screenShareQuality(null).id, DEFAULT_SCREEN_SHARE_QUALITY);
  assert.equal(screenShareQuality("480p30").id, "480p30");
});

test("only qualities above 360p get a separate preview layer", () => {
  assert.equal(hasPreviewLayer(screenShareQuality("1080p30")), true);
  assert.equal(hasPreviewLayer(screenShareQuality("480p30")), true);
  assert.equal(hasPreviewLayer(screenShareQuality("360p15")), false);
});

test("the chosen quality is remembered and bad stores are survived", () => {
  const values = new Map();
  const store = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  assert.equal(savedScreenShareQuality(store), DEFAULT_SCREEN_SHARE_QUALITY);
  saveScreenShareQuality("720p60", store);
  assert.equal(savedScreenShareQuality(store), "720p60");
  values.set("ysocial:screen-share-quality", "8k");
  assert.equal(savedScreenShareQuality(store), DEFAULT_SCREEN_SHARE_QUALITY);
  const broken = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } };
  assert.equal(savedScreenShareQuality(broken), DEFAULT_SCREEN_SHARE_QUALITY);
  assert.doesNotThrow(() => saveScreenShareQuality("480p30", broken));
  assert.equal(savedScreenShareQuality(undefined), DEFAULT_SCREEN_SHARE_QUALITY);
});

test("bitrates read like people expect", () => {
  assert.equal(formatBitrate(6_000_000), "6 Mbps");
  assert.equal(formatBitrate(1_500_000), "1.5 Mbps");
  assert.equal(formatBitrate(600_000), "600 kbps");
});

test("watching lists are parsed without blanks or duplicates", () => {
  assert.deepEqual(parseWatching(undefined), []);
  assert.deepEqual(parseWatching(""), []);
  assert.deepEqual(parseWatching("a,b,,a, c "), ["a", "b", "c"]);
  assert.equal(parseWatching(Array.from({ length: 40 }, (_, index) => `id${index}`).join(",")).length, 25);
  assert.equal(sameIds(["a", "b"], ["a", "b"]), true);
  assert.equal(sameIds(["a", "b"], ["b", "a"]), false);
  assert.equal(sameIds([], ["a"]), false);
});

test("the grid picks the column count with the biggest 16:9 tiles", () => {
  assert.deepEqual(gridLayout(1, 1600, 900, 8), { columns: 1, rows: 1, tileWidth: 1600, tileHeight: 900 });
  assert.equal(gridLayout(2, 1600, 900, 8).columns, 2);
  assert.equal(gridLayout(2, 600, 900, 8).columns, 1);
  assert.equal(gridLayout(4, 1600, 900, 8).columns, 2);
  assert.equal(gridLayout(5, 1600, 900, 8).columns, 3);
  assert.equal(gridLayout(9, 1600, 900, 8).columns, 3);
  for (let count = 1; count <= 12; count++) {
    for (const [width, height] of [[1600, 900], [900, 1600], [360, 640], [1200, 300]]) {
      const layout = gridLayout(count, width, height, 8);
      assert.ok(layout.columns * layout.rows >= count, `${count} tiles fit in ${width}x${height}`);
      assert.ok(layout.columns * layout.tileWidth + (layout.columns - 1) * 8 <= width);
      assert.ok(layout.rows * layout.tileHeight + (layout.rows - 1) * 8 <= height);
      assert.ok(layout.tileWidth > 0);
    }
  }
});

test("an empty or collapsed stage gives empty tiles", () => {
  assert.deepEqual(gridLayout(0, 1600, 900, 8), { columns: 1, rows: 0, tileWidth: 0, tileHeight: 0 });
  assert.equal(gridLayout(3, 0, 900, 8).tileWidth, 0);
  assert.equal(gridLayout(3, 1600, 0, 8).tileWidth, 0);
});

test("a watched stream survives a short drop but not a real end", () => {
  const missing = new Map();
  assert.deepEqual(pruneWatching(["a", "b"], new Set(["a", "b"]), missing, 0, 1000), { kept: ["a", "b"], recheckIn: null });
  assert.deepEqual(pruneWatching(["a", "b"], new Set(["a"]), missing, 100, 1000), { kept: ["a", "b"], recheckIn: 1000 });
  assert.deepEqual(pruneWatching(["a", "b"], new Set(["a"]), missing, 600, 1000), { kept: ["a", "b"], recheckIn: 500 });
  assert.deepEqual(pruneWatching(["a", "b"], new Set(["a", "b"]), missing, 700, 1000), { kept: ["a", "b"], recheckIn: null });
  assert.equal(missing.size, 0);
  pruneWatching(["a", "b"], new Set(["a"]), missing, 2000, 1000);
  assert.deepEqual(pruneWatching(["a", "b"], new Set(["a"]), missing, 3000, 1000), { kept: ["a"], recheckIn: null });
  assert.equal(missing.size, 0);
});

test("unwatched streams leave no grace timers behind", () => {
  const missing = new Map([["gone", 0]]);
  assert.deepEqual(pruneWatching(["a"], new Set(), missing, 10, 1000), { kept: ["a"], recheckIn: 1000 });
  assert.deepEqual([...missing.keys()], ["a"]);
});
