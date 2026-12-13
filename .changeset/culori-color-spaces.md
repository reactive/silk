---
"@reactive/silk-core": patch
---

The theme generators no longer depend on culori: `theme/gamutOklch.ts` maps OKLCH into sRGB itself, with culori's constants and steps, so every generated color keeps its hex (a test compares the two over a grid of colors and on `#rrggbb` and `#rgb` input). An app that bundles the generators ships about 128 KB less minified JavaScript, since culori loads every color space it knows, even from `culori/fn` in a bundler that doesn't tree-shake, such as Metro.

Silk now has one copy of the OKLCH math: `color/oklab.ts` and `color/srgb.ts`, with culori's constants, which `oklch()`, `createTheme`'s hover blends and the generators all use, so `oklch()` gives the same hex as a generated palette for the same color. `oklch()` shifts one sRGB channel by 1 for 9 in-gamut colors of the 15.5 million on a fine OKLCH grid (and for 19 outside sRGB, where its output is unspecified); the default themes, the built-in palettes and every generated palette tested keep their hex.
