import { popoverRecipe, type PopoverVariantProps } from '@reactive/silk-core';
import {
  type ComponentRef,
  type ComponentType,
  createContext,
  type JSX,
  type ReactNode,
  type Ref,
  type RefObject,
  useCallback,
  useContext,
  useMemo,
} from 'react';
import {
  type StyleProp,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewProps,
  type ViewStyle,
} from 'react-native';
// The platform's layer: `layer.modal` on native, `layer.dom` on the web (package.json `imports`).
import { CatchingLayer } from '#floating-layer';
import type { FloatingLayerProps, OpenAutoFocusEvent } from '../overlay/layer.js';
import type { FloatingAlign, FloatingSide } from '../overlay/place.js';
import {
  SlideScrollView,
  type SlideScrollViewProps,
  SlidingPanel,
} from '../overlay/SlidingPanel.js';
import { SlideScrollContext, useSlide } from '../overlay/useSlide.js';
import { mapPopoverStyle } from '../styles/mappers/overlay.js';
import { useComponentDefaults } from '../theme/SilkProvider.js';
import { useTheme } from '../theme/ThemeProvider.js';
import { WEB } from '../web/host.js';

interface PopoverContextValue {
  readonly open: boolean;
  readonly anchor: RefObject<ComponentRef<typeof View> | null>;
  /** Asks the popover to close, as a press outside it does. */
  readonly close: () => void;
}

const PopoverContext = createContext<PopoverContextValue | null>(null);

/** The popover around the caller, if any: a `Listbox` inside one closes it on a pick. */
export function usePopoverContext(): PopoverContextValue | null {
  return useContext(PopoverContext);
}

export interface PopoverRootProps {
  /** Whether it shows. Controlled: the popover asks to close through `onOpenChange(false)`. */
  readonly open: boolean;
  /**
   * Called with `false` for a press outside it and its anchor, Escape (web),
   * the back button (Android), scrolling that moves the anchor, a resized
   * window, or a pick in a `Listbox` inside it.
   */
  readonly onOpenChange: (open: boolean) => void;
  /**
   * What it opens from, usually the control that toggles `open`. On the web,
   * a press on it is left to the anchor's own toggle; on native the layer
   * covers it, so a press there closes the popover as any press outside does.
   * Render `Popover.Content` in the same window as the anchor (inside the
   * same `Dialog`, or outside every one): on native the popover opens over
   * the window its content renders in, and is placed as if the anchor were there.
   * An app's own `Modal` is not such a window, so a popover inside one may sit
   * a status bar off; open it from a `Dialog` instead.
   */
  readonly anchor: RefObject<ComponentRef<typeof View> | null>;
  readonly children?: ReactNode;
}

function PopoverRoot({ open, onOpenChange, anchor, children }: PopoverRootProps): JSX.Element {
  const close = useCallback(() => onOpenChange(false), [onOpenChange]);
  const value = useMemo(() => ({ open, anchor, close }), [open, anchor, close]);
  return <PopoverContext.Provider value={value}>{children}</PopoverContext.Provider>;
}

export interface PopoverContentProps
  extends PopoverVariantProps, Omit<ViewProps, 'children' | 'style'> {
  readonly ref?: Ref<ComponentRef<typeof View>>;
  readonly children?: ReactNode;
  /** The surface's style, after Silk's. */
  readonly style?: StyleProp<ViewStyle>;
  /**
   * The anchor's side it prefers; it takes the other when it doesn't fit and
   * the other has more room, and shrinks to the room on the side it takes.
   * @default 'bottom'
   */
  readonly side?: FloatingSide;
  /** Which of the anchor's edges it lines up with, or its middle. @default 'center' */
  readonly align?: FloatingAlign;
  /** Space between it and the anchor. @default 4 */
  readonly sideOffset?: number;
  /** The least space it keeps from the window's edges. @default 8 */
  readonly collisionPadding?: number;
  /**
   * It slides up from below the window into its place and drags down to
   * close, as a bottom sheet does, with a handle at its top: for a phone.
   * `Popover.ScrollView` hands a pull-down at its content's top to the drag.
   * Changed while it is open, its content mounts anew.
   * @default false
   */
  readonly slides?: boolean;
  /**
   * Web: called as it opens, before focus moves to its first Tab stop that
   * isn't a link (in a `Listbox`, the chosen item), or to the surface when it
   * has none, as Radix's `Popover` does. Not called when something inside
   * took focus already. Call `event.preventDefault()` to keep focus where it
   * is, as a menu that opens on hover does.
   */
  readonly onOpenAutoFocus?: ((event: OpenAutoFocusEvent) => void) | undefined;
}

