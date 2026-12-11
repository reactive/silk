import {
  type ComponentRef,
  createContext,
  Fragment,
  type JSX,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  BackHandler,
  type GestureResponderEvent,
  StyleSheet,
  View,
  type ViewProps,
} from 'react-native';
import { FLOATING_Z_INDEX } from './layer.js';
import type { Box } from './place.js';

type ViewNode = ComponentRef<typeof View>;

/** A layer drawn in a host: what it shows, and what a touch outside it closes. */
export interface HostedLayer {
  readonly element: ReactNode;
  /** Its trigger: a touch there is the trigger's to answer. */
  readonly anchor: RefObject<ViewNode | null>;
  /** Its surface: a touch there is its own. */
  readonly surface: RefObject<ViewNode | null>;
  readonly onDismiss: () => void;
}

/**
 * The layers a host draws, in the order they opened, and the host's box in
 * the window, which they are placed in.
 */
export interface LayerHost {
  readonly show: (id: string, layer: HostedLayer) => void;
  readonly hide: (id: string) => void;
  readonly frame: () => Box | undefined;
  readonly subscribe: (listener: () => void) => () => void;
  /** Closes the layer opened last; false when none is open. */
  readonly dismissTop: () => boolean;
}

interface HostState {
  readonly layers: ReadonlyMap<string, HostedLayer>;
  readonly frame: Box | undefined;
}

/** A host's layers, for the `LayerWindow` that draws them and the window (a `Modal`) that holds it. */
export function createLayerHost(): LayerHost & {
  readonly layers: () => ReadonlyMap<string, HostedLayer>;
  readonly setFrame: (frame: Box) => void;
} {
  let state: HostState = { layers: new Map(), frame: undefined };
  const listeners = new Set<() => void>();
  const update = (next: Partial<HostState>) => {
    state = { ...state, ...next };
    for (const listener of listeners) listener();
  };
  return {
    show: (id, layer) => update({ layers: new Map(state.layers).set(id, layer) }),
    hide: (id) => {
      if (!state.layers.has(id)) return;
      const layers = new Map(state.layers);
      layers.delete(id);
      update({ layers });
    },
    layers: () => state.layers,
    frame: () => state.frame,
    setFrame: (frame) => {
      const was = state.frame;
      if (was && (['x', 'y', 'width', 'height'] as const).every((k) => was[k] === frame[k])) return;
      update({ frame });
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dismissTop: () => {
      const top = [...state.layers.values()].at(-1);
      top?.onDismiss();
      return !!top;
    },
  };
}

type OwnedHost = ReturnType<typeof createLayerHost>;

const HostContext = createContext<OwnedHost | null>(null);

/** The host the layers opened here draw in: the window's, or the root's. */
export function useLayerHost(): LayerHost {
  const host = useContext(HostContext);
  if (!host) throw new Error('A floating layer must be inside SilkProvider');
  return host;
}

/** Whether `node` holds `target` (or is it), for nodes with the DOM's `contains` (Fabric's and the web's). */
const holds = (node: ViewNode | null, target: unknown) =>
  !!node && !!(node as unknown as { contains?(other: unknown): boolean }).contains?.(target);

/**
 * Where the non-modal layers inside it draw, over `children`, on native: one
 * per window (the app's, under the outermost `SilkProvider`, and each
 * `Modal`'s that silk-native opens, passing its own `host` to close the
 * layers first on Android's back). It takes no room (`display: contents`) and
 * no touches. A touch that starts outside a layer and its trigger closes the
 * layer and goes on to what it landed on, as Material's tooltips do.
 */
export function LayerWindow({
  host: given,
  children,
}: {
  readonly host?: OwnedHost;
  readonly children: ReactNode;
}): JSX.Element {
  const [own] = useState(createLayerHost);
  const host = given ?? own;
  const overlay = useRef<ViewNode>(null);
  // Heard first, wherever the touch lands below, and taking nothing from it.
  const dismissOutside = ({ target }: GestureResponderEvent) => {
    for (const layer of host.layers().values()) {
      if (!holds(layer.anchor.current, target) && !holds(layer.surface.current, target)) {
        layer.onDismiss();
      }
    }
  };
  return (
    <HostContext.Provider value={host}>
      <View style={styles.contents} {...({ onTouchStartCapture: dismissOutside } as ViewProps)}>
        {children}
        <View
          ref={overlay}
          pointerEvents="box-none"
          style={styles.overlay}
          onLayout={() =>
            overlay.current?.measureInWindow((x, y, width, height) =>
              host.setFrame({ x, y, width, height }),
            )
          }
        >
          <Layers host={host} />
        </View>
      </View>
    </HostContext.Provider>
  );
}

/** The outermost `SilkProvider`'s host; one inside another's adds none. */
export function FloatingRoot({ children }: { readonly children: ReactNode }): JSX.Element {
  return useContext(HostContext) ? <>{children}</> : <LayerWindow>{children}</LayerWindow>;
}

/** The host's layers, re-rendered alone as they change, not the app around them. */
function Layers({ host }: { readonly host: OwnedHost }): JSX.Element {
  const layers = useSyncExternalStore(host.subscribe, host.layers);
  // Android's back closes the layer opened last (a Modal's back goes to its
  // own `onRequestClose` instead), before navigation, which listened earlier.
  useEffect(() => {
    if (!layers.size) return;
    const listening = BackHandler.addEventListener('hardwareBackPress', host.dismissTop);
    return () => listening.remove();
  }, [host, layers.size]);
  return (
    <>
      {[...layers].map(([id, { element }]) => (
        <Fragment key={id}>{element}</Fragment>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  contents: { display: 'contents' },
  overlay: { ...StyleSheet.absoluteFillObject, zIndex: FLOATING_Z_INDEX },
});
