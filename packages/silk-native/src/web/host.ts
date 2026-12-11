/**
 * The page as react-native-web hands it to silk-native's shared components:
 * its events, a View's DOM node and `document`. Each shape names only the
 * members those components use, so their signatures carry no DOM types (only
 * the web floating layer, `overlay/layer.dom.tsx`, loads the DOM lib).
 */
import { Platform } from 'react-native';

/** Running in a browser, through react-native-web. */
export const WEB: boolean = Platform.OS === 'web';

/**
 * A key pressed on a focused element: react-native-web's `onKeyDown`, which
 * React Native's View types lack before 0.84.
 */
export interface WebKeyDownEvent {
  readonly nativeEvent: {
    readonly key: string;
    readonly shiftKey?: boolean;
    /** A held key's repeat. */
    readonly repeat?: boolean;
  };
  /** The element the key went to: the focused one. */
  readonly target?: unknown;
  /** The element whose handler hears it. */
  readonly currentTarget?: unknown;
  preventDefault(): void;
  /** Whether a handler that heard it first called `preventDefault()`. */
  isDefaultPrevented?(): boolean;
}

/**
 * `handler` as react-native-web's `onKeyDown` prop, typed here once so the
 * components that take keys don't each cast it.
 */
export function webKeyHandler(handler: (event: WebKeyDownEvent) => void): {
  readonly onKeyDown: (event: WebKeyDownEvent) => void;
} {
  return { onKeyDown: handler };
}

/** A DOM node as react-native-web hands it over: a View's ref is one. */
export interface WebNode {
  contains(other: WebNode): boolean;
  /** A bit mask; `FOLLOWING` set when `other` comes after it in the page. */
  compareDocumentPosition?(other: WebNode): number;
  matches?(selector: string): boolean;
  closest?(selector: string): WebNode | null;
  readonly ownerDocument?: WebDocument;
}

/** Whether text inside `node` is selected (a mouse dragged across it), on the web. */
export const selectsTextIn = (node: unknown): boolean => {
  const selection = webDocument()?.getSelection?.();
  if (!selection || selection.isCollapsed) return false;
  const inside = webNode(node);
  return (
    inside.contains(webNode(selection.anchorNode)) || inside.contains(webNode(selection.focusNode))
  );
};

/** `Node.DOCUMENT_POSITION_FOLLOWING`. */
export const FOLLOWING = 4;

/** A View's ref as its DOM node, on the web. */
export const webNode = (view: unknown): WebNode => view as WebNode;

/** react-native-web's blur and focus `nativeEvent`: where focus went, or came from. */
export interface WebFocusEvent {
  readonly relatedTarget: WebNode | null;
}

/** A key event as the page's listeners get it. */
export interface WebKeyEvent {
  readonly key: string;
  /** A held key's repeat. */
  readonly repeat: boolean;
  /** Something that handled it said so (`preventDefault()`); read after it was dispatched. */
  readonly defaultPrevented: boolean;
}

/** A pointerdown, as react-native-web's `onPointerDown` gets it. */
export interface WebPointerDownEvent {
  readonly nativeEvent: { readonly pointerType: string; readonly button: number };
}

/** A click, as the page's listeners and react-native-web's `onClick` get it. */
export interface WebClickEvent {
  stopPropagation(): void;
  preventDefault(): void;
  /** Where it landed. */
  readonly target: unknown;
  /** The element whose handler hears it. */
  readonly currentTarget: unknown;
  /** Held with it, a link opens elsewhere (a new tab or window) or downloads. */
  readonly metaKey?: boolean;
  readonly ctrlKey?: boolean;
  readonly shiftKey?: boolean;
  readonly altKey?: boolean;
}

/** Ends an event where it is, so nothing around it hears it. */
export const stopPropagation = (event: { stopPropagation(): void }): void =>
  event.stopPropagation();

