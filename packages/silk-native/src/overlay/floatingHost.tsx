import {
  Component,
  type ComponentRef,
  createContext,
  Fragment,
  type JSX,
  type ReactNode,
  type RefObject,
  Suspense,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  BackHandler,
  type GestureResponderEvent,
  type ModalProps,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewProps,
} from 'react-native';
import { FLOATING_Z_INDEX } from './layer.js';
import { type Box, type Point, samePoint } from './place.js';

type ViewNode = ComponentRef<typeof View>;
/** A view's node, or a touch's target, in React Native's new architecture: it has the DOM's `contains`. */
type Containing = { contains(other: unknown): boolean };

/** A layer drawn in a host: what it shows, and what a touch outside it closes. */
export interface HostedLayer {
  readonly element: ReactNode;
  /** Its trigger: a touch there is the trigger's to answer. */
  readonly anchor: RefObject<ViewNode | null>;
  /** Its surface: a touch there is its own. */
  readonly surface: RefObject<ViewNode | null>;
  readonly onDismiss: () => void;
}

/** The layers a window's host draws, in the order they opened. */
export interface LayerHost {
  readonly show: (id: string, layer: HostedLayer) => void;
  readonly hide: (id: string) => void;
}

/** A host, and what only its window uses. */
export interface WindowHost extends LayerHost {
  readonly layers: () => ReadonlyMap<string, HostedLayer>;
  readonly subscribe: (listener: () => void) => () => void;
  /**
   * Asks the layer opened last to close, as back does. False when none is
   * open, or when the one asked last time is still open (its owner keeps it
   * open), so back goes on to the window.
   */
  readonly dismissTop: () => boolean;
}

export function createWindowHost(): WindowHost {
  let layers: ReadonlyMap<string, HostedLayer> = new Map();
  // The layer back asked to close last: if its owner keeps it open, the next back goes on.
  let asked: string | undefined;
  const listeners = new Set<() => void>();
  const update = (next: ReadonlyMap<string, HostedLayer>) => {
    layers = next;
    for (const listener of listeners) listener();
  };
  return {
    show: (id, layer) => {
      // A layer opening over the one asked makes that one new to back again once it resurfaces.
      if (!layers.has(id)) asked = undefined;
      update(new Map(layers).set(id, layer));
    },
    hide: (id) => {
      if (!layers.has(id)) return;
      if (asked === id) asked = undefined;
      const next = new Map(layers);
      next.delete(id);
      update(next);
    },
    layers: () => layers,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dismissTop: () => {
      const [id, top] = [...layers].at(-1) ?? [];
      if (!top || id === asked) return false;
      asked = id;
      top.onDismiss();
      return true;
    },
  };
}

/**
 * The `Modal` props that set where a window starts on screen: under the
 * system bars, or below them.
 */
export type WindowBars = Pick<ModalProps, 'statusBarTranslucent' | 'navigationBarTranslucent'>;

/** A window, as the layers opened in it see it. */
export interface LayerWindowContext {
  readonly host: LayerHost;
  /**
   * Where the window starts on screen. A `Modal` opened over it (a `Popover`'s)
   * takes the same, so that what is measured in this window (its anchor) lies
   * in that Modal's window at the same place.
   */
  readonly bars: WindowBars;
  /** The window's box, where its layers are placed; unknown until measured. */
  readonly room: Box | undefined;
  /**
   * Where in the window the host's overlay lies, which its layers are placed
   * from; unknown until measured.
   */
  readonly origin: Point | undefined;
}

const WindowContext = createContext<LayerWindowContext | null>(null);

/** The window the layers opened here draw in. */
export function useLayerWindow(): LayerWindowContext {
  const context = useContext(WindowContext);
  // Every silk component renders inside a ThemeProvider, whose outermost one renders the root's.
  if (!context) throw new Error('A floating layer must be inside ThemeProvider');
  return context;
}

/**
 * Where the non-modal layers inside a window draw, over `children`. It takes
 * no room (`display: contents`) and no touches. A touch that starts outside
 * a layer and its trigger closes the layer and goes on to what it landed on,
 * as Material's tooltips do. The root's may draw outside the app's gesture
 * root, so what it hosts (a tooltip's text) takes touches by the responder only.
 */
