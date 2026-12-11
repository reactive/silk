import {
  type ComponentRef,
  type JSX,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { type LayoutChangeEvent, Modal, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useInText } from '../components/inText.js';
import { Pressable } from '../components/Pressable.js';
import { SilkDefaultsContext } from '../theme/defaults.js';
import { ThemeContext } from '../theme/ThemeProvider.js';
import { stopPropagation } from '../web/host.js';
import { createLayerHost, LayerWindow, useLayerHost } from './floatingHost.js';
import { GestureRoot } from './GestureRoot.js';
import { type FloatingLayerProps, withAnchor } from './layer.js';
import { type Box, type PlaceOptions, placedStyle, placeFloating, type Size } from './place.js';

export { LayerWindow, FloatingRoot } from './floatingHost.js';

/**
 * The native floating layer, placed beside its anchor. Modal (`Popover`), a
 * transparent `Modal`: it draws over everything, and a press outside the
 * surface closes it and ends there, so the views under it never see it.
 * Non-modal (`Tooltip`), drawn in the window's `LayerWindow`: a touch
 * outside it and its anchor closes it and goes on to what it landed on.
 * Either closes on Android's back, and as the device turns, which moves the anchor.
 */
export function FloatingLayer({ modal, ...props }: FloatingLayerProps): JSX.Element | null {
  return modal ? <ModalLayer {...props} /> : <HostedLayer {...props} />;
}

type LayerProps = Omit<FloatingLayerProps, 'modal'>;

function ModalLayer({ anchor, anchorBox, onDismiss, children, ...options }: LayerProps) {
  const inText = useInText();
  // The room it is placed in: the Modal's own, which starts where
  // measureInWindow's coordinates do (under the status bar unless the app is
  // edge-to-edge, which then lays the Modal out from the screen's top too).
  const [room, setRoom] = useState<Size>();
  const { style, onSurfaceLayout } = usePlace(
    anchor,
    anchorBox,
    room && { x: 0, y: 0, ...room },
    options,
  );
  useDismissOnTurn(onDismiss);
  // Layers opened inside it (a tooltip in a menu) draw in its window, and back closes them first.
  const [host] = useState(createLayerHost);
  const layer = (
    <Modal
      transparent
      visible
      onRequestClose={() => {
        if (!host.dismissTop()) onDismiss();
      }}
    >
      <GestureRoot>
        <LayerWindow host={host}>
          <Pressable
            accessibilityLabel="Close"
            accessibilityRole="button"
            focusRing={false}
            onPress={onDismiss}
            onPointerDown={stopPropagation}
            onPointerUp={stopPropagation}
            onLayout={({ nativeEvent: { layout } }) =>
              setRoom((was) =>
                was?.width === layout.width && was.height === layout.height
                  ? was
                  : { width: layout.width, height: layout.height },
              )
            }
            style={StyleSheet.absoluteFill}
          />
          <View onLayout={onSurfaceLayout} style={style}>
            {children}
          </View>
        </LayerWindow>
      </GestureRoot>
    </Modal>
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

/**
 * Drawn in the window's host, which has no context of its own: Silk's theme
 * and defaults come along from where it opened, so a nested theme's tooltip
 * keeps that theme. An app's own contexts reach it only from above its root
 * `SilkProvider` (or the `Dialog` it opened in).
 */
function HostedLayer({ anchor, anchorBox, onDismiss, children, ...options }: LayerProps) {
  const host = useLayerHost();
  const id = useId();
  const theme = useContext(ThemeContext);
  const defaults = useContext(SilkDefaultsContext);
  const frame = useSyncExternalStore(host.subscribe, host.frame);
  const { style, onSurfaceLayout } = usePlace(anchor, anchorBox, frame, options);
  useDismissOnTurn(onDismiss);
  const surface = useRef<ComponentRef<typeof View>>(null);
  const element = (
    <ThemeContext.Provider value={theme}>
      <SilkDefaultsContext.Provider value={defaults}>
        <View ref={surface} onLayout={onSurfaceLayout} style={style}>
          {children}
        </View>
      </SilkDefaultsContext.Provider>
    </ThemeContext.Provider>
  );
  // Shown anew with each render, so it draws what this render does.
  useLayoutEffect(() => host.show(id, { element, anchor, surface, onDismiss }));
  useLayoutEffect(() => () => host.hide(id), [host, id]);
  return null;
}

/**
 * Its place beside the anchor in `room` (a box in window coordinates), as
 * its surface's style. Its size before it was placed picks the side; its
 * size now (content loading in, or shrunk to the room) places it on that side.
 */
function usePlace(
  anchor: FloatingLayerProps['anchor'],
  given: Box | undefined,
  room: Box | undefined,
  options: PlaceOptions,
) {
  // The anchor's box as measured, when it isn't given.
  const [measured, setMeasured] = useState<Box>();
  const inWindow = given ?? measured;
  // Measured only while no box is given; a new given box needs no measuring.
  const measures = !given;
  useLayoutEffect(() => {
    if (!measures) return;
    return withAnchor(anchor, (view) =>
      view.measureInWindow((x, y, width, height) => setMeasured({ x, y, width, height })),
    );
  }, [anchor, measures]);
  const [natural, setNatural] = useState<Size>();
  const [size, setSize] = useState<Size>();
  const anchorBox = inWindow &&
    room && { ...inWindow, x: inWindow.x - room.x, y: inWindow.y - room.y };
  const side =
    room && anchorBox && natural && placeFloating(anchorBox, natural, room, options).side;
  const place = side && size && placeFloating(anchorBox, size, room, { ...options, side });
  return {
    style: [styles.layer, place ? placedStyle(place) : styles.unplaced],
    onSurfaceLayout: ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
      const now = { width: layout.width, height: layout.height };
      setNatural((was) => was ?? now);
      setSize((was) => (was?.width === now.width && was.height === now.height ? was : now));
    },
  };
}

/** Closes it when the window it opened in changes size (the device turned), which moves the anchor. */
function useDismissOnTurn(onDismiss: () => void) {
  const screen = useWindowDimensions();
  const opened = useRef(screen);
  useEffect(() => {
    if (screen.width !== opened.current.width || screen.height !== opened.current.height) {
      onDismiss();
    }
  }, [screen.width, screen.height, onDismiss]);
}

const styles = StyleSheet.create({
  layer: { position: 'absolute' },
  unplaced: { left: 0, top: 0, opacity: 0 },
  inline: { width: 0, height: 0 },
});
