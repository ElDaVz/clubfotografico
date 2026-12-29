/** Hue in degrees and chroma, in the perceptual OKLCH space. */
export type Tone = { hue: number; chroma: number };

const bins = 36;
const linear = (value: number) => {
  const channel = value / 255;
  return channel <= 0.04045
    ? channel / 12.92
    : ((channel + 0.055) / 1.055) ** 2.4;
};

function toOklab(pixels: ArrayLike<number>, index: number) {
  const r = linear(pixels[index]);
  const g = linear(pixels[index + 1]);
  const blue = linear(pixels[index + 2]);
  const l = Math.cbrt(
    0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * blue,
  );
  const m = Math.cbrt(
    0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * blue,
  );
  const s = Math.cbrt(
    0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * blue,
  );
  const lightness = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const b = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { lightness, a, b };
}

/**
 * Finds the hue that covers most of a photograph, giving vivid mid-tones more
 * weight than near-black, near-white or gray areas. Expects RGBA bytes.
 */
export function dominantTone(pixels: ArrayLike<number>): Tone | null {
  const groups = Array.from({ length: bins }, () => ({
    a: 0,
    b: 0,
    weight: 0,
  }));
  let count = 0;
  for (let index = 0; index + 3 < pixels.length; index += 4) {
    if (pixels[index + 3] < 128) continue;
    count++;
    const { lightness, a, b } = toOklab(pixels, index);
    const chroma = Math.hypot(a, b);
    const weight = chroma * Math.max(0, 1 - Math.abs(lightness - 0.6) / 0.6);
    const turn = Math.atan2(b, a) / (2 * Math.PI) + 1;
    const group = groups[Math.floor((turn % 1) * bins) % bins];
    group.a += a * weight;
    group.b += b * weight;
    group.weight += weight;
  }
  if (!count) return null;
  // Neighbouring hues count together so a color on a boundary is not split.
  let best = { a: 0, b: 0, weight: 0 };
  for (let index = 0; index < bins; index++) {
    const near = [-1, 0, 1].map(
      (offset) => groups[(index + offset + bins) % bins],
    );
    const weight = near.reduce((sum, group) => sum + group.weight, 0);
    if (weight > best.weight)
      best = {
        a: near.reduce((sum, group) => sum + group.a, 0),
        b: near.reduce((sum, group) => sum + group.b, 0),
        weight,
      };
  }
  // Practically gray photographs keep the neutral page color.
  if (best.weight / count < 0.002) return { hue: 0, chroma: 0 };
  const a = best.a / best.weight;
  const b = best.b / best.weight;
  return {
    hue: Math.round(((Math.atan2(b, a) * 180) / Math.PI + 360) % 360),
    chroma: Math.round(Math.hypot(a, b) * 1000) / 1000,
  };
}

const encoded = (value: number) =>
  255 *
  (value <= 0.0031308
    ? Math.max(0, value) * 12.92
    : 1.055 * Math.min(1, value) ** (1 / 2.4) - 0.055);

/**
 * Turns a photograph into light washes for a white page: every pixel keeps its
 * hue, while dark and gray areas become almost white. Changes RGBA bytes in place.
 */
export function lightenPixels(pixels: Uint8ClampedArray) {
  for (let index = 0; index + 3 < pixels.length; index += 4) {
    const { a, b } = toOklab(pixels, index);
    const chroma = Math.hypot(a, b);
    // Muted colors gain presence and vivid ones level off.
    const wash = 0.095 * (1 - Math.exp(-chroma / 0.045));
    const scale = chroma ? wash / chroma : 0;
    // Stronger colors sit slightly lower, never dark enough to hide text.
    const lightness = 0.965 - wash * 0.75;
    const x = a * scale;
    const y = b * scale;
    const l = (lightness + 0.3963377774 * x + 0.2158037573 * y) ** 3;
    const m = (lightness - 0.1055613458 * x - 0.0638541728 * y) ** 3;
    const s = (lightness - 0.0894841775 * x - 1.291485548 * y) ** 3;
    pixels[index] = encoded(
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    );
    pixels[index + 1] = encoded(
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    );
    pixels[index + 2] = encoded(
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    );
  }
}
