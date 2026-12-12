---
"@reactive/silk-native": patch
---

Fix a native `Popover` opened inside a `Dialog` drawing one status bar's height below its trigger on Android, in apps that are not edge to edge. The `Popover`'s `Modal` now starts on screen where the window its trigger is in starts: under the status bar inside a `Dialog`, below it at the app's root.
