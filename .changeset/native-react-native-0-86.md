---
"@reactive/silk-native": minor
---

breaking: `@reactive/silk-native` now needs React Native 0.86 or later, with `react-native-reanimated` 4.7 and `react-native-worklets` 0.13 or later. Before 0.86, `measureInWindow` at the root of an edge-to-edge Android app measured from below the status bar, so a `Popover` at the app's root opened one status bar's height too high.
