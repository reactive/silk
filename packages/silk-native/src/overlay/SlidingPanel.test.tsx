import { createTheme } from '@reactive/silk-core';
import { afterEach, beforeEach, expect, rs, test } from '@rstest/core';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { type ComponentProps, type ComponentRef, use, useLayoutEffect, useRef, useState } from 'react';
import { Dimensions, ScrollView, type ScrollViewProps, StyleSheet, View } from 'react-native';
import type { MeasuredDimensions } from 'react-native-reanimated';
import { setPrefersReducedMotion } from '../../../../test/rstest-setup';
import { FloatingHostContext } from './layer.js';
import { SilkProvider } from '../theme/SilkProvider.js';

/**
 * jsdom loads neither library's native module, so they're stood in for: the
 * pan's callbacks are kept to be called by hand, a shared value is a plain
 * object, and a spring lands at once, reporting where it went.
 */
const mocked = rs.hoisted(() => ({
  pan: undefined as undefined | Record<string, (event?: object) => void>,
  springs: [] as number[],
  /** The release speed each spring started with. */
  speeds: [] as number[],
  /** Whether a spring lands at once; off, it is still running. */
  finish: true,
  /** The transform an animated view was first drawn with, last mounted. */
  entered: undefined as unknown,
  /** The nodes handed to a sheet's scroll ref. */
  scrolls: [] as unknown[],
  /** The props of the sliding panel's scroll view, last drawn. */
  scrollProps: undefined as ScrollViewProps | undefined,
  /** The sheet's scroll view's box on the page, as `measure` reports it. */
  box: null as Pick<MeasuredDimensions, 'pageX' | 'pageY' | 'width' | 'height'> | null,
  /** Where a spring is when it doesn't finish (default: its target), as if caught on the way. */
  caughtAt: undefined as number | undefined,
  /** How far the sheet's content is scrolled. */
  scrollY: 0,
}));

// The factories run at the sheet's import below, after this file's own imports.
rs.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: unknown }) => children,
  GestureHandlerRootView: View,
  ScrollView: (props: ScrollViewProps) => {
    mocked.scrollProps = props;
    return <ScrollView {...props} />;
  },
  usePanGesture: (config: NonNullable<typeof mocked.pan>) => {
    mocked.pan = config;
    return config;
  },
}));

rs.mock('react-native-reanimated', () => ({
  default: { View: LaidOutView, createAnimatedComponent: (component: unknown) => component },
  cancelAnimation: () => {},
  // springTo's animation, started at once: it reports where it went and how fast it began.
  defineAnimation: (
    _start: number,
    factory: () => {
      toValue: number;
      velocity: number;
      callback?: (finished: boolean) => void;
      onStart: (animation: object, value: number, now: number, previous?: object) => void;
    },
  ) => {
    const animation = factory();
    animation.onStart(animation, 0, 0, undefined);
    mocked.springs.push(animation.toValue);
    mocked.speeds.push(animation.velocity);
    if (mocked.finish) animation.callback?.(true);
    return mocked.finish ? animation.toValue : (mocked.caughtAt ?? animation.toValue);
  },
  interpolate: () => 1,
  measure: () => mocked.box,
  scrollTo: () => {},
  useAnimatedRef: () => (node: unknown) => {
    if (node) mocked.scrolls.push(node);
  },
  useAnimatedStyle: (style: () => object) => style(),
  useScrollOffset: (_ref: unknown, offset: { value: number }) => {
    offset.value = mocked.scrollY;
  },
  useSharedValue: <T,>(value: T) =>
    useRef({
      value,
      get() {
        return this.value;
      },
      set(next: T) {
        this.value = next;
      },
    }).current,
}));

rs.mock('react-native-worklets', () => ({
  scheduleOnRN: (run: (...args: unknown[]) => void, ...args: unknown[]) => run(...args),
}));

/** The window's height, which jsdom has none of. */
const WINDOW_HEIGHT = 1000;

