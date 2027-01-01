---
'@reactive/silk-native': minor
---

`Popover.Content` takes `slides`: the popover slides up from below the window into its place beside the anchor and drags down to close, with a handle, as a bottom sheet does. `Popover.ScrollView`, the same part as `Dialog.ScrollView`, hands a pull-down at its content's top to the drag. On the web, a vertical drag on `ScrollView` content that has nothing to scroll now moves the panel, a bottom sheet's too; before, only its head and handle did.
