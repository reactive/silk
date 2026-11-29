---
"@reactive/silk-native": minor
---

Add `createPager<V>()`, which returns `Pager` typed for a union of page values, so `onValueChange` needs no cast and a page's `value` must be one of them:

```tsx
const MailPager = createPager<'inbox' | 'archive'>();

<MailPager.Root value={page} onValueChange={setPage}>
  <MailPager.Page value="inbox">…</MailPager.Page>
  <MailPager.Page value="archive">…</MailPager.Page>
</MailPager.Root>
```

`PagerRootProps`, `PagerPageProps` and `PagerNamespace` take the value type too, `string` by default.
