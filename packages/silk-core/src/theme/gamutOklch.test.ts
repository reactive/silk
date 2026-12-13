import { expect, test } from '@rstest/core';
import { clampChroma, formatHex, oklch } from 'culori';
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
  for (let l = 0; l <= 1; l += 0.025) {
    for (let c = 0; c <= 0.4; c += 0.025) {
      for (let h = 0; h < 360; h += 15) {
        expect(oklchToHexInGamut([l, c, h])).toBe(culoriHex(l, c, h));
      }
    }
  }
  for (const l of [0, 1e-9, 0.9999999, 1]) {
    expect(oklchToHexInGamut([l, 0.2, 30])).toBe(culoriHex(l, 0.2, 30));
  }
});

test('reads hex as culori does', () => {
  for (let v = 0; v <= 0xffffff; v += 0x010101 * 7 + 0x1234) {
    const hex = `#${v.toString(16).padStart(6, '0')}`;
    const { l, c = 0, h = 0 } = oklch(hex)!;
    expect(hexToOklch(hex)).toEqual([l, c, h]);
  }
});
