---
"@reactive/silk-native": minor
---

On native, a tap outside an open `Tooltip` closes it and also presses what it landed on, as Material's tooltips do; before, the tooltip's transparent `Modal` took that tap, so a list row needed a second one. The tooltip now draws in a host the outermost `ThemeProvider` (or `SilkProvider`) renders over the app (inside a `Dialog` or `Popover`, in that window, placed once the window is measured), taking no room; keep it at the app's root. It opens above its trigger when there is no room below it in the window. Android's back closes the tooltip first, once: if its owner keeps it open, the next back goes on. A press on its trigger that turns into a scroll closes it. What its content throws is thrown where the tooltip opened, and what it suspends on shows nothing until ready. `Popover` still takes the tap outside it.

**breaking:** a native `Tooltip` inside an app's own React Native `Modal`, or an iOS modal screen, now draws under that window, and its content no longer sees an app context provided below the root provider (Silk's theme and defaults still reach it).
