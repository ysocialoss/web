export type ScreenShareQualityId = "1080p30" | "720p60" | "720p30" | "480p30" | "360p15";

export type ScreenShareQuality = {
  id: ScreenShareQualityId;
  label: string;
  hint: string;
  width: number;
  height: number;
  fps: number;
  bitrate: number;
  contentHint: "detail" | "motion";
  degradation: RTCDegradationPreference;
};

export const SCREEN_SHARE_QUALITIES: readonly ScreenShareQuality[] = [
  { id: "1080p30", label: "1080p 30 FPS", hint: "Sharpest text", width: 1920, height: 1080, fps: 30, bitrate: 6_000_000, contentHint: "detail", degradation: "maintain-resolution" },
  { id: "720p60", label: "720p 60 FPS", hint: "Smooth motion for games and video", width: 1280, height: 720, fps: 60, bitrate: 5_000_000, contentHint: "motion", degradation: "maintain-framerate" },
  { id: "720p30", label: "720p 30 FPS", hint: "Good for most things", width: 1280, height: 720, fps: 30, bitrate: 3_000_000, contentHint: "detail", degradation: "balanced" },
  { id: "480p30", label: "480p 30 FPS", hint: "Uses less bandwidth", width: 854, height: 480, fps: 30, bitrate: 1_500_000, contentHint: "detail", degradation: "balanced" },
  { id: "360p15", label: "360p 15 FPS", hint: "Data saver", width: 640, height: 360, fps: 15, bitrate: 600_000, contentHint: "detail", degradation: "balanced" },
];

export const DEFAULT_SCREEN_SHARE_QUALITY: ScreenShareQualityId = "720p30";
export const PREVIEW_LAYER = { width: 640, height: 360, fps: 3, bitrate: 200_000 };
export const MAX_PREVIEW_STREAMS = 6;
export const MAX_WATCHED_STREAMS = 25;
export const WATCH_GRACE_MS = 15_000;

const qualityKey = "ysocial:screen-share-quality";

export function screenShareQuality(id: string | null | undefined): ScreenShareQuality {
  const find = (want: string | null | undefined) => SCREEN_SHARE_QUALITIES.find((quality) => quality.id === want);
  return find(id) ?? find(DEFAULT_SCREEN_SHARE_QUALITY) ?? SCREEN_SHARE_QUALITIES[0];
}

export function hasPreviewLayer(quality: ScreenShareQuality) {
  return quality.height > PREVIEW_LAYER.height;
}

type Store = Pick<Storage, "getItem" | "setItem">;

const defaultStore = (): Store | undefined => (typeof localStorage === "undefined" ? undefined : localStorage);

export function savedScreenShareQuality(store = defaultStore()) {
  try {
    return screenShareQuality(store?.getItem(qualityKey)).id;
  } catch {
    return DEFAULT_SCREEN_SHARE_QUALITY;
  }
}

export function saveScreenShareQuality(id: ScreenShareQualityId, store = defaultStore()) {
  try {
    store?.setItem(qualityKey, id);
  } catch {
    return;
  }
}

export function formatBitrate(bitsPerSecond: number) {
  if (bitsPerSecond >= 1_000_000) return `${Number((bitsPerSecond / 1_000_000).toFixed(1))} Mbps`;
  return `${Math.round(bitsPerSecond / 1000)} kbps`;
}

export function parseWatching(value: string | undefined | null) {
  if (!value) return [];
  return [...new Set(value.split(",").map((id) => id.trim()).filter(Boolean))].slice(0, MAX_WATCHED_STREAMS);
}

