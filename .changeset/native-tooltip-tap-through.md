---
"@reactive/silk-native": minor
---

On native, a tap outside an open `Tooltip` closes it and also presses what it landed on, as Material's tooltips do; before, the tooltip's transparent `Modal` took that tap, so a list row needed a second one. The tooltip now draws in a host the outermost `SilkProvider` renders over the app (inside a `Dialog`, in the dialog's window), taking no room; keep `SilkProvider` at the app's root. Android's back closes the tooltip first. `Popover` still takes the tap outside it.