/** jsdom lays nothing out, so an animated view reports a sheet's height once. */
function LaidOutView({ onLayout, ...props }: ComponentProps<typeof View>) {
  useLayoutEffect(() => {
    mocked.entered = StyleSheet.flatten(props.style)?.transform;
    onLayout?.({ nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 600 } } } as never);
  }, []);
  return <View {...props} />;
}

const { Dialog } = await import('../components/Dialog/Dialog.js');
const { Popover } = await import('../components/Popover.js');

const theme = createTheme({ colorScheme: 'dark' });

/** A bottom sheet whose owner closes it when asked, unless `keepOpen`; `scroll` adds content. */
function Harness({
  keepOpen = false,
  scroll = false,
}: {
  readonly keepOpen?: boolean;
  readonly scroll?: boolean;
}) {
  const [open, setOpen] = useState(true);
  const [asks, setAsks] = useState(0);
  return (
    <SilkProvider theme={theme}>
      <Dialog.Root
        open={open}
        onOpenChange={(next) => {
          setAsks((count) => count + 1);
          if (!keepOpen) setOpen(next);
        }}
      >
        <Dialog.Content placement="bottom" testID="sheet">
          <Dialog.Title>Settings</Dialog.Title>
          {scroll ? <Dialog.ScrollView /> : null}
        </Dialog.Content>
      </Dialog.Root>
      <span data-testid="asks">{asks}</span>
    </SilkProvider>
  );
}

/** Drags the sheet down by `distance` (pressed at `at`, if given) and lets go at `velocity`. */
function fling(
  distance: number,
  velocity: number,
  at?: { readonly absoluteX: number; readonly absoluteY: number },
) {
  act(() => {
    if (at) mocked.pan!.onBegin!(at);
    mocked.pan!.onActivate!();
    mocked.pan!.onUpdate!({ changeY: distance });
    mocked.pan!.onDeactivate!({ canceled: false, velocityY: velocity });
  });
}

const asks = () => screen.getByTestId('asks').textContent;

/** The clock the sheet reads to tell a held finger from a moving one (ms). */
let now = 0;

beforeEach(() => {
  // react-native-web's Modal shows its content once an entrance animation ends, which jsdom never runs.
  setPrefersReducedMotion(true);
  rs.spyOn(Dimensions, 'get').mockReturnValue({
    width: 400,
    height: WINDOW_HEIGHT,
    scale: 1,
    fontScale: 1,
  });
  mocked.springs.length = 0;
  mocked.speeds.length = 0;
  mocked.scrolls.length = 0;
  mocked.finish = true;
  mocked.box = null;
  mocked.caughtAt = undefined;
  mocked.scrollY = 0;
  now = 1000;
  rs.spyOn(Date, 'now').mockImplementation(() => now);
});

afterEach(() => {
  rs.restoreAllMocks();
});

test('a bottom sheet opens by springing up to rest', () => {
  render(<Harness />);
  expect(screen.getByTestId('sheet')).toBeTruthy();
  expect(mocked.springs).toEqual([0]);
});

test('flung down, a sheet asks to close and is gone once it has slid out', () => {
  render(<Harness />);
  fling(200, 1500);
  expect(asks()).toBe('1');
  expect(mocked.speeds).toContain(1500);
  expect(screen.queryByTestId('sheet')).toBeNull();
});

test('thrown past half its height but let go moving up, a sheet slides out without lifting first', () => {
  render(<Harness />);
  fling(400, -300);
  expect(asks()).toBe('1');
  expect(mocked.speeds.filter((speed) => speed < 0)).toEqual([]);
  expect(screen.queryByTestId('sheet')).toBeNull();
});

test('dragged, held still, then let go, a sheet settles back however fast the drag was', () => {
  render(<Harness />);
  act(() => {
    mocked.pan!.onActivate!();
    mocked.pan!.onUpdate!({ changeY: 100 });
  });
  now += 2000;
  act(() => mocked.pan!.onDeactivate!({ canceled: false, velocityY: 1500 }));
  expect(asks()).toBe('0');
  expect(mocked.springs.at(-1)).toBe(0);
  expect(mocked.speeds).not.toContain(1500);
});

