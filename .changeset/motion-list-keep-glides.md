---
"@reactive/silk-native": patch
---

`MotionList` on the web keeps a running glide when a commit leaves the item's destination where it was, instead of stopping and rebuilding every moving item's animation on each render. A list that re-renders while its items move (a score ticking, a row hovered) now does work only for items whose place changed.
