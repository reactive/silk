---
"@reactive/silk-native": minor
---

Add `createPager<V>()`, which returns `Pager` typed for a union of page values, so `onValueChange` needs no cast and a page's `value` must be one of them:

```tsx
const LessonPager = createPager<'lesson' | 'notes'>();

<LessonPager.Root value={page} onValueChange={setPage}>
  <LessonPager.Page value="lesson">…</LessonPager.Page>
  <LessonPager.Page value="notes">…</LessonPager.Page>
</LessonPager.Root>
```

`PagerRootProps`, `PagerPageProps` and `PagerNamespace` take the value type too, `string` by default.