test('caught as it slides out and flicked before it moves, a sheet keeps the flick', () => {
  render(<Harness />);
  mocked.finish = false;
  fling(200, 1500);
  mocked.speeds.length = 0;
  now += 5000;
  act(() => mocked.pan!.onActivate!());
  now += 10;
  act(() => mocked.pan!.onDeactivate!({ canceled: false, velocityY: 1500 }));
  expect(mocked.speeds).toEqual([1500]);
});

test('a flick in the scrolled content leaves the sheet open; one beside its box closes it', () => {
  mocked.box = { pageX: 100, pageY: 200, width: 200, height: 300 };
  mocked.scrollY = 50;
  render(<Harness scroll />);
  fling(100, 1500, { absoluteX: 150, absoluteY: 300 });
  expect(asks()).toBe('0');
  fling(100, 1500, { absoluteX: 40, absoluteY: 300 });
  expect(asks()).toBe('1');
});

test('flung shut and caught before its owner answers, a sheet goes on out', () => {
  render(<Harness />);
  mocked.finish = false;
  // One act: the owner's answer (and the render it brings) lands only after the catch.
  act(() => {
    mocked.pan!.onActivate!();
    mocked.pan!.onUpdate!({ changeY: 200 });
    mocked.pan!.onDeactivate!({ canceled: false, velocityY: 1500 });
    mocked.pan!.onActivate!();
    // Pushed back up to a third of its height and let go.
    mocked.pan!.onUpdate!({ changeY: -400 });
    mocked.pan!.onDeactivate!({ canceled: false, velocityY: 0 });
  });
  expect(mocked.springs.slice(1)).not.toContain(0);
});

test.each([
  { keepOpen: false, settles: 'goes on out', to: 600 },
  { keepOpen: true, settles: 'settles back', to: 0 },
])(
  'caught and held as its owner answers a fling, a sheet stays put, then $settles',
  ({ keepOpen, to }) => {
    render(<Harness keepOpen={keepOpen} />);
    mocked.finish = false;
    let held = 0;
    // One act: the owner's answer (and the render it brings) lands while the finger holds.
    act(() => {
      mocked.pan!.onActivate!();
      mocked.pan!.onUpdate!({ changeY: 400 });
      mocked.pan!.onDeactivate!({ canceled: false, velocityY: 1500 });
      mocked.pan!.onActivate!();
      held = mocked.springs.length;
    });
    expect(mocked.springs.length).toBe(held);
    mocked.finish = true;
    act(() => mocked.pan!.onDeactivate!({ canceled: false, velocityY: 0 }));
    expect(mocked.springs.at(-1)).toBe(to);
  },
);

test('a sheet drags either way, so one caught sliding can be pushed back up', () => {
  render(<Harness />);
  expect(mocked.pan!.activeOffsetY).toEqual([-8, 8]);
});

test('caught as it opens and pushed up, a sheet stays open, though still past half its height', () => {
  mocked.finish = false;
  mocked.caughtAt = 400;
  render(<Harness />);
  fling(-50, -200);
  expect(asks()).toBe('0');
  expect(mocked.springs.at(-1)).toBe(0);
});

test('a short, slow drag settles back without asking to close', () => {
  render(<Harness />);
  fling(40, 100);
  expect(asks()).toBe('0');
  expect(mocked.springs.at(-1)).toBe(0);
  expect(screen.getByTestId('sheet')).toBeTruthy();
});

test('flung down but kept open by its owner, a sheet settles back', () => {
  render(<Harness keepOpen />);
  fling(200, 1500);
  expect(asks()).toBe('1');
  expect(mocked.springs.at(-1)).toBe(0);
  expect(screen.getByTestId('sheet')).toBeTruthy();
});

test('caught as it slides out after closing, a sheet goes on out when let go short', () => {
  render(<Harness />);
  mocked.finish = false;
  fling(200, 1500);
  expect(asks()).toBe('1');
  expect(screen.getByTestId('sheet')).toBeTruthy();
  mocked.finish = true;
  // Pushed back up to a third of its height and flung up.
  fling(-400, -2000);
  expect(asks()).toBe('1');
  expect(mocked.speeds.filter((speed) => speed < 0)).toEqual([]);
  expect(screen.queryByTestId('sheet')).toBeNull();
});

