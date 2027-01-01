import {
  type ComponentRef,
  type Context,
  createContext,
  type ReactNode,
  type RefObject,
} from 'react';
import type { View } from 'react-native';
import type { Box, PlaceOptions } from './place.js';

/**
 * What the floating layers take (`layer.modal.tsx` on native, `layer.dom.tsx`
 * on the web, chosen by the package's `#floating-layer` import): a surface
 * placed beside `anchor` while rendered. `FloatingLayer` lets the press
 * outside it go on to what it landed on; on native, `CatchingLayer` (a
 * `Popover`'s) takes it, which only closes it. On the web they are one.
 */
export interface FloatingLayerProps extends PlaceOptions {
  readonly anchor: RefObject<ComponentRef<typeof View> | null>;
  /**
   * Native: the box it is placed beside instead of `anchor`'s, in window
   * coordinates, for an anchor that has no box of its own (words inside a
   * line of text). The web's anchors always have one.
   */
  readonly anchorBox?: Box | undefined;
  /** A press outside it and its anchor, Escape or the back button, scrolling that moves the anchor, a resized window. */
  readonly onDismiss: () => void;
  /**
   * Web: it has closed but still shows, on its way out. It hands focus back
   * as this turns on rather than as it unmounts, asks to close no more, and
   * takes no press but on its surface, if that takes its own. Turned off
   * again, it opens anew (placed again, and `onOpenAutoFocus`).
   */
  readonly leaving?: boolean | undefined;
  readonly children: ReactNode;
  /**
   * Web: called as it opens, before Radix's FocusScope moves focus to its
   * first Tab stop that isn't a link (or to the layer when it has none), and
   * not when something inside took focus already; `preventDefault()` keeps
   * focus where it is.
   * Native has no focus to move.
   */
  readonly onOpenAutoFocus?: ((event: OpenAutoFocusEvent) => void) | undefined;
}

/** What `onOpenAutoFocus` receives, as the web's `Event` does. */
export interface OpenAutoFocusEvent {
  preventDefault(): void;
  readonly defaultPrevented: boolean;
}

/**
 * Web only: the `z-index` of a `Popover`'s or `Tooltip`'s layer at the end of
 * the page, over anything the page layers below it. Place a layer of your own
 * under it with `FLOATING_Z_INDEX - 1`: the value may change. It matches
 * `@reactive/silk`'s popover (its internal `floatingZIndex.popover`).
 */
export const FLOATING_Z_INDEX = 40;

/**
 * Where a floating layer opened inside a Dialog goes on the web: a node inside
 * the dialog's Modal, so the layer paints above the dialog (react-native-web
 * stacks a Modal at z-index 9999, over a layer at the end of the page) and
 * stays inside its focus trap. Undefined outside a dialog, where the layer
 * goes to the end of the page; null inside one until its host mounts, while
 * the layer waits for it. Native layers ignore it: a catching one is a Modal
 * of its own, and the other draws in its window's host (`floatingHost.tsx`).
 */
export const FloatingHostContext: Context<ComponentRef<typeof View> | null | undefined> =
  createContext<ComponentRef<typeof View> | null | undefined>(undefined);

/**
 * Runs `start` with the anchor's node once it is attached, and returns what
 * undoes it. An anchor rendered after the layer, or later still (behind a
 * Suspense boundary), attaches its ref after the layer's effects ran, and
 * a ref never re-renders, so it is looked for again each frame until then
 * (one frame callback each, while the layer waits).
 */
export function withAnchor<T>(
  anchor: RefObject<T | null>,
  start: (node: T) => (() => void) | void,
): () => void {
  let stop: (() => void) | void;
  let frame: number | undefined;
  const tryStart = () => {
    frame = anchor.current ? undefined : requestAnimationFrame(tryStart);
    if (anchor.current) stop = start(anchor.current);
  };
  tryStart();
  return () => {
    if (frame !== undefined) cancelAnimationFrame(frame);
    stop?.();
  };
}
