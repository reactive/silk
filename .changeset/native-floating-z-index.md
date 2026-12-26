---
'@reactive/silk-native': minor
---

Export `FLOATING_Z_INDEX`, the `z-index` of the layers `Popover` and `Tooltip` open at the end of the page on the web. An app that raises something of its own over the page can now place it just under them with `FLOATING_Z_INDEX - 1`, rather than repeat the number.
