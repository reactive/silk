import { expect, test } from '@rstest/core';
import { clampChroma, formatHex, oklch } from 'culori';
import { oklabToLinear } from '../color/oklab.js';
import { oklch as silkOklch } from '../color/oklch.js';
import { encodeUnit } from '../color/srgb.js';
import * as palette from '../tokens/palette.js';
import * as coordinates from '../tokens/paletteOklch.js';
import { hexToOklch, oklchToHexInGamut } from './gamutOklch.js';

test('both converters resolve every built-in color to the same hex', () => {
  for (const [name, scale] of Object.entries(coordinates)) {
    const resolved = palette[name.replace(/Oklch$/, '') as keyof typeof palette];
    expect(scale.map(oklchToHexInGamut)).toEqual(
      Object.values(resolved),
    );
  }
});

test('both converters give the same hex for colors inside sRGB', () => {
  const inSrgb = (l: number, c: number, h: number) => {
    const hue = (h * Math.PI) / 180;
    return oklabToLinear([l, c * Math.cos(hue), c * Math.sin(hue)])
      .map(encodeUnit)
      .every((channel) => channel >= 0 && channel <= 1);
  };
  // Colors that oklch()'s former rounded constants put one step off the generators.
  for (const [l, c, h] of [
    [0.4425, 0.1375, 18],
    [0.755, 0.12, 88.5],
    [0.7700, 0.1275, 357],
  ] as const) {
    expect(silkOklch(l, c, h)).toBe(oklchToHexInGamut([l, c, h]));
  }
  for (let l = 0; l <= 1; l += 0.02) {
    for (let c = 0; c <= 0.32; c += 0.02) {
      for (let h = 0; h < 360; h += 5) {
        if (inSrgb(l, c, h)) {
          expect([l, c, h, silkOklch(l, c, h)]).toEqual([l, c, h, oklchToHexInGamut([l, c, h])]);
        }
      }
    }
  }
});

test('oklchToHexInGamut lowers chroma, keeping lightness and hue', () => {
  const [l, c, h] = hexToOklch(oklchToHexInGamut([0.7, 0.3, 150]));
  expect(l).toBeCloseTo(0.7, 2);
  expect(h).toBeCloseTo(150, 0);
  expect(c).toBeLessThan(0.3);
});

test('hexToOklch gives an achromatic color hue 0', () => {
  expect(hexToOklch('#808080')[2]).toBe(0);
});

test('gives the hex culori gives, inside sRGB, outside it and at its edges', () => {
  const culoriHex = (l: number, c: number, h: number) =>
    formatHex(clampChroma({ mode: 'oklch', l, c, h }, 'oklch'));
  for (let li = 0; li <= 40; li += 1) {
    for (let ci = 0; ci <= 16; ci += 1) {
      for (let h = 0; h < 360; h += 15) {
        const [l, c] = [li / 40, ci / 40];
        expect(oklchToHexInGamut([l, c, h])).toBe(culoriHex(l, c, h));
      }
    }
  }
  for (const l of [0, 1e-9, 0.9999999, 1]) {
    expect(oklchToHexInGamut([l, 0.2, 30])).toBe(culoriHex(l, 0.2, 30));
  }
});

test('reads #rrggbb and #rgb as culori does, and throws on anything else', () => {
  // A sample across the cube: enough to catch a mistyped constant.
  const hexes = ['#fff', '#0a5', '#808080'];
  for (let v = 0; v <= 0xffffff; v += 0x010101 * 7 + 0x1234) {
    hexes.push(`#${v.toString(16).padStart(6, '0')}`);
  }
  for (const hex of hexes) {
    const { l, c = 0, h = 0 } = oklch(hex)!;
    expect(hexToOklch(hex)).toEqual([l, c, h]);
  }
  expect(() => hexToOklch('blue')).toThrow(/Unable to parse color/);
});
