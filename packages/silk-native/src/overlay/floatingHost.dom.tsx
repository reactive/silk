import type { JSX, ReactNode } from 'react';

/**
 * The web's twin of `floatingHost.tsx` (`#floating-window`): the web's layers
 * portal to the page (or a `Dialog`'s host, `FloatingHostContext`), so the
 * root hosts none.
 */
export function FloatingRoot({ children }: { readonly children: ReactNode }): JSX.Element {
  return <>{children}</>;
}
