import {
  type ComponentRef,
  type Context,
  createContext,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { type LayoutChangeEvent, type ScrollView, useWindowDimensions } from 'react-native';
import { usePanGesture } from 'react-native-gesture-handler';
import {
  type AnimatedRef,
  cancelAnimation,
  measure,
  scrollTo,
  type SharedValue,
  useAnimatedRef,
  useSharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { panAlong, useReleaseTimer } from '../gesture/drag.js';
import { springTo } from '../motion/springTo.js';
import { useMotionPreference } from '../styles/useReducedMotion.js';
import { useTheme } from '../theme/ThemeProvider.js';
import { dragStep, pressIn, releaseCloses } from './slidePhysics.js';

type Pan = ReturnType<typeof usePanGesture>;

/** What a sliding panel's `SlideScrollView` shares with the panel's drag. */
export interface SlideScrollLink {
  readonly pan: Pan;
  readonly scrollRef: AnimatedRef<ComponentRef<typeof ScrollView>>;
  readonly scrollY: SharedValue<number>;
}

/** The panel's scroll link, for its `SlideScrollView`; none outside a sliding panel. */
export const SlideScrollContext: Context<SlideScrollLink | null> =
  createContext<SlideScrollLink | null>(null);

export interface Slide {
  /** Whether the panel shows: from opening until it has slid out after closing. */
  readonly presented: boolean;
  readonly pan: Pan;
  /** How far the panel is below its rest. */
  readonly offset: SharedValue<number>;
  /** The panel's height. */
  readonly height: SharedValue<number>;
  /** Records the panel's height. */
  readonly onPanelLayout: (event: LayoutChangeEvent) => void;
  /** Asks the owner to close (`onClose`); kept open, the panel settles back. */
  readonly requestClose: () => void;
  readonly scrollLink: SlideScrollLink;
}

/**
 * How a panel slides in and drags shut, wherever it rests (`SlidingPanel`
 * moves it): it slides up from below the window as it opens and back down as
 * it closes, however it closes, on the theme's `smooth` spring. A drag follows
 * the finger on the UI thread; let go, the panel keeps the finger's speed
 * (none if it was held still) and settles back or slides off and asks to
 * close. If its owner keeps it open, it settles back. Under reduced motion, a
 * release jumps to its end.
 */
export function useSlide({
  open,
  onClose,
  travel,
}: {
  readonly open: boolean;
  /** Asked to close, by a drag or through `requestClose`. */
  readonly onClose: () => void;
  /**
   * How far below its rest it is out of the window: its own `height`, for one
   * that rests on the window's foot.
   */
  readonly travel: number | 'height';
}): Slide {
  // Slides until reduced motion is known.
  const reduced = useMotionPreference() === 'reduced';
  const screen = useWindowDimensions();
  const smooth = useTheme().theme.semantic.motion.smooth;

  const [presented, setPresented] = useState(open);
  if (open && !presented) setPresented(true);

  const offset = useSharedValue(screen.height);
  const height = useSharedValue(screen.height);
  const away = useSharedValue<number | 'height'>(travel);
  const sliding = useSharedValue(false);
  // A finger holds the panel: React's answers wait for its release.
  const dragging = useSharedValue(false);
  const reduceMotion = useSharedValue(reduced);
  // The gesture's worklets are made once: they read the theme's spring from here.
  const spring = useSharedValue(smooth);
  // Closed by its owner, or by a release until the owner answers: a release
  // then slides it out, however short.
  const shut = useSharedValue(!open);
  const inScroll = useSharedValue(false);
  const scrollY = useSharedValue(0);
  // Times the drag, so a held finger lets go at rest.
  const timer = useReleaseTimer();
  // Where the drag caught the panel, so one that ends no lower keeps it open.
  const dragFrom = useSharedValue(0);
  const scrollRef = useAnimatedRef<ComponentRef<typeof ScrollView>>();

  // The gesture is made once; these keep its calls into React current.
  const latest = useRef({ open, onClose });
  // Counts asks to close, so a render after each can settle a panel its owner kept open.
  const [closeAsks, setCloseAsks] = useState(0);
  useLayoutEffect(() => {
    latest.current = { open, onClose };
    reduceMotion.value = reduced;
    spring.value = smooth;
    away.value = travel;
    shut.value = !open;
  });
  const [requestClose] = useState(() => () => {
    // Closed already, and on its way out.
    if (!latest.current.open) return;
    latest.current.onClose();
    setCloseAsks((asks) => asks + 1);
  });
  const [unmountIfClosed] = useState(() => () => {
    if (!latest.current.open) setPresented(false);
  });

  // On the theme's `smooth` spring, never past its rest.
  const settle = (to: number, velocity: number, done?: () => void) => {
    'worklet';
    offset.value = springTo(
      to,
      spring.value,
      { velocity, overshootClamping: true, reduceMotion: reduceMotion.value },
      (finished?: boolean) => {
        'worklet';
        if (finished && done) done();
      },
    );
  };
  // Never up first: an upward release speed would lift it before it drops.
  const slideOut = (velocity: number) => {
    'worklet';
    sliding.value = true;
    settle(away.value === 'height' ? height.value : away.value, Math.max(0, velocity), () => {
      'worklet';
      sliding.value = false;
      scheduleOnRN(unmountIfClosed);
    });
  };

  // Gone, it waits below the window as it is now, to open from there.
  useLayoutEffect(() => {
    if (!presented) offset.value = screen.height;
  }, [presented, screen.height]);
  // Opening slides it up from below the window; closing, unless a release
  // already sent it sliding, slides it down. Held, the release decides.
  useLayoutEffect(() => {
    if (dragging.value) return;
    if (open) {
      sliding.value = false;
      settle(0, 0);
    } else if (presented && !sliding.value) slideOut(0);
  }, [open]);
  // Asked to close but kept open: back to rest, from wherever it got to
  // (held, the release settles it).
  useLayoutEffect(() => {
    if (closeAsks > 0 && latest.current.open && !dragging.value) {
      sliding.value = false;
      settle(0, 0);
    }
  }, [closeAsks]);

  // Either way: a panel caught sliding can be pushed back up.
  const pan = usePanGesture(
    panAlong(true, {
      onBegin: (event) => {
        'worklet';
        inScroll.value = pressIn(measure(scrollRef), event.absoluteX, event.absoluteY);
      },
      onActivate: () => {
        'worklet';
        cancelAnimation(offset);
        dragging.value = true;
        sliding.value = false;
        timer.moved();
        dragFrom.value = offset.value;
      },
      onUpdate: (event) => {
        'worklet';
        const step = dragStep(offset.value, event.changeY, inScroll.value, scrollY.value);
        offset.value = step.offset;
        timer.moved();
        if (step.pinScroll) scrollTo(scrollRef, 0, 0, false);
      },
      onDeactivate: (event) => {
        'worklet';
        dragging.value = false;
        const velocity = timer.speed(event.canceled, event.velocityY);
        if (shut.value) {
          // Caught while sliding out after closing: it goes on out.
          slideOut(velocity);
          return;
        }
        if (offset.value <= 0) return;
        const closes = releaseCloses(offset.value, velocity, height.value, dragFrom.value);
        if (!event.canceled && closes) {
          // Shut now, not once React answers, so a catch before then still goes on out.
          shut.value = true;
          slideOut(velocity);
          scheduleOnRN(requestClose);
        } else settle(0, velocity);
      },
    }),
  );

  return {
    presented,
    pan,
    offset,
    height,
    onPanelLayout: (event) => {
      height.value = event.nativeEvent.layout.height;
    },
    requestClose,
    scrollLink: { pan, scrollRef, scrollY },
  };
}
