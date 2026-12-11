import type { JSX } from 'react';
import { Modal, type ModalProps } from 'react-native';
import { GestureRoot } from './GestureRoot.js';

/** The web's twin of `WindowModal.tsx` (`#window-modal`): its layers portal to a `Dialog`'s host instead. */
export function WindowModal({ children, ...props }: ModalProps): JSX.Element {
  return (
    <Modal {...props}>
      <GestureRoot>{children}</GestureRoot>
    </Modal>
  );
}
