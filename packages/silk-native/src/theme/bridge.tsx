import { type JSX, type ReactNode, useContext } from 'react';
import { SilkDefaultsContext } from './SilkProvider.js';
import { ThemeContext } from './ThemeProvider.js';

/**
 * Silk's own contexts where it is called, for what renders elsewhere (a
 * floating layer drawn in its window's host) to have them too. A context
 * silk adds goes here.
 */
export function useSilkContextBridge(): (children: ReactNode) => JSX.Element {
  const theme = useContext(ThemeContext);
  const defaults = useContext(SilkDefaultsContext);
  return (children) => (
    <ThemeContext.Provider value={theme}>
      <SilkDefaultsContext.Provider value={defaults}>{children}</SilkDefaultsContext.Provider>
    </ThemeContext.Provider>
  );
}
