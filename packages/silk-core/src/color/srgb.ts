// The sRGB transfer function and the string forms Silk writes colors in.

/** sRGB channels, each 0–255. */
export type Rgb = readonly [red: number, green: number, blue: number];

/**
 * A 0–1 sRGB channel as linear light. Unclipped: a channel outside 0–1, from a
 * color outside sRGB, mirrors around 0.
 */
export function linearizeUnit(c: number): number {
  const abs = Math.abs(c);
  return abs <= 0.04045 ? c / 12.92 : (Math.sign(c) || 1) * ((abs + 0.055) / 1.055) ** 2.4;
}

/** A linear-light channel gamma-encoded to 0–1, unclipped (`linearizeUnit`'s inverse). */
export function encodeUnit(c: number): number {
  const abs = Math.abs(c);
  return abs > 0.0031308 ? (Math.sign(c) || 1) * (1.055 * abs ** (1 / 2.4) - 0.055) : c * 12.92;
}

/** A 0–255 sRGB channel as linear light. */
export function linearize(channel: number): number {
  return linearizeUnit(channel / 255);
}

/** A 0–1 channel clipped to 0–1 and scaled to a 0–255 integer. */
export function toByte(unit: number): number {
  return Math.round(Math.min(1, Math.max(0, unit)) * 255);
}

/** A linear-light channel, gamma-encoded, clipped and scaled to 0–255. */
export function encode(linear: number): number {
  return toByte(encodeUnit(linear));
}

const hex = (n: number): string => n.toString(16).padStart(2, '0');

/** `#rrggbb`, or `rgba(r, g, b, alpha)` when `alpha` is given. */
export function formatRgb([red, green, blue]: Rgb, alpha?: number): string {
  return alpha === undefined
    ? `#${hex(red)}${hex(green)}${hex(blue)}`
    : `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}
