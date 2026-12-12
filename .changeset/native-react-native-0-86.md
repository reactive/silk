---
"@reactive/silk-native": minor
---

breaking: `@reactive/silk-native` now needs React Native 0.86 or later. Apps on React Native 0.83 to 0.85 upgrade to 0.86 or later (Expo SDK 57 or later); the other peers are unchanged. Before 0.86, `measureInWindow` at the root of an edge-to-edge Android app measured from below the status bar, so a `Popover` at the app's root opened one status bar's height too high.
