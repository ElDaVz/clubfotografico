import { expect, it } from "vitest";
import { dominantTone, lightenPixels } from "../../src/shared/dominant-tone";

const fill = (count: number, color: [number, number, number], alpha = 255) =>
  Array.from({ length: count }, () => [...color, alpha]).flat();

it("takes the hue that covers most of the photograph", () => {
  const orange = dominantTone(fill(10, [230, 130, 40]))!;
  const green = dominantTone(fill(10, [70, 140, 60]))!;
  expect(orange.hue).toBeGreaterThan(45);
  expect(orange.hue).toBeLessThan(75);
  expect(green.hue).toBeGreaterThan(130);
  expect(green.hue).toBeLessThan(155);
  expect(
    dominantTone([
      ...fill(70, [70, 140, 60]),
      ...fill(20, [230, 130, 40]),
      ...fill(200, [4, 4, 4]),
      ...fill(200, [252, 252, 252]),
    ])!.hue,
  ).toBeCloseTo(green.hue, 0);
});
it("keeps gray photographs neutral and ignores transparent or missing pixels", () => {
  expect(dominantTone(fill(20, [128, 128, 128]))).toEqual({
    hue: 0,
    chroma: 0,
  });
  expect(dominantTone(fill(20, [230, 130, 40], 0))).toBeNull();
  expect(dominantTone([])).toBeNull();
});
it("lightens a photograph into washes that keep their hue", () => {
  const pixels = Uint8ClampedArray.from([
    ...fill(1, [180, 40, 40]),
    ...fill(1, [30, 60, 160]),
    ...fill(1, [0, 0, 0]),
  ]);
  lightenPixels(pixels);
  const [red, blue, black] = [0, 4, 8].map((start) => [
    ...pixels.slice(start, start + 4),
  ]);
  expect(red[0]).toBeGreaterThan(red[2] + 30);
  expect(blue[2]).toBeGreaterThan(blue[0] + 30);
  expect(Math.min(...black)).toBeGreaterThan(235);
  for (const color of [red, blue])
    expect(Math.min(...color)).toBeGreaterThan(150);
});
