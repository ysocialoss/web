export const shareStyles = [
  { id: "clean", name: "Clean", palettes: ["paper", "ink", "mint"] },
  { id: "card", name: "Card", palettes: ["forest", "daylight", "sunset", "ocean"] },
  { id: "poster", name: "Poster", palettes: ["green", "forest", "bone"] },
  { id: "quote", name: "Quote", palettes: ["cream", "night", "sage"] },
  { id: "aurora", name: "Aurora", palettes: ["citrus", "grove", "sunrise"] },
  { id: "sticker", name: "Sticker", palettes: ["lime", "bubblegum", "sky"] },
  { id: "bubble", name: "Bubble", palettes: ["night", "day", "green"] },
  { id: "echo", name: "Echo", palettes: ["forest", "paper", "violet"] },
] as const;

export const shareFormats = [
  { id: "story", name: "Story", width: 1080, height: 1920 },
  { id: "portrait", name: "Portrait", width: 1080, height: 1350 },
  { id: "square", name: "Square", width: 1080, height: 1080 },
] as const;

export type ShareStyleId = (typeof shareStyles)[number]["id"];
export type ShareFormatId = (typeof shareFormats)[number]["id"];

export const textSizes = ["xl", "l", "m", "s"] as const;
export type TextSize = (typeof textSizes)[number];

export function textSize(length: number, hasAttachment: boolean): TextSize {
  const level = length <= 70 ? 0 : length <= 140 ? 1 : length <= 240 ? 2 : 3;
  return textSizes[hasAttachment ? Math.max(level, length <= 70 ? 1 : 2) : level];
}

export function formatDuration(seconds: number) {
  const total = Math.max(0, Math.round(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function formatShareCount(value: number) {
  if (value < 1000) return String(value);
  const short = value < 10_000 ? Math.round(value / 100) / 10 : Math.round(value / 1000);
  return `${short}k`;
}

export function pollShares(options: { votes: number }[]) {
  const total = options.reduce((sum, { votes }) => sum + votes, 0);
  return options.map(({ votes }) => (total ? Math.round((votes / total) * 100) : 0));
}

export function normalizeWave(wave: number[], bars = 36) {
  if (!wave.length) return Array.from({ length: bars }, () => 30);
  const peak = Math.max(...wave, 1);
  return Array.from({ length: bars }, (_, index) => {
    const value = wave[Math.min(wave.length - 1, Math.floor((index / bars) * wave.length))] ?? 0;
    return Math.max(12, Math.round((value / peak) * 100));
  });
}

export function echoLine(name: string, minLength = 40) {
  const word = name.trim() || "ysocial";
  return Array.from({ length: Math.max(2, Math.ceil((minLength + 1) / (word.length + 1))) }, () => word).join(" ");
}

export const songProgress = 0.35;

export function paletteName(id: string) {
  return id.charAt(0).toUpperCase() + id.slice(1);
}

export function cardAvatarUrl(user: { id: string; avatarUrl: string | null }) {
  if (!user.avatarUrl) return null;
  if (user.avatarUrl.startsWith("/") && !user.avatarUrl.startsWith("//")) return user.avatarUrl;
  return `/api/avatars/identity/${encodeURIComponent(user.id)}`;
}

export function carouselSlots(current: number, count: number, reach = 2) {
  const slots: { index: number; offset: number }[] = [];
  const span = Math.min(reach, Math.floor((count - 1) / 2));
  for (let offset = -span || 0; offset <= span; offset++) slots.push({ index: (current + offset + count) % count, offset });
  return slots;
}
