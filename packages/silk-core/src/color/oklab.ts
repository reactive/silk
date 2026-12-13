// Conversions between sRGB and OKLab (Björn Ottosson, "A perceptual color
// space for image processing"), with culori 4.0.2's constants and order of
// operations, which the theme generators' palettes were made with.
import { encode, linearize, type Rgb } from './srgb.js';

/** A color in OKLab: lightness 0–1 and the two opponent axes. */
export type Oklab = readonly [l: number, a: number, b: number];

/** Linear-light sRGB channels, 0–1 inside sRGB and beyond it outside. */
export type LinearRgb = readonly [red: number, green: number, blue: number];

/** OKLab to linear-light sRGB, unclipped. */
export function oklabToLinear([l, a, b]: Oklab): LinearRgb {
  const long = (l + 0.3963377773761749 * a + 0.2158037573099136 * b) ** 3;
  const medium = (l - 0.1055613458156586 * a - 0.0638541728258133 * b) ** 3;
  const short = (l - 0.0894841775298119 * a - 1.2914855480194092 * b) ** 3;
  return [
    4.0767416360759574 * long - 3.3077115392580616 * medium + 0.2309699031821044 * short,
    -1.2684379732850317 * long + 2.6097573492876887 * medium - 0.3413193760026573 * short,
    -0.0041960761386756 * long - 0.7034186179359362 * medium + 1.7076146940746117 * short,
  ];
}

/** Linear-light sRGB to OKLab. */
export function linearToOklab([r, g, b]: LinearRgb): Oklab {
  const long = Math.cbrt(0.412221469470763 * r + 0.5363325372617348 * g + 0.0514459932675022 * b);
  const medium = Math.cbrt(
    0.2119034958178252 * r + 0.6806995506452344 * g + 0.1073969535369406 * b,
  );
  const short = Math.cbrt(
    0.0883024591900564 * r + 0.2817188391361215 * g + 0.6299787016738222 * b,
  );
  return [
    0.210454268309314 * long + 0.7936177747023054 * medium - 0.0040720430116193 * short,
    1.9779985324311684 * long - 2.4285922420485799 * medium + 0.450593709617411 * short,
    0.0259040424655478 * long + 0.7827717124575296 * medium - 0.8086757549230774 * short,
  ];
}

/** OKLab to sRGB channels, clipping each one outside sRGB. */
export function oklabToRgb(lab: Oklab): Rgb {
  const [r, g, b] = oklabToLinear(lab);
  return [encode(r), encode(g), encode(b)];
}

/** sRGB channels to OKLab. */
export function rgbToOklab([red, green, blue]: Rgb): Oklab {
  return linearToOklab([linearize(red), linearize(green), linearize(blue)]);
}

/** `from` blended toward `to` in OKLab, weighting `to` by `amount` (0–1). */
export function mixOklab(from: Oklab, to: Oklab, amount: number): Oklab {
  return [
    from[0] + (to[0] - from[0]) * amount,
    from[1] + (to[1] - from[1]) * amount,
    from[2] + (to[2] - from[2]) * amount,
  ];
}