/**
 * On the web, react-native-web presses a pressable on the click, which
 * bubbles past whatever took the press. A view that takes taps itself (a
 * tooltip's trigger) ends its click with this, as a pressable does: nothing
 * around it hears it, and a link around it doesn't follow its `href` either (a
 * link inside it still does, as does one opened elsewhere with a modifier key,
 * as a router's link leaves it). A pressable inside still takes its own, as it
 * stops its click first.
 * Web only: on native only the view that takes the responder presses.
 * A page listener that must hear these clicks, or the keys
 * `PRESSES_STAY_INSIDE` stops, listens in the capture phase, as
 * `swallowDragClick` does.
 */
export const endClick = (event: WebClickEvent): void => {
  event.stopPropagation();
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = webNode(event.target).closest?.('a[href]');
  if (link && !webNode(event.currentTarget).contains(link)) event.preventDefault();
};

/** A key pressed inside a portal, as its root hears it. */
type PressKeyEvent = Pick<WebKeyDownEvent, 'nativeEvent'> & { stopPropagation(): void };

/** The keys react-native-web presses on. */
const PRESS_KEYS: ReadonlySet<string> = new Set(['Enter', ' ', 'Spacebar']);

/**
 * Spread on the root of a portal (a floating layer), or on a view around it
 * (a dialog's `Modal`, whose own boxes take focus): React bubbles its events
 * out into the tree of whatever rendered it, so a click or an Enter or Space
 * inside it (react-native-web presses on either) would press a pressable
 * around its owner, such as the list row that opened it.
 */
export const PRESSES_STAY_INSIDE:
  | { readonly onClick: typeof stopPropagation; readonly onKeyDown: (event: PressKeyEvent) => void }
  | undefined = WEB
  ? {
      onClick: stopPropagation,
      onKeyDown: (event) => {
        if (PRESS_KEYS.has(event.nativeEvent.key)) event.stopPropagation();
      },
    }
  : undefined;

/** The page's `document`: what listening on it, and finding focus, take. */
export interface WebDocument {
  readonly activeElement?: unknown;
  getSelection?(): {
    readonly isCollapsed: boolean;
    readonly anchorNode: unknown;
    readonly focusNode: unknown;
  } | null;
  addEventListener(
    type: 'keydown',
    listener: (event: WebKeyEvent) => void,
    options: boolean | { readonly capture: boolean; readonly once?: boolean },
  ): void;
  addEventListener(
    type: 'click',
    listener: (event: WebClickEvent) => void,
    options: { readonly capture: boolean; readonly once?: boolean },
  ): void;
  addEventListener(
    type: string,
    listener: (event: { readonly type: string }) => void,
    options: boolean | { readonly capture: boolean; readonly once?: boolean },
  ): void;
  removeEventListener(
    type: 'keydown',
    listener: (event: WebKeyEvent) => void,
    options: boolean | { readonly capture: boolean },
  ): void;
  removeEventListener(
    type: 'click',
    listener: (event: WebClickEvent) => void,
    options: { readonly capture: boolean },
  ): void;
  removeEventListener(
    type: string,
    listener: (event: { readonly type: string }) => void,
    options: boolean | { readonly capture: boolean },
  ): void;
}

/** The page's `document` on the web, or nothing on native. */
export const webDocument = (): WebDocument | undefined =>
  (globalThis as { document?: WebDocument }).document;

/**
 * Keeps the click a mouse drag ends with from reaching what the button went
 * down on: the browser clicks it when the button comes up, so a drag that
 * began on a pressable would also press it. Call when the drag ends, before
 * the browser's next task; a drag by touch ends without a click, so the
 * listener goes at that task.
 */
export function swallowDragClick(): void {
  const page = webDocument();
  if (!page) return;
  const swallow = (event: WebClickEvent) => {
    event.stopPropagation();
    event.preventDefault();
  };
  page.addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(() => page.removeEventListener('click', swallow, { capture: true }), 0);
}

/**
 * The browser decides whether focus should show (`:focus-visible`), so a click
 * doesn't ring a button but Tab does.
 */
export function matchesFocusVisible(target: WebNode): boolean {
  try {
    return target.matches?.(':focus-visible') ?? true;
  } catch {
    // A browser too old for :focus-visible: show every focus.
    return true;
  }
}