test("a centered dialog opened from a sheet scrolls on its own, not as the sheet's content", () => {
  render(
    <SilkProvider theme={theme}>
      <Dialog.Root open onOpenChange={() => {}}>
        <Dialog.Content placement="bottom">
          <Dialog.Title>Settings</Dialog.Title>
          <Dialog.Root open onOpenChange={() => {}}>
            <Dialog.Content testID="inner">
              <Dialog.Title>Sources</Dialog.Title>
              <Dialog.ScrollView />
            </Dialog.Content>
          </Dialog.Root>
        </Dialog.Content>
      </Dialog.Root>
    </SilkProvider>,
  );
  expect(screen.getByTestId('inner')).toBeTruthy();
  expect(mocked.scrolls).toEqual([]);
});

test("a popover opened from a sheet scrolls on its own, not as the sheet's content", () => {
  function PopoverInSheet() {
    const anchor = useRef<ComponentRef<typeof View>>(null);
    return (
      <Dialog.Content placement="bottom">
        <View ref={anchor} />
        <Popover.Root open onOpenChange={() => {}} anchor={anchor}>
          <Popover.Content testID="inner">
            <Popover.ScrollView />
          </Popover.Content>
        </Popover.Root>
      </Dialog.Content>
    );
  }
  render(
    <SilkProvider theme={theme}>
      <Dialog.Root open onOpenChange={() => {}}>
        <PopoverInSheet />
      </Dialog.Root>
    </SilkProvider>,
  );
  expect(screen.getByTestId('inner')).toBeTruthy();
  expect(mocked.scrolls).toEqual([]);
});

test("a sheet's overlayStyle lays out the panel, as the base dialog's does", () => {
  render(
    <SilkProvider theme={theme}>
      <Dialog.Root open onOpenChange={() => {}}>
        <Dialog.Content placement="bottom" overlayStyle={{ paddingTop: 37 }} testID="panel" />
      </Dialog.Root>
    </SilkProvider>,
  );
  const veil = screen.getByTestId('panel').parentElement!;
  expect(getComputedStyle(veil).paddingTop).toBe('37px');
  expect(getComputedStyle(veil).backgroundColor).toBe('rgba(0, 0, 0, 0)');
});

test('on the web, a sheet gives pop-ups inside it the dialog host they open into', () => {
  const hosts: unknown[] = [];
  function Layer() {
    hosts.push(use(FloatingHostContext));
    return null;
  }
  render(
    <SilkProvider theme={theme}>
      <Dialog.Root open onOpenChange={() => {}}>
        <Dialog.Content placement="bottom">
          <Dialog.Title>Settings</Dialog.Title>
          <Layer />
        </Dialog.Content>
      </Dialog.Root>
    </SilkProvider>,
  );
  expect(hosts.at(-1)).toBeTruthy();
});

test('on the web, an Escape that something in the sheet took (prevented) leaves the sheet open', () => {
  render(<Harness />);
  const key = (type: 'keydown' | 'keyup', taken = false) => {
    const event = new KeyboardEvent(type, { key: 'Escape', bubbles: true, cancelable: true });
    if (taken) event.preventDefault();
    act(() => {
      (document.activeElement ?? document.body).dispatchEvent(event);
    });
  };
  key('keydown', true);
  key('keyup');
  expect(asks()).toBe('0');
  expect(screen.getByTestId('sheet')).toBeTruthy();
  key('keydown');
  key('keyup');
  expect(asks()).toBe('1');
});

test('a sheet on its way out asks to close no more', () => {
  render(<Harness />);
  mocked.finish = false;
  const escape = () =>
    act(() => {
      for (const type of ['keydown', 'keyup']) {
        document.body.dispatchEvent(new KeyboardEvent(type, { key: 'Escape', bubbles: true }));
      }
    });
  escape();
  escape();
  expect(screen.getByTestId('sheet')).toBeTruthy();
  expect(asks()).toBe('1');
});