export function sameIds(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

export type GridLayout = { columns: number; rows: number; tileWidth: number; tileHeight: number };

export function gridLayout(count: number, width: number, height: number, gap: number, aspect = 16 / 9): GridLayout {
  if (count <= 0 || width <= 0 || height <= 0) return { columns: 1, rows: count > 0 ? count : 0, tileWidth: 0, tileHeight: 0 };
  let best: GridLayout = { columns: 1, rows: count, tileWidth: 0, tileHeight: 0 };
  for (let columns = 1; columns <= count; columns++) {
    const rows = Math.ceil(count / columns);
    const byWidth = (width - gap * (columns - 1)) / columns;
    const byHeight = ((height - gap * (rows - 1)) / rows) * aspect;
    const tileWidth = Math.floor(Math.max(0, Math.min(byWidth, byHeight)));
    if (tileWidth > best.tileWidth) best = { columns, rows, tileWidth, tileHeight: Math.floor(tileWidth / aspect) };
  }
  return best;
}

export function pruneWatching(
  watching: readonly string[],
  live: ReadonlySet<string>,
  missing: Map<string, number>,
  now: number,
  grace = WATCH_GRACE_MS,
) {
  for (const id of [...missing.keys()]) if (live.has(id) || !watching.includes(id)) missing.delete(id);
  for (const id of watching) if (!live.has(id) && !missing.has(id)) missing.set(id, now);
  const kept = watching.filter((id) => live.has(id) || now - (missing.get(id) ?? now) < grace);
  for (const id of [...missing.keys()]) if (!kept.includes(id)) missing.delete(id);
  const since = [...missing.values()];
  return { kept, recheckIn: since.length ? Math.max(0, Math.min(...since) + grace - now) : null };
}

export const MAX_ZOOM = 8;

export type Zoom = { scale: number; x: number; y: number };

export const NO_ZOOM: Zoom = { scale: 1, x: 0, y: 0 };

export function clampZoom(zoom: Zoom, width: number, height: number): Zoom {
  const scale = Math.min(MAX_ZOOM, Math.max(1, zoom.scale));
  if (scale <= 1) return NO_ZOOM;
  return {
    scale,
    x: Math.min(0, Math.max(width - width * scale, zoom.x)),
    y: Math.min(0, Math.max(height - height * scale, zoom.y)),
  };
}

export function zoomAt(zoom: Zoom, deltaY: number, px: number, py: number, width: number, height: number): Zoom {
  const scale = Math.min(MAX_ZOOM, Math.max(1, zoom.scale * Math.exp(-deltaY * 0.002)));
  const ratio = scale / zoom.scale;
  return clampZoom({ scale, x: px - (px - zoom.x) * ratio, y: py - (py - zoom.y) * ratio }, width, height);
}

export type Point = { x: number; y: number };

export function pinchZoom(start: Zoom, from: Point, fromDistance: number, to: Point, toDistance: number, width: number, height: number): Zoom {
  if (!(fromDistance > 0) || !(toDistance > 0)) return clampZoom(start, width, height);
  const scale = Math.min(MAX_ZOOM, Math.max(1, start.scale * (toDistance / fromDistance)));
  const anchor = { x: (from.x - start.x) / start.scale, y: (from.y - start.y) / start.scale };
  return clampZoom({ scale, x: to.x - anchor.x * scale, y: to.y - anchor.y * scale }, width, height);
}

export function fitAspect(aspect: number, width: number, height: number) {
  if (!(aspect > 0) || width <= 0 || height <= 0) return { width: 0, height: 0 };
  const fitted = Math.min(width, height * aspect);
  return { width: Math.floor(fitted), height: Math.floor(fitted / aspect) };
}

export function captureSize(source: { width?: number; height?: number }, quality: Pick<ScreenShareQuality, "width" | "height">) {
  const width = source.width ?? 0;
  const height = source.height ?? 0;
  if (!(width > 0 && height > 0)) return { width: quality.width, height: quality.height };
  const scale = Math.min(1, quality.width / width, quality.height / height);
  return { width: Math.max(2, Math.floor(width * scale)), height: Math.max(2, Math.floor(height * scale)) };
}

const INTERNAL_LABEL = /^(screen|window|web-contents-media-stream):/;
const MONITOR_LABEL = /\bmonitor\b|^screen\b|^display\b/i;

export function shareSourceName(surface: string | undefined, label: string | undefined) {
  const name = label && !INTERNAL_LABEL.test(label) ? label.trim() : "";
  const kind = surface ?? (name && MONITOR_LABEL.test(name) ? "monitor" : undefined);
  if (kind === "monitor") return name ? `Entire screen (${name})` : "Your entire screen";
  if (kind === "window") return name || "A window";
  if (kind === "browser") return name || "A browser tab";
  return name || "Your screen";
}
