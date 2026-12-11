import { type ComponentRef, type JSX, useRef, useState } from 'react';
import { Modal, type ModalProps, StyleSheet, View } from 'react-native';
import { createWindowHost, LayerWindow } from './floatingHost.js';
import { GestureRoot } from './GestureRoot.js';
import { type Box, sameBox } from './place.js';

/**
 * A `Modal` silk-native opens (a `Dialog`, a `Popover`), as a window of its
 * own: the gestures inside get a root of their own, the tooltips inside draw
 * in it, and back (`onRequestClose`) closes them before the Modal.
 */
export function WindowModal({ onRequestClose, children, ...props }: ModalProps): JSX.Element {
  const [host] = useState(createWindowHost);
  const view = useRef<ComponentRef<typeof View>>(null);
  // The Modal's window, which can be smaller than the app's (under a status bar that isn't
  // translucent); what is inside it measures from its corner.
  const [room, setRoom] = useState<Box>();
  return (
    <Modal
      {...props}
      onRequestClose={(event) => {
        if (!host.dismissTop()) onRequestClose?.(event);
      }}
    >
      <GestureRoot>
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
          <LayerWindow host={host} room={room}>
            {children}
          </LayerWindow>
        </View>
      </GestureRoot>
    </Modal>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
