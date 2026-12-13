// The generators' OKLCH math. Unlike color/oklch.ts, which clips each sRGB
// channel, this maps a color outside sRGB into it by lowering chroma, keeping
// lightness and hue.
//
// It does what culori 4 (MIT, (c) Dan Burzo) does for clampChroma(color,
// 'oklch'), formatHex and parsing hex as OKLCH, with its constants and order of
// operations, so every palette keeps its hex (gamutOklch.test.ts compares the
// two). culori itself ships every color space it knows, about 128 KB, even
// from 'culori/fn' in a bundler that doesn't tree-shake, such as Metro.
import type { Oklch } from '../color/oklch.js';
import { contrastRatio, parseHexChannels } from './colorMath.js';

type Triple = [number, number, number];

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
  const r = linearize(red);
  const g = linearize(green);
  const bl = linearize(blue);
  const long = Math.cbrt(0.412221469470763 * r + 0.5363325372617348 * g + 0.0514459932675022 * bl);
  const medium = Math.cbrt(
    0.2119034958178252 * r + 0.6806995506452344 * g + 0.1073969535369406 * bl,
  );
  const short = Math.cbrt(
    0.0883024591900564 * r + 0.2817188391361215 * g + 0.6299787016738222 * bl,
  );
  const l = 0.210454268309314 * long + 0.7936177747023054 * medium - 0.0040720430116193 * short;
  if (red === green && green === blue) return [l, 0, 0];
  const a = 1.9779985324311684 * long - 2.4285922420485799 * medium + 0.450593709617411 * short;
  const b = 0.0259040424655478 * long + 0.7827717124575296 * medium - 0.8086757549230774 * short;
  const c = Math.sqrt(a * a + b * b);
  if (!c) return [l, 0, 0];
  const h = ((Math.atan2(b, a) * 180) / Math.PI) % 360;
  return [l, c, h < 0 ? h + 360 : h];
}

const inSrgb = (rgb: Triple) => rgb.every((channel) => channel >= 0 && channel <= 1);

/** `#rrggbb` for sRGB channels, each clipped to 0–1. */
function formatHex(rgb: Triple): string {
  const [r, g, b] = rgb.map((channel) => Math.round(Math.max(0, Math.min(1, channel || 0)) * 255));
  return `#${((1 << 24) | (r! << 16) | (g! << 8) | b!).toString(16).slice(1)}`;
}

// Bisection stops once the chroma interval is this narrow: culori's, OKLCH's
// chroma range (0–0.4) over 2^13.
const CHROMA_RESOLUTION = 0.4 / 2 ** 13;

/** `#rrggbb` for an OKLCH color, lowering chroma until it fits sRGB. */
export function oklchToHexInGamut([l, c, h]: Oklch): string {
  const rgb = oklchToRgb(l, c, h);
  if (inSrgb(rgb)) return formatHex(rgb);
  const gray = oklchToRgb(l, 0, h);
  // Not even its gray fits (lightness at the very edge): clip each channel.
  if (!inSrgb(gray)) return formatHex(gray);
  let start = 0;
  let end = c;
  let fits = 0;
  let tried = 0;
  while (end - start > CHROMA_RESOLUTION) {
    tried = start + (end - start) * 0.5;
    if (inSrgb(oklchToRgb(l, tried, h))) {
      fits = tried;
      start = tried;
    } else {
      end = tried;
    }
  }
  return formatHex(oklchToRgb(l, inSrgb(oklchToRgb(l, tried, h)) ? tried : fits, h));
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
