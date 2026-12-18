---
'@reactive/silk': patch
---

Type declarations now import their sibling files with `.js` extensions, so projects that resolve modules with `NodeNext` or `Node16` get Silk's real prop types. Before, those relative imports failed to resolve without an error under `skipLibCheck`, and most of Silk's types reached the consumer as `any`. Code that typechecked only because of that `any` may now report errors that were always there.
