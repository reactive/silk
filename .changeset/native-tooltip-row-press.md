---
"@reactive/silk-native": patch
---

On the web, a press on a `Tooltip.Trigger` inside a pressable (a list row that opens on press) opened the tooltip and also pressed the row, because react-native-web presses on the click, which bubbled past the trigger. The trigger now stops the click of a press that nothing inside it took, so it opens the tooltip and nothing else, as on native. A pressable inside the trigger still takes its own press.
