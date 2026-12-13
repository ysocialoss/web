export type RailState = "in" | "out" | "next";

export const DECK_SPAN = 0.7;
export const RAIL_STEP = 0.9;

export function deckProgress(scrollTop: number, viewportHeight: number) {
  if (viewportHeight <= 0) return 1;
  return Math.min(1, Math.max(0, scrollTop / (viewportHeight * DECK_SPAN)));
}

export function railStates({
  count,
  keep,
  scrollTop,
  stageTop,
  viewportHeight,
  lead,
}: {
  count: number;
  keep: number | null;
  scrollTop: number;
  stageTop: number;
  viewportHeight: number;
  lead: number;
}): RailState[] {
  const at = Math.floor((scrollTop - stageTop + viewportHeight * lead) / (viewportHeight * RAIL_STEP));
  const active = at < 0 ? -1 : keep !== null && at >= keep ? keep : Math.min(at, count);
  return Array.from({ length: count }, (_, index) =>
    index === active ? "in" : index < active ? "out" : "next");
}

export function inlineFeatureAt(postIndex: number, featureCount: number) {
  if (postIndex < 2 || (postIndex - 2) % 3 !== 0) return null;
  const feature = (postIndex - 2) / 3;
  return feature < featureCount ? feature : null;
}

export function waveHeights(count: number, seed = 0.9) {
  return Array.from({ length: count }, (_, index) => 30 + Math.round(Math.abs(Math.sin(index * seed) * 70)));
}
