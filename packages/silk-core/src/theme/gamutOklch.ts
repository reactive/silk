// culori's notice goes below the imports: tsc drops the comments above a
// type-only import, and the notice must ship in the built JavaScript
// (test:packed checks).
import type { Oklch } from '../color/oklch.js';
import { contrastRatio, parseHexChannels } from './colorMath.js';

type Triple = [number, number, number];

// The generators' OKLCH math. Unlike color/oklch.ts, which clips each sRGB
// channel, this maps a color outside sRGB into it by lowering chroma, keeping
// lightness and hue.
//
// It does what culori 4.0.2 does for clampChroma(color, 'oklch'), formatHex
// and parsing hex as OKLCH, with its constants and order of operations, so
// every palette keeps its hex (gamutOklch.test.ts compares the two). culori
// itself ships every color space it knows, about 128 KB, even from
// 'culori/fn' in a bundler that doesn't tree-shake, such as Metro.
//
// color/oklab.ts and color/srgb.ts convert too, with culori's constants
// rounded: moving these onto them shifts a few generated colors (13 seeds in
// 20,000, by up to 8/255), so it waits for a release that may change them.
//
// Derived from culori, MIT License, Copyright (c) 2018 Dan Burzo:
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions: The above copyright
// notice and this permission notice shall be included in all copies or
// substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS",
// WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO
// THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
// NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE
// FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
// TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR
// THE USE OR OTHER DEALINGS IN THE SOFTWARE.

/** An sRGB channel, 0–1, as linear light; negative values mirror. */
function linearize(c: number): number {
  const abs = Math.abs(c);
  return abs <= 0.04045 ? c / 12.92 : (Math.sign(c) || 1) * ((abs + 0.055) / 1.055) ** 2.4;
}

/** A linear-light channel gamma-encoded, unclipped. */
function encode(c: number): number {
  const abs = Math.abs(c);
  return abs > 0.0031308 ? (Math.sign(c) || 1) * (1.055 * abs ** (1 / 2.4) - 0.055) : c * 12.92;
}

/** OKLCH to sRGB channels, 0–1 inside sRGB and beyond it outside. */
function oklchToRgb(l: number, c: number, h: number): Triple {
  const a = c ? c * Math.cos((h / 180) * Math.PI) : 0;
  const b = c ? c * Math.sin((h / 180) * Math.PI) : 0;
  const long = (l + 0.3963377773761749 * a + 0.2158037573099136 * b) ** 3;
  const medium = (l - 0.1055613458156586 * a - 0.0638541728258133 * b) ** 3;
  const short = (l - 0.0894841775298119 * a - 1.2914855480194092 * b) ** 3;
  return [
    encode(4.0767416360759574 * long - 3.3077115392580616 * medium + 0.2309699031821044 * short),
    encode(-1.2684379732850317 * long + 2.6097573492876887 * medium - 0.3413193760026573 * short),
    encode(-0.0041960761386756 * long - 0.7034186179359362 * medium + 1.7076146940746117 * short),
  ];
}

/** sRGB channels, 0–1, to OKLCH; an achromatic color has hue 0. */
function rgbToOklch([red, green, blue]: Triple): Oklch {
  const [r, g, b] = [red, green, blue].map(linearize) as Triple;
  const long = Math.cbrt(0.412221469470763 * r + 0.5363325372617348 * g + 0.0514459932675022 * b);
  const medium = Math.cbrt(
    0.2119034958178252 * r + 0.6806995506452344 * g + 0.1073969535369406 * b,
  );
  const short = Math.cbrt(
    0.0883024591900564 * r + 0.2817188391361215 * g + 0.6299787016738222 * b,
  );
  const l = 0.210454268309314 * long + 0.7936177747023054 * medium - 0.0040720430116193 * short;
  // A gray's a and b come out a hair off 0, which would give it some hue.
  if (red === green && green === blue) return [l, 0, 0];
  const a = 1.9779985324311684 * long - 2.4285922420485799 * medium + 0.450593709617411 * short;
  const yb = 0.0259040424655478 * long + 0.7827717124575296 * medium - 0.8086757549230774 * short;
  const c = Math.sqrt(a * a + yb * yb);
  if (!c) return [l, 0, 0];
  const h = ((Math.atan2(yb, a) * 180) / Math.PI) % 360;
  return [l, c, h < 0 ? h + 360 : h];
}

const inSrgb = (rgb: Triple) => rgb.every((channel) => channel >= 0 && channel <= 1);

/** `#rrggbb` for sRGB channels, each clipped to 0–1 (NaN writes 00). */
function formatHex(rgb: Triple): string {
  const [r, g, b] = rgb.map((channel) => Math.round(Math.max(0, Math.min(1, channel)) * 255));
  return `#${((1 << 24) | (r! << 16) | (g! << 8) | b!).toString(16).slice(1)}`;
}

// The bisection stops once chroma is known this closely: culori's step, its
// OKLCH chroma range (0–0.4) over 2^13. Another step gives other hex.
const CHROMA_RESOLUTION = 0.4 / 2 ** 13;

/** `#rrggbb` for an OKLCH color, lowering chroma until it fits sRGB. */
export function oklchToHexInGamut([l, c, h]: Oklch): string {
  const rgb = oklchToRgb(l, c, h);
  if (inSrgb(rgb)) return formatHex(rgb);
  const gray = oklchToRgb(l, 0, h);
  // Not even its gray fits (lightness at the very edge): clip each channel.
  if (!inSrgb(gray)) return formatHex(gray);
  // `start` is always a chroma that fits: 0 (the gray) until a step finds more.
  let start = 0;
  let end = c;
  while (end - start > CHROMA_RESOLUTION) {
    const tried = start + (end - start) * 0.5;
    if (inSrgb(oklchToRgb(l, tried, h))) {
      start = tried;
    } else {
      end = tried;
    }
  }
  return formatHex(oklchToRgb(l, start, h));
}

/** A hex color in OKLCH; an achromatic color has hue 0. */
export function hexToOklch(hex: string): Oklch {
  const channels = parseHexChannels(hex);
  if (!channels) {
    throw new Error(`Unable to parse color: ${hex}`);
  }
  return rgbToOklch(channels.map((channel) => channel / 255) as Triple);
}

/** `hex` moved to lightness `l`, keeping its chroma and hue. */
export function withLightness(hex: string, l: number): string {
  const [, c, h] = hexToOklch(hex);
  return oklchToHexInGamut([l, c, h]);
}

/**
 * Walk lightness until contrast vs `against` clears `threshold`.
 */
export function nudgeLUntil(
  hex: string,
  against: string,
  threshold: number,
  options: {
    readonly direction: 1 | -1;
    readonly minL?: number;
    readonly maxL?: number;
    readonly delta?: number;
    readonly maxIters?: number;
  },
): string {
  let current = hexToOklch(hex);
  const delta = options.delta ?? 0.015;
  const minL = options.minL ?? 0.15;
  const maxL = options.maxL ?? 0.92;
  const maxIters = options.maxIters ?? 40;

  for (let i = 0; i < maxIters; i += 1) {
    const candidate = oklchToHexInGamut(current);
    const ratio = contrastRatio(candidate, against);
    if (ratio != null && ratio >= threshold) {
      return candidate;
    }
    const [l, c, h] = current;
    const nextL = Math.min(maxL, Math.max(minL, l + options.direction * delta));
    if (nextL === l) {
      return candidate;
    }
    current = [nextL, c, h];
  }
  return oklchToHexInGamut(current);
}
