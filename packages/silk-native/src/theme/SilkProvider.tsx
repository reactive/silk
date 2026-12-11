import { useContext, type JSX, type ReactNode } from 'react';
import { FloatingRoot } from '#floating-layer';
import { EMPTY_DEFAULTS, type SilkDefaults, SilkDefaultsContext } from './defaults.js';
import { ThemeProvider, type ThemeProviderProps } from './ThemeProvider.js';

export type { SilkDefaults } from './defaults.js';

export interface SilkProviderProps extends ThemeProviderProps {
  readonly defaults?: SilkDefaults;
  readonly children: ReactNode;
}

const EMPTY_COMPONENT_DEFAULTS = {};

export function useSilkDefaults(): SilkDefaults {
  return useContext(SilkDefaultsContext);
}

export function useComponentDefaults<K extends keyof SilkDefaults>(
  component: K,
): NonNullable<SilkDefaults[K]> {
  const defaults = useSilkDefaults();
  return (defaults[component] ?? EMPTY_COMPONENT_DEFAULTS) as NonNullable<SilkDefaults[K]>;
}

/**
 * Combines ThemeProvider with typed component defaults (Level-2 customization).
 * On native, the outermost one also hosts the tooltips opened inside it,
 * taking no room: keep it at the app's root, around every screen.
 */
export function SilkProvider({
  defaults,
  children,
  ...themeProps
}: SilkProviderProps): JSX.Element {
  return (
    <ThemeProvider {...themeProps}>
      <SilkDefaultsContext.Provider value={defaults ?? EMPTY_DEFAULTS}>
        <FloatingRoot>{children}</FloatingRoot>
      </SilkDefaultsContext.Provider>
    </ThemeProvider>
  );
}
