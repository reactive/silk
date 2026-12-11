---
"@reactive/silk-native": patch
---

On the web, a tap on a `Tooltip.Trigger`, or a tap, Enter or Space inside an open tooltip, popover or `Dialog`, no longer also presses a pressable or follows a link around it (such as the list row that renders it), as on native. A mouse's click on a trigger still presses the row (the mouse opens the tooltip by resting on it), and a modifier-key click on a trigger in a link still opens the link elsewhere. A tap on an open tooltip closes it, as on native. Page listeners in the bubble phase no longer hear those clicks and keys; listen in the capture phase to hear them.
