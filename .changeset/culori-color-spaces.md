---
"@reactive/silk-core": minor
---

The theme generators no longer depend on culori: `theme/gamutOklch.ts` maps OKLCH into sRGB itself, with culori's constants and steps, so every generated color keeps its hex (a test compares the two over a grid of colors and on `#rrggbb` and `#rgb` input). An app that bundles the generators ships about 128 KB less minified JavaScript, since culori loads every color space it knows, even from `culori/fn` in a bundler that doesn't tree-shake, such as Metro.

Silk now has one copy of the OKLCH math: `color/oklab.ts`, `color/oklch.ts` and `color/srgb.ts`, with culori's constants and steps, which `oklch()`, `createTheme`'s hover blends and the generators all use, so `oklch()` gives the same hex as the generators for any color inside sRGB. `oklch()` moves one sRGB channel by 1 for 9 in-sRGB colors of the 15.5 million on a fine OKLCH grid (and for 19 outside sRGB, where its output is unspecified). The default themes, the built-in palettes, every generated palette tested and 2 million sampled hover blends keep their hex.
