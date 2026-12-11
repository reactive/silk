import { type JSX, useState } from 'react';
import { Modal, type ModalProps } from 'react-native';
import { createWindowHost, LayerWindow } from './floatingHost.js';
import { GestureRoot } from './GestureRoot.js';

/**
 * A `Modal` silk-native opens (a `Dialog`, a `Popover`), as a window of its
 * own: the gestures inside get a root of their own, the tooltips inside draw
 * in it, and back (`onRequestClose`) closes them before the Modal.
 */
export function WindowModal({ onRequestClose, children, ...props }: ModalProps): JSX.Element {
  const [host] = useState(createWindowHost);
  return (
    <Modal
      {...props}
      onRequestClose={(event) => {
        if (!host.dismissTop()) onRequestClose?.(event);
      }}
    >
      <GestureRoot>
        <LayerWindow host={host}>{children}</LayerWindow>
      </GestureRoot>
    </Modal>
  );
}
