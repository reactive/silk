import { type ComponentRef, type JSX, type ReactNode, useMemo, useRef, useState } from 'react';
import { Modal, type ModalProps, StyleSheet, View } from 'react-native';
import { createWindowHost, LayerWindow, type WindowBars, type WindowHost } from './floatingHost.js';
import { GestureRoot } from './GestureRoot.js';
import { type Box, sameBox } from './place.js';

/**
 * A `Modal` silk-native opens (a `Dialog`, a `Popover`), as a window of its
 * own: the gestures inside get a root of their own, the tooltips inside draw
 * in it, and back (`onRequestClose`) closes them before the Modal.
 */
export function WindowModal({ onRequestClose, children, ...props }: ModalProps): JSX.Element {
  const [host] = useState(createWindowHost);
  const { statusBarTranslucent, navigationBarTranslucent } = props;
  const bars = useMemo(
    () => ({ statusBarTranslucent, navigationBarTranslucent }),
    [statusBarTranslucent, navigationBarTranslucent],
  );
  return (
    <Modal
      {...props}
      onRequestClose={(event) => {
        if (!host.dismissTop()) onRequestClose?.(event);
      }}
    >
      <GestureRoot>
        <MeasuredWindow host={host} bars={bars}>
          {children}
        </MeasuredWindow>
      </GestureRoot>
    </Modal>
  );
}

/**
 * The Modal's window, which can be smaller than the app's (under a status bar
 * that isn't translucent); what is inside it measures from its corner. Inside
 * the Modal, so each time it opens it is measured anew.
 */
function MeasuredWindow({
  host,
  bars,
  children,
}: {
  readonly host: WindowHost;
  readonly bars: WindowBars;
  readonly children: ReactNode;
}): JSX.Element {
  const view = useRef<ComponentRef<typeof View>>(null);
  const [room, setRoom] = useState<Box>();
  return (
    <View
      ref={view}
      collapsable={false}
      style={styles.fill}
      onLayout={() =>
        view.current?.measureInWindow((x, y, width, height) => {
          const now = { x, y, width, height };
          setRoom((was) => (was && sameBox(was, now) ? was : now));
        })
      }
    >
      <LayerWindow host={host} room={room} bars={bars}>
        {children}
      </LayerWindow>
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
