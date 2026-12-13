---
"@reactive/silk-core": patch
---

The theme generators no longer depend on culori: `theme/gamutOklch.ts` maps OKLCH into sRGB itself, with culori's constants and steps, so every generated color keeps its hex (a test compares the two over a grid of colors and on `#rrggbb` and `#rgb` input). An app that bundles the generators ships about 128 KB less minified JavaScript, since culori loads every color space it knows, even from `culori/fn` in a bundler that doesn't tree-shake, such as Metro.