/**
 * A surface floating beside the popover's anchor while open. Non-modal on the
 * web: the page stays live (a pointer can still hover the anchor) and no
 * `aria-modal` is set; focus moves in as it opens (see `onOpenAutoFocus`)
 * and back to the anchor as it closes holding focus.
 * On native it is a transparent Modal. Its pointer props (`onPointerEnter`,
 * `onPointerLeave`) reach the surface, for menus that open on hover. It
 * shrinks to the room beside the anchor; wrap long content (a long
 * `Listbox`) in a `Popover.ScrollView` so it scrolls there.
 */
function PopoverContent({
  size,
  side = 'bottom',
  align = 'center',
  sideOffset = 4,
  collisionPadding = 8,
  onOpenAutoFocus,
  slides = false,
  style,
  ...rest
}: PopoverContentProps): JSX.Element | null {
  const popover = useContext(PopoverContext);
  if (!popover) throw new Error('Popover.Content must be used within Popover.Root');
  const { theme } = useTheme();
  const defaults = useComponentDefaults('Popover');
  const surface = mapPopoverStyle(theme, {
    size: size ?? defaults.size ?? popoverRecipe.defaults.size,
  });
  const Surface = slides ? SlidingPopover : StillPopover;
  return (
    <Surface
      {...rest}
      popover={popover}
      layer={{
        anchor: popover.anchor,
        side,
        align,
        sideOffset,
        collisionPadding,
        onOpenAutoFocus,
      }}
      style={[surface, style]}
    />
  );
}

type PopoverLayerProps = Omit<FloatingLayerProps, 'children' | 'onDismiss'>;

/** A popover's surface in its layer, in one of its two motions. */
interface PopoverSurfaceProps
  extends Omit<PopoverContentProps, 'size' | 'slides' | keyof PopoverLayerProps> {
  readonly popover: PopoverContextValue;
  readonly layer: PopoverLayerProps;
}

/** A popover that appears in its place, and goes at once. */
function StillPopover({ popover, layer, ...surface }: PopoverSurfaceProps): JSX.Element | null {
  if (!popover.open) return null;
  return (
    <CatchingLayer {...layer} onDismiss={popover.close}>
      {/* Opened from a sliding panel, it scrolls on its own, not as that panel's content. */}
      <SlideScrollContext value={null}>
        <View {...surface} />
      </SlideScrollContext>
    </CatchingLayer>
  );
}

/**
 * A surface on its way out, which is closed: a finger can still catch it, but
 * nothing in it can be pressed, and neither a screen reader nor Tab finds it.
 */
const LEAVING: ViewProps = {
  pointerEvents: 'box-only',
  'aria-hidden': true,
  importantForAccessibility: 'no-hide-descendants',
  tabIndex: -1,
};

/** A popover that slides up into its place, and out again as it closes ({@link useSlide}). */
function SlidingPopover({
  popover,
  layer,
  children,
  ...surface
}: PopoverSurfaceProps): JSX.Element | null {
  const { space } = useTheme().theme.semantic;
  const { height } = useWindowDimensions();
  const slide = useSlide({ open: popover.open, onClose: popover.close, travel: height });
  if (!slide.presented) return null;
  return (
    <CatchingLayer {...layer} onDismiss={slide.requestClose} leaving={!popover.open}>
      <SlidingPanel
        {...surface}
        slide={slide}
        {...(popover.open ? null : LEAVING)}
      >
        {/* The handle's room, not padding, which a caller's own would replace. */}
        <View style={{ height: space[4] }} />
        {WEB ? (
          // Nothing in it takes focus or a key on its way out either. It has no box, so the
          // children are laid out as the panel's own. View's types lack `inert` (see `Pager`).
          <View {...{ inert: !popover.open }} style={styles.noBox}>
            {children}
          </View>
        ) : (
          children
        )}
      </SlidingPanel>
    </CatchingLayer>
  );
}

const styles = StyleSheet.create({ noBox: { display: 'contents' } });

export interface PopoverNamespace {
  readonly Root: typeof PopoverRoot;
  readonly Content: typeof PopoverContent;
  /**
   * For content that may not fit; in one that `slides`, it hands a pull-down
   * at its top to the drag (one per popover).
   */
  readonly ScrollView: ComponentType<SlideScrollViewProps>;
}

export const Popover: PopoverNamespace = {
  Root: PopoverRoot,
  Content: PopoverContent,
  ScrollView: SlideScrollView,
};
