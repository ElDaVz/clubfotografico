import { expect, it } from "vitest";
import { photoRows, type RowPlacement } from "../../src/shared/photo-rows";

/** Rebuilds rows the way CSS wraps them: by filling the available width. */
function rows(placements: RowPlacement[]) {
  const result: RowPlacement[][] = [];
  let used = 1;
  for (const placement of placements) {
    if (used > 0.999) {
      result.push([]);
      used = 0;
    }
    result.at(-1)!.push(placement);
    used += placement.before + placement.share + placement.after;
  }
  return result;
}
const club = [1.33, 0.56, 0.66, 1.73, 0.82, 1.26, 1.5];

it("returns nothing without photos", () => {
  expect(photoRows([], 3.4)).toEqual([]);
});
it.each([1.9, 2.6, 3.4])(
  "fills every row with photos of one shared height at target %s",
  (target) => {
    for (const ratios of [
      club,
      Array(7).fill(0.667),
      Array(7).fill(1.5),
      [3, 0.5, 0.5, 3],
      [0.5, 6, 0.5],
    ]) {
      const placements = photoRows(ratios, target);
      expect(placements).toHaveLength(ratios.length);
      const grouped = rows(placements);
      let index = 0;
      for (const row of grouped) {
        // Without gaps, height is width divided by the photo's own ratio.
        const heights = row.map(({ share }) => share / ratios[index++]);
        for (const height of heights) expect(height).toBeCloseTo(heights[0], 9);
        for (const { gaps } of row) expect(gaps).toBe(row.length - 1);
        expect(
          row.reduce((sum, p) => sum + p.before + p.share + p.after, 0),
        ).toBeCloseTo(1, 9);
      }
      expect(index).toBe(ratios.length);
    }
  },
);
it("balances the club cover instead of leaving one photo alone", () => {
  expect(rows(photoRows(club, 3.4)).map((row) => row.length)).toEqual([4, 3]);
  expect(rows(photoRows(club, 1.9)).map((row) => row.length)).toEqual([
    2, 2, 2, 1,
  ]);
});
it("limits and centres a lone portrait instead of enlarging it", () => {
  const [photo] = photoRows([0.667], 3.4);
  expect(photo.share).toBeLessThan(0.4);
  expect(photo.before).toBeCloseTo(photo.after, 9);
  expect(photo.before).toBeGreaterThan(0.25);
});
