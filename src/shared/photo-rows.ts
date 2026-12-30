export type RowPlacement = {
  /** Fraction of the row's free width taken by the photo. */
  share: number;
  /** Gaps between photos in the row, subtracted from its free width. */
  gaps: number;
  /** Fraction left empty before and after the photo, to centre short rows. */
  before: number;
  after: number;
};

/** A row never grows taller than the target height divided by this. */
const SHORTEST_ROW = 0.6;

/**
 * Splits photos, in order, into rows whose complete images share one height
 * and fill the width. `target` is the preferred sum of width/height ratios per
 * row: a larger value gives shorter rows with more photos.
 */
export function photoRows(ratios: number[], target: number): RowPlacement[] {
  // best[end]: cheapest way to split the first `end` photos into rows.
  const best = [{ cost: 0, start: 0 }];
  for (let end = 1; end <= ratios.length; end++) {
    let sum = 0;
    best[end] = { cost: Infinity, start: 0 };
    for (let start = end - 1; start >= 0; start--) {
      sum += ratios[start];
      const cost = best[start].cost + Math.log(sum / target) ** 2;
      if (cost < best[end].cost) best[end] = { cost, start };
    }
  }
  const placements: RowPlacement[] = [];
  for (let end = ratios.length; end > 0; end = best[end].start) {
    const row = ratios.slice(best[end].start, end);
    const sum = row.reduce((total, ratio) => total + ratio, 0);
    const width = Math.max(sum, target * SHORTEST_ROW);
    const margin = (1 - sum / width) / 2;
    placements.unshift(
      ...row.map((ratio, index) => ({
        share: ratio / width,
        gaps: row.length - 1,
        before: index === 0 ? margin : 0,
        after: index === row.length - 1 ? margin : 0,
      })),
    );
  }
  return placements;
}
