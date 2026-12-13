export const MAX_WAVE_BARS = 40;

export function fitWaveBars(levels: readonly number[], max = MAX_WAVE_BARS): number[] {
  if (levels.length <= max) return [...levels];
  return Array.from({ length: max }, (_, bar) => {
    const from = Math.floor((bar / max) * levels.length);
    const to = Math.max(from + 1, Math.floor(((bar + 1) / max) * levels.length));
    return Math.max(...levels.slice(from, to));
  });
}
