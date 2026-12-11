---
"@reactive/silk-native": patch
---

On the web, a tap on a `Tooltip.Trigger`, or a tap, Enter or Space inside an open tooltip, popover or `Dialog`, no longer also presses a pressable or follows a link around it (such as the list row that renders it), and a tap on an open tooltip closes it, as on native; a mouse's click on a trigger still reaches the row or link, the mouse having hover. Page listeners in the bubble phase no longer hear those taps and keys; listen in the capture phase to hear them.
