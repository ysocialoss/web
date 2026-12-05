import type { EventImage } from "./events-api";

export type DraftValues = Record<string, string | boolean>;
export type DraftImage = { image: EventImage; uploadedAt: number | null };
export type Draft = { values: DraftValues; images: Record<string, DraftImage> };

const stagedLifetimeMs = 50 * 60 * 1000;
const keyOf = (slug: string, target: string) => `ysocial:event-draft:v2:${slug}:${target}`;

function isImage(value: unknown): value is EventImage {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    typeof item.width === "number" &&
    typeof item.height === "number" &&
    (typeof item.blurhash === "string" || item.blurhash === null)
  );
}

export function loadDraft(slug: string, target: string): Draft | null {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(keyOf(slug, target)) ?? "null");
    if (!parsed || typeof parsed !== "object") return null;
    const source = parsed as { values?: unknown; images?: unknown };
    const values: DraftValues = {};
    if (source.values && typeof source.values === "object")
      for (const [key, value] of Object.entries(source.values))
        if (typeof value === "string" || typeof value === "boolean") values[key] = value;
    const images: Record<string, DraftImage> = {};
    if (source.images && typeof source.images === "object")
      for (const [key, entry] of Object.entries(source.images)) {
        const item = entry as { image?: unknown; uploadedAt?: unknown };
        if (!isImage(item.image)) continue;
        const uploadedAt = typeof item.uploadedAt === "number" ? item.uploadedAt : null;
        if (uploadedAt !== null && Date.now() - uploadedAt > stagedLifetimeMs) {
          delete values[key];
          continue;
        }
        images[key] = { image: item.image, uploadedAt };
      }
    return { values, images };
  } catch {
    return null;
  }
}

export function saveDraft(slug: string, target: string, draft: Draft) {
  try {
    const empty =
      Object.keys(draft.images).length === 0 &&
      Object.values(draft.values).every((value) => value === "" || value === false);
    if (empty) localStorage.removeItem(keyOf(slug, target));
    else localStorage.setItem(keyOf(slug, target), JSON.stringify(draft));
  } catch {
    return;
  }
}

export function clearDraft(slug: string, target: string) {
  try {
    localStorage.removeItem(keyOf(slug, target));
  } catch {
    return;
  }
}

export function hasDraft(slug: string, target: string) {
  return loadDraft(slug, target) !== null;
}
