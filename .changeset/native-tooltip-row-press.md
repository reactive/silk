---
"@reactive/silk-native": minor
---

On the web, a tap on a `Tooltip.Trigger`, or a tap, Enter or Space inside an open tooltip, popover or `Dialog`, no longer also presses a pressable or follows a link around it (such as the list row that renders it), and a tap on an open tooltip or its trigger closes it, as on native; a mouse's click on a trigger still reaches the row or link, the mouse having hover, as does assistive tech's click. A mouse's click on an open tooltip closes it unless a drag selected its text, one tooltip shows at a time, and focus a press took into a tooltip goes back to the control in its trigger as it closes. **breaking:** page listeners in the bubble phase no longer hear those taps and keys; listen in the capture phase (`addEventListener(type, listener, true)`) to hear them.
