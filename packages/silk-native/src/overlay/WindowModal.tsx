import { type ComponentRef, type JSX, useRef, useState } from 'react';
import { Modal, type ModalProps, StyleSheet, View } from 'react-native';
import { createWindowHost, LayerWindow } from './floatingHost.js';
import { GestureRoot } from './GestureRoot.js';

/**
 * A `Modal` silk-native opens (a `Dialog`, a `Popover`), as a window of its
 * own: the gestures inside get a root of their own, the tooltips inside draw
 * in it, and back (`onRequestClose`) closes them before the Modal.
 */
export function WindowModal({ onRequestClose, children, ...props }: ModalProps): JSX.Element {
  const [host] = useState(createWindowHost);
  const room = useRef<ComponentRef<typeof View>>(null);
  return (
    <Modal
      {...props}
      onRequestClose={(event) => {
        if (!host.dismissTop()) onRequestClose?.(event);
      }}
    >
      <GestureRoot>
        {/* The Modal's window, which may not be the app's (under a status bar that isn't translucent). */}
        <View
          ref={room}
          collapsable={false}
          style={styles.fill}
          onLayout={() =>
            room.current?.measureInWindow((x, y, width, height) =>
              host.setRoom({ x, y, width, height }),
            )
          }
        >
          <LayerWindow host={host}>{children}</LayerWindow>
        </View>
      </GestureRoot>
    </Modal>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