export function LayerWindow({
  host,
  room,
  bars,
  children,
}: {
  readonly host: WindowHost;
  readonly room: Box | undefined;
  readonly bars: WindowBars;
  readonly children: ReactNode;
}): JSX.Element {
  const overlay = useRef<ViewNode>(null);
  const [origin, setOrigin] = useState<Point>();
  const { statusBarTranslucent, navigationBarTranslucent } = bars;
  const context = useMemo(
    () => ({ host, room, origin, bars: { statusBarTranslucent, navigationBarTranslucent } }),
    [host, room, origin, statusBarTranslucent, navigationBarTranslucent],
  );
  // Heard first, wherever the touch lands below, and taking nothing from it.
  const dismissOutside = ({ target }: GestureResponderEvent) => {
    const holds = (node: ViewNode | null) =>
      !!node && (node as unknown as Containing).contains(target);
    for (const layer of host.layers().values()) {
      if (!holds(layer.anchor.current) && !holds(layer.surface.current)) layer.onDismiss();
    }
  };
  return (
    <WindowContext.Provider value={context}>
      <View style={styles.contents} {...({ onTouchStartCapture: dismissOutside } as ViewProps)}>
        {children}
        <View
          ref={overlay}
          pointerEvents="box-none"
          style={styles.overlay}
          // Only its corner is read: Android lays an absolutely placed child of a
          // `display: contents` view out where the children end, with no height
          // (RN 0.83), so its layers are placed in the window, from its corner.
          onLayout={() =>
            overlay.current?.measureInWindow((x, y) => {
              const now = { x, y };
              setOrigin((was) => (was && samePoint(was, now) ? was : now));
            })
          }
        >
          <Layers host={host} />
        </View>
      </View>
    </WindowContext.Provider>
  );
}

/**
 * The app window's host, which the outermost `ThemeProvider` renders; one
 * inside another adds none. Android's back closes the layer opened last,
 * before navigation, which listened earlier.
 */
export function FloatingRoot({ children }: { readonly children: ReactNode }): JSX.Element {
  return useContext(WindowContext) ? <>{children}</> : <RootWindow>{children}</RootWindow>;
}

function RootWindow({ children }: { readonly children: ReactNode }): JSX.Element {
  const [host] = useState(createWindowHost);
  // The app's window, which window coordinates start at.
  const { width, height } = useWindowDimensions();
  const room = useMemo(() => ({ x: 0, y: 0, width, height }), [width, height]);
  const open = useSyncExternalStore(host.subscribe, () => host.layers().size > 0);
  useEffect(() => {
    if (!open) return;
    const listening = BackHandler.addEventListener('hardwareBackPress', host.dismissTop);
    return () => listening.remove();
  }, [host, open]);
  return (
    <LayerWindow host={host} room={room} bars={ROOT_BARS}>
      {children}
    </LayerWindow>
  );
}

/**
 * The app's window, as a `Modal` that sets no bars: React Native measures it
 * from below the status bar, as such a Modal's window starts. Both start at
 * the top when the app is edge to edge, which makes every Modal so; before
 * React Native 0.86, `measureInWindow` there measures from below the status
 * bar still, so a `Popover` opens a status bar too high.
 */
const ROOT_BARS: WindowBars = {};

/** The host's layers, re-rendered alone as they change, not the app around them. */
function Layers({ host }: { readonly host: WindowHost }): JSX.Element {
  const layers = useSyncExternalStore(host.subscribe, host.layers);
  return (
    <>
      {[...layers].map(([id, { element }]) => (
        <Fragment key={id}>{element}</Fragment>
      ))}
    </>
  );
}

/**
 * Around a layer's content, which renders in its window's host, not where
 * it opened: it waits alone for what it suspends on, showing nothing, and
 * hands what it throws to `onError`, for the layer to throw where it opened.
 */
export class LayerBoundary extends Component<
  { readonly onError: (error: unknown) => void; readonly children: ReactNode },
  { readonly failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  override componentDidCatch(error: unknown): void {
    this.props.onError(error);
  }
  override render(): ReactNode {
    return this.state.failed ? null : <Suspense fallback={null}>{this.props.children}</Suspense>;
  }
}

const styles = StyleSheet.create({
  contents: { display: 'contents' },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: FLOATING_Z_INDEX,
    // Android draws siblings by elevation before zIndex, so a card raised
    // beside it would draw over its layers. With no background it casts no shadow.
    elevation: 24,
  },
});