test('a sheet opened again starts below the window, not where it went out', () => {
  const sheet = (open: boolean) => (
    <SilkProvider theme={theme}>
      <Dialog.Root open={open} onOpenChange={() => {}}>
        <Dialog.Content placement="bottom" testID="sheet">
          <Dialog.Title>Settings</Dialog.Title>
        </Dialog.Content>
      </Dialog.Root>
    </SilkProvider>
  );
  const { rerender } = render(sheet(true));
  rerender(sheet(false));
  expect(mocked.springs.at(-1)).toBe(600);
  expect(screen.queryByTestId('sheet')).toBeNull();
  rerender(sheet(true));
  expect(mocked.entered).toEqual([{ translateY: WINDOW_HEIGHT }]);
});

/** A popover that slides, unless `slides` is off; `shown` closes and opens it, and so does its own asking, unless `onOpenChange` takes it. */
function SlidingHarness({
  slides = true,
  shown = true,
  onOpenChange,
  onOpenAutoFocus,
}: {
  readonly slides?: boolean;
  readonly shown?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
  readonly onOpenAutoFocus?: () => void;
}) {
  const anchor = useRef<ComponentRef<typeof View>>(null);
  const [asked, setAsked] = useState(false);
  return (
    <SilkProvider theme={theme}>
      <View ref={anchor} testID="anchor" tabIndex={-1} />
      <Popover.Root
        open={shown && !asked}
        onOpenChange={onOpenChange ?? (() => setAsked(true))}
        anchor={anchor}
      >
        <Popover.Content slides={slides} testID="popover" onOpenAutoFocus={onOpenAutoFocus}>
          <Popover.ScrollView testID="scroll" />
          <View role="button" tabIndex={0} testID="control" />
        </Popover.Content>
      </Popover.Root>
    </SilkProvider>
  );
}

test('a popover that slides opens as a sheet does, and a fling sends it out past the window', () => {
  render(<SlidingHarness />);
  expect(mocked.springs).toEqual([0]);
  fling(40, 100);
  expect(mocked.springs.at(-1)).toBe(0);
  expect(screen.getByTestId('popover')).toBeTruthy();
  fling(200, 1500);
  expect(mocked.springs.at(-1)).toBe(WINDOW_HEIGHT);
  expect(screen.queryByTestId('popover')).toBeNull();
});

test('a popover that slides closes once thrown past half its own height, however far its way out', () => {
  render(<SlidingHarness />);
  fling(310, 0);
  expect(screen.queryByTestId('popover')).toBeNull();
});

test('closed by its owner, a popover that slides shows until it is out, and can open again on the way', () => {
  const { rerender } = render(<SlidingHarness />);
  mocked.finish = false;
  // What a press on the panel, and on what it holds, reaches.
  const pressed = () => {
    const panel = screen.getByTestId('popover');
    return [panel, panel.lastElementChild!].map(
      (element) => getComputedStyle(element).pointerEvents !== 'none',
    );
  };
  expect(pressed()).toEqual([true, true]);
  rerender(<SlidingHarness shown={false} />);
  expect(mocked.springs.at(-1)).toBe(WINDOW_HEIGHT);
  expect(pressed()).toEqual([true, false]);
  expect(screen.getByTestId('popover').getAttribute('aria-hidden')).toBe('true');
  // Where it was takes no press from the page.
  expect(screen.getByTestId('popover').parentElement!.style.pointerEvents).toBe('none');
  // Nor does catching it take focus (`fireEvent` is false for a press whose default is prevented).
  expect(fireEvent.mouseDown(screen.getByTestId('popover'))).toBe(false);
  rerender(<SlidingHarness />);
  expect(mocked.springs.at(-1)).toBe(0);
  expect(pressed()).toEqual([true, true]);
  expect(fireEvent.mouseDown(screen.getByTestId('popover'))).toBe(true);
  expect(screen.getByTestId('popover').hasAttribute('aria-hidden')).toBe(false);
  expect(screen.getByTestId('popover').parentElement!.style.pointerEvents).toBe('');
});

