// culori's notice goes after the imports: tsc drops the comments above a
// type-only import, and the notice must ship in the built JavaScript
// (test:packed checks).
import { linearToOklab, oklabToLinear } from '../color/oklab.js';
import type { Oklch } from '../color/oklch.js';
import { encodeUnit, linearize, toByte } from '../color/srgb.js';
import { contrastRatio, parseHexChannels } from './colorMath.js';

type Triple = [number, number, number];

// The generators' OKLCH math. Unlike oklch(), which clips each sRGB channel,
// this maps a color outside sRGB into it by lowering chroma, keeping lightness
// and hue.
//
// It does what culori 4.0.2 does for clampChroma(color, 'oklch'), formatHex
// and parsing hex as OKLCH, with its order of operations (color/oklab.ts has
// its constants), so every palette keeps its hex (gamutOklch.test.ts compares
// the two). culori itself ships every color space it knows, about 128 KB, even
// from 'culori/fn' in a bundler that doesn't tree-shake, such as Metro.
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

/** OKLCH to sRGB channels, 0–1 inside sRGB and beyond it outside. */
function oklchToRgb(l: number, c: number, h: number): Triple {
  const a = c ? c * Math.cos((h / 180) * Math.PI) : 0;
  const b = c ? c * Math.sin((h / 180) * Math.PI) : 0;
  const [red, green, blue] = oklabToLinear([l, a, b]);
  return [encodeUnit(red), encodeUnit(green), encodeUnit(blue)];
}

/** sRGB channels, 0–255, to OKLCH; an achromatic color has hue 0. */
function rgbToOklch([red, green, blue]: Triple): Oklch {
  const [l, a, yb] = linearToOklab([linearize(red), linearize(green), linearize(blue)]);
  // A gray's a and b come out a hair off 0, which would give it some hue.
  if (red === green && green === blue) return [l, 0, 0];
  const c = Math.sqrt(a * a + yb * yb);
  if (!c) return [l, 0, 0];
  const h = ((Math.atan2(yb, a) * 180) / Math.PI) % 360;
  return [l, c, h < 0 ? h + 360 : h];
}

const inSrgb = (rgb: Triple) => rgb.every((channel) => channel >= 0 && channel <= 1);

/** `#rrggbb` for sRGB channels, each clipped to 0–1 (NaN writes 00). */
function formatHex(rgb: Triple): string {
  const [r, g, b] = rgb.map(toByte);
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
  return rgbToOklch(channels);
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
