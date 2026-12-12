import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_SCREEN_SHARE_QUALITY,
  MAX_ZOOM,
  shareSourceName,
  NO_ZOOM,
  SCREEN_SHARE_QUALITIES,
  captureSize,
  clampZoom,
  fitAspect,
  formatBitrate,
  gridLayout,
  hasPreviewLayer,
  parseWatching,
  pinchZoom,
  pruneWatching,
  sameIds,
  saveScreenShareQuality,
  savedScreenShareQuality,
  screenShareQuality,
  zoomAt,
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

test("zooming keeps the point under the cursor fixed and stays inside the tile", () => {
  const zoomed = zoomAt(NO_ZOOM, -500, 300, 100, 600, 400);
  assert.ok(zoomed.scale > 1);
  const before = { x: 300, y: 100 };
  const after = { x: (before.x - zoomed.x) / zoomed.scale, y: (before.y - zoomed.y) / zoomed.scale };
  assert.ok(Math.abs(after.x - 300) < 1e-6 && Math.abs(after.y - 100) < 1e-6);
  const corner = zoomAt(NO_ZOOM, -100000, 0, 0, 600, 400);
  assert.equal(corner.scale, MAX_ZOOM);
  assert.deepEqual({ x: corner.x, y: corner.y }, { x: 0, y: 0 });
  const far = zoomAt(NO_ZOOM, -100000, 600, 400, 600, 400);
  assert.deepEqual({ x: far.x, y: far.y }, { x: 600 - 600 * MAX_ZOOM, y: 400 - 400 * MAX_ZOOM });
});

test("zooming out returns to the untouched view and never goes below it", () => {
  const zoomed = zoomAt(NO_ZOOM, -300, 200, 200, 600, 400);
  assert.deepEqual(zoomAt(zoomed, 100000, 200, 200, 600, 400), NO_ZOOM);
  assert.deepEqual(clampZoom({ scale: 0.4, x: 50, y: 50 }, 600, 400), NO_ZOOM);
});

test("pinching keeps the spot between the fingers under them", () => {
  const zoomed = pinchZoom(NO_ZOOM, { x: 300, y: 200 }, 100, { x: 300, y: 200 }, 250, 600, 400);
  assert.equal(zoomed.scale, 2.5);
  assert.ok(Math.abs((300 - zoomed.x) / zoomed.scale - 300) < 1e-6);
  assert.ok(Math.abs((200 - zoomed.y) / zoomed.scale - 200) < 1e-6);
  const moved = pinchZoom(zoomed, { x: 300, y: 200 }, 100, { x: 340, y: 180 }, 100, 600, 400);
  assert.equal(moved.scale, 2.5);
  assert.ok(Math.abs(moved.x - zoomed.x - 40) < 1e-6 && Math.abs(moved.y - zoomed.y + 20) < 1e-6);
});

test("pinching stays between the untouched view and the zoom limit", () => {
  assert.deepEqual(pinchZoom(NO_ZOOM, { x: 300, y: 200 }, 200, { x: 300, y: 200 }, 50, 600, 400), NO_ZOOM);
  assert.equal(pinchZoom(NO_ZOOM, { x: 0, y: 0 }, 10, { x: 0, y: 0 }, 10000, 600, 400).scale, MAX_ZOOM);
  assert.deepEqual(pinchZoom({ scale: 2, x: -100, y: -100 }, { x: 0, y: 0 }, 0, { x: 0, y: 0 }, 50, 600, 400), { scale: 2, x: -100, y: -100 });
});

test("panning is clamped so the picture always covers the tile", () => {
  assert.deepEqual(clampZoom({ scale: 2, x: 100, y: 100 }, 600, 400), { scale: 2, x: 0, y: 0 });
  assert.deepEqual(clampZoom({ scale: 2, x: -9000, y: -9000 }, 600, 400), { scale: 2, x: -600, y: -400 });
});

test("the focused tile follows the stream's own shape", () => {
  assert.deepEqual(fitAspect(16 / 9, 1000, 1000), { width: 1000, height: 562 });
  assert.deepEqual(fitAspect(21 / 9, 1400, 1000), { width: 1400, height: 600 });
  assert.deepEqual(fitAspect(9 / 16, 1000, 800), { width: 450, height: 800 });
  assert.deepEqual(fitAspect(0, 1000, 800), { width: 0, height: 0 });
});

test("capture size keeps the shape of the shared screen and never upscales", () => {
  const p1080 = screenShareQuality("1080p30");
  assert.deepEqual(captureSize({ width: 3440, height: 1440 }, p1080), { width: 1920, height: 803 });
  assert.deepEqual(captureSize({ width: 3840, height: 2160 }, p1080), { width: 1920, height: 1080 });
  assert.deepEqual(captureSize({ width: 1280, height: 720 }, p1080), { width: 1280, height: 720 });
  assert.deepEqual(captureSize({ width: 1080, height: 1920 }, p1080), { width: 607, height: 1080 });
  assert.deepEqual(captureSize({}, p1080), { width: 1920, height: 1080 });
});

test("names the shared source from what the browser reports", () => {
  assert.equal(shareSourceName("monitor", "screen:0:0"), "Your entire screen");
  assert.equal(shareSourceName("window", "window:4521:0"), "A window");
  assert.equal(shareSourceName("browser", "web-contents-media-stream://12:3"), "A browser tab");
  assert.equal(shareSourceName("window", "Spotify Premium"), "Spotify Premium");
  assert.equal(shareSourceName("browser", "  ysocial  "), "ysocial");
  assert.equal(shareSourceName(undefined, "Primary Monitor"), "Entire screen (Primary Monitor)");
  assert.equal(shareSourceName(undefined, "Visual Studio Code"), "Visual Studio Code");
  assert.equal(shareSourceName(undefined, ""), "Your screen");
  assert.equal(shareSourceName(undefined, undefined), "Your screen");
});