test('a popover that slides asks once to close as its anchor scrolls away, and opens again beside where that is now', () => {
  const onOpenChange = rs.fn();
  const { rerender } = render(<SlidingHarness shown={false} onOpenChange={onOpenChange} />);
  const anchorAt = (y: number) => {
    screen.getByTestId('anchor').getBoundingClientRect = () => new DOMRect(0, y, 80, 20);
  };
  const top = () => parseFloat(screen.getByTestId('popover').parentElement!.style.top);
  const scroll = () => act(() => void document.dispatchEvent(new Event('scroll')));
  anchorAt(100);
  rerender(<SlidingHarness onOpenChange={onOpenChange} />);
  const first = top();
  mocked.finish = false;
  anchorAt(160);
  scroll();
  expect(onOpenChange).toHaveBeenCalledTimes(1);
  rerender(<SlidingHarness shown={false} onOpenChange={onOpenChange} />);
  scroll();
  expect(onOpenChange).toHaveBeenCalledTimes(1);
  expect(top()).toBe(first);
  rerender(<SlidingHarness onOpenChange={onOpenChange} />);
  expect(top()).toBe(first + 60);
  scroll();
  expect(onOpenChange).toHaveBeenCalledTimes(1);
});

test('a popover that slides gives focus back as it closes, not once it is out, and takes it as it opens again', () => {
  const onOpenAutoFocus = rs.fn();
  const { rerender } = render(<SlidingHarness onOpenAutoFocus={onOpenAutoFocus} />);
  const control = screen.getByTestId('control');
  control.focus();
  onOpenAutoFocus.mockClear();
  mocked.finish = false;
  rerender(<SlidingHarness onOpenAutoFocus={onOpenAutoFocus} shown={false} />);
  expect(document.activeElement).toBe(screen.getByTestId('anchor'));
  expect(control.closest('[inert]')).not.toBeNull();
  // An Escape now is the page's: the popover doesn't take (prevent) it.
  const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
  act(() => void document.activeElement!.dispatchEvent(escape));
  expect(escape.defaultPrevented).toBe(false);
  rerender(<SlidingHarness onOpenAutoFocus={onOpenAutoFocus} />);
  expect(control.closest('[inert]')).toBeNull();
  expect(onOpenAutoFocus).toHaveBeenCalledTimes(1);
  expect(document.activeElement).toBe(control);
  // Left before it closed, as by a press on the anchor, which takes focus first.
  screen.getByTestId('anchor').focus();
  rerender(<SlidingHarness onOpenAutoFocus={onOpenAutoFocus} shown={false} />);
  rerender(<SlidingHarness onOpenAutoFocus={onOpenAutoFocus} />);
  expect(document.activeElement).toBe(control);
});

test('a popover that slides, closed from the start, moves nothing', () => {
  render(<SlidingHarness shown={false} />);
  expect(mocked.springs).toEqual([]);
});

test('a popover that slides links its ScrollView to its drag', () => {
  render(<SlidingHarness />);
  expect(mocked.scrolls).toHaveLength(1);
});

test('on the web, content with nothing to scroll leaves a vertical drag to the panel, and taller content to the browser', () => {
  render(<Harness scroll />);
  const touchAction = () =>
    (StyleSheet.flatten(mocked.scrollProps!.contentContainerStyle) as { touchAction?: string })
      .touchAction;
  act(() => {
    mocked.scrollProps!.onLayout!({ nativeEvent: { layout: { height: 300 } } } as never);
    mocked.scrollProps!.onContentSizeChange!(400, 300);
  });
  expect(touchAction()).toBe('pan-x');
  act(() => mocked.scrollProps!.onContentSizeChange!(400, 301));
  expect(touchAction()).toBeUndefined();
});

test('a popover that does not slide goes at once, and its ScrollView is no part of a drag', () => {
  const { rerender } = render(<SlidingHarness slides={false} />);
  rerender(<SlidingHarness slides={false} shown={false} />);
  expect(screen.queryByTestId('popover')).toBeNull();
  expect(mocked.springs).toEqual([]);
  expect(mocked.scrolls).toEqual([]);
});
