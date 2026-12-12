import {
  type ComponentRef,
  type JSX,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { type LayoutChangeEvent, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useInText } from '../components/inText.js';
import { Pressable } from '../components/Pressable.js';
import { useSilkContextBridge } from '../theme/bridge.js';
import { stopPropagation } from '../web/host.js';
import { LayerBoundary, useLayerWindow } from './floatingHost.js';
import { WindowModal } from './WindowModal.js';
import { type FloatingLayerProps, withAnchor } from './layer.js';
import {
  type Box,
  type PlaceOptions,
  placedStyle,
  placeFloating,
  sameBox,
  sameSize,
  type Size,
} from './place.js';

/**
 * The native floating layer (`Tooltip`), placed beside its anchor inside the
 * window and drawn in its window's host (`floatingHost.tsx`), where it opened in the order of
 * the window's layers: a touch outside it and its anchor closes it and goes
 * on to what it landed on. It closes on Android's back, and as the device
 * turns, which moves the anchor.
 *
 * The host has no context of its own: silk's come along from where it opened
 * (`useSilkContextBridge`), so a nested theme's tooltip keeps that theme. An
 * app's own contexts reach it only from above the window's host (the
 * outermost `ThemeProvider`, or the `Dialog` it opened in). What its content
 * suspends on or throws stays its own: it shows nothing until then, and
 * throws where it opened.
 */
export function FloatingLayer({
  anchor,
  anchorBox,
  onDismiss,
  children,
  ...options
}: FloatingLayerProps): null {
  const { host } = useLayerWindow();
  const id = useId();
  const bridge = useSilkContextBridge();
  const [failure, setFailure] = useState<{ readonly error: unknown }>();
  const { style, onSurfaceLayout } = usePlace(anchor, anchorBox, options);
  useDismissOnTurn(onDismiss);
  const surface = useRef<ComponentRef<typeof View>>(null);
  const element = bridge(
    <View ref={surface} onLayout={onSurfaceLayout} style={style}>
      <LayerBoundary onError={(error) => setFailure({ error })}>{children}</LayerBoundary>
    </View>,
  );
  // Shown anew with each render, so it draws what this render does.
  useLayoutEffect(() => host.show(id, { element, anchor, surface, onDismiss }));
  useLayoutEffect(() => () => host.hide(id), [host, id]);
  if (failure) throw failure.error;
  return null;
}

/**
 * The native floating layer that catches the press outside it (`Popover`'s),
 * a transparent `Modal`: it draws over everything, and a press outside the
 * surface closes it and ends there, so the views under it never see it. It
 * closes on Android's back, and as the device turns, which moves the anchor.
 * Its Modal starts on screen where the window it opened in does (`bars`):
 * inside a Modal, `measureInWindow` measures from that Modal's corner, so the
 * anchor's box is in its own window's coordinates.
 */
export function CatchingLayer({
  anchor,
  anchorBox,
  onDismiss,
  children,
  ...options
}: FloatingLayerProps): JSX.Element {
  const inText = useInText();
  const { bars } = useLayerWindow();
  useDismissOnTurn(onDismiss);
  const layer = (
    <WindowModal {...bars} transparent visible onRequestClose={onDismiss}>
      <Pressable
        accessibilityLabel="Close"
        accessibilityRole="button"
        focusRing={false}
        onPress={onDismiss}
        onPointerDown={stopPropagation}
        onPointerUp={stopPropagation}
        style={StyleSheet.absoluteFill}
      />
      <CaughtSurface anchor={anchor} anchorBox={anchorBox} {...options}>
        {children}
      </CaughtSurface>
    </WindowModal>
  );
  // Inside a line of text, a Modal would be laid out as a box in the line
  // (as big as the screen), so it goes in a box that takes no room there.
  return inText ? (
    <View collapsable={false} style={styles.inline}>
      {layer}
    </View>
  ) : (
    layer
  );
}

/** A catching layer's surface, placed in the Modal's window as a tooltip is. */
function CaughtSurface({
  anchor,
  anchorBox,
  children,
  ...options
}: Omit<FloatingLayerProps, 'onDismiss'>): JSX.Element {
  const { style, onSurfaceLayout } = usePlace(anchor, anchorBox, options);
  return (
    <View onLayout={onSurfaceLayout} style={style}>
      {children}
    </View>
  );
}

/**
 * Its place beside the anchor in its window's room (a box in window
 * coordinates), as its surface's style, from the window's `origin` (where the
 * surface's own coordinates start, as its sibling the host's overlay's do).
 * Its size before it was placed picks the side; its size now (content loading
 * in, or shrunk to the room) places it on that side.
 */
function usePlace(
  anchor: FloatingLayerProps['anchor'],
  given: Box | undefined,
  options: PlaceOptions,
) {
  const { room, origin } = useLayerWindow();
  // The anchor's box as measured, when it isn't given.
  const [measured, setMeasured] = useState<Box>();
  const inWindow = given ?? measured;
  // Measured only while no box is given; a new given box needs no measuring.
  const measures = !given;
  useLayoutEffect(
    () => {
      if (!measures) return;
      return withAnchor(anchor, (view) =>
        view.measureInWindow((x, y, width, height) => {
          const now = { x, y, width, height };
          setMeasured((was) => (was && sameBox(was, now) ? was : now));
        }),
      );
    },
    // `room` and `origin` too: the window laid out anew may have moved the anchor.
    [anchor, measures, room, origin],
  );
  const [natural, setNatural] = useState<Size>();
  const [size, setSize] = useState<Size>();
  const anchorBox = inWindow &&
    room && { ...inWindow, x: inWindow.x - room.x, y: inWindow.y - room.y };
  const side =
    room && anchorBox && natural && placeFloating(anchorBox, natural, room, options).side;
  const place =
    origin && side && size && placeFloating(anchorBox, size, room, { ...options, side });
  return {
    style: [
      styles.layer,
      place
        ? placedStyle({
            ...place,
            left: place.left + room.x - origin.x,
            top: place.top + room.y - origin.y,
          })
        : styles.unplaced,
    ],
    onSurfaceLayout: ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
      // Empty while its content suspends: its size, and so its side, come once it shows.
      if (!layout.width || !layout.height) return;
      const now = { width: layout.width, height: layout.height };
      setNatural((was) => was ?? now);
      setSize((was) => (was && sameSize(was, now) ? was : now));
    },
  };
}

/** Closes it when the window it opened in changes size (the device turned), which moves the anchor. */
function useDismissOnTurn(onDismiss: () => void) {
  const screen = useWindowDimensions();
  const opened = useRef(screen);
  useEffect(() => {
    if (!sameSize(screen, opened.current)) onDismiss();
  }, [screen, onDismiss]);
}

const styles = StyleSheet.create({
  layer: { position: 'absolute' },
  // Unseen, and taking no touch, until placed (or ever, if its anchor never attaches).
  unplaced: { left: 0, top: 0, opacity: 0, pointerEvents: 'none' },
  inline: { width: 0, height: 0 },
});
