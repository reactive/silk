import { createTheme } from '@reactive/silk-core';
import { afterEach, beforeEach, expect, rs, test } from '@rstest/core';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Component, type ComponentRef, type JSX, type ReactNode, useRef, useState } from 'react';
import { BackHandler, type ModalProps, UIManager, View } from 'react-native';
import { resizeObserved, setPrefersReducedMotion } from '../../../../test/rstest-setup';
import * as host from '../web/host.js' with { rstest: 'importActual' };
import * as windowModal from './WindowModal.js' with { rstest: 'importActual' };
import type { WindowBars } from './floatingHost.js';

// Native's layers and its trigger, drawn through react-native-web: the layer
// is chosen as on native, and the components take presses as they do there.
rs.mock('#floating-layer', () => rs.requireActual('./layer.modal.tsx'));
rs.mock('#floating-window', () => rs.requireActual('./floatingHost.tsx'));
rs.mock('#window-modal', () => rs.requireActual('./WindowModal.tsx'));
// The window bars each Popover's Modal opened with, which react-native-web ignores.
// Only the layer imports './WindowModal.js'; Dialog's comes through '#window-modal'.
const popoverModals = rs.hoisted(() => [] as WindowBars[]);
rs.mock('./WindowModal.js', () => ({
  WindowModal: (props: ModalProps) => {
    const { statusBarTranslucent, navigationBarTranslucent } = props;
    popoverModals.push({ statusBarTranslucent, navigationBarTranslucent });
    return <windowModal.WindowModal {...props} />;
  },
}));
rs.mock('../web/host.js', () => ({ ...host, WEB: false }));
// React Native's text context, which react-native-web lacks.
rs.mock('../components/inText.js', () => ({ useInText: () => false }));

const { BaseDialog } = await import('../components/Dialog/BaseDialog.js');
const { Popover } = await import('../components/Popover.js');
const { Pressable } = await import('../components/Pressable.js');
const { Text } = await import('../components/Text.js');
const { Tooltip } = await import('../components/Tooltip.js');
const { SilkProvider } = await import('../theme/SilkProvider.js');
const { ThemeProvider } = await import('../theme/ThemeProvider.js');

// react-native-web's BackHandler only warns; each test that hears back stands in its own.
beforeEach(() => {
  rs.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove: () => {} });
});
afterEach(() => {
  rs.restoreAllMocks();
  setPrefersReducedMotion(false);
});

/** A press through react-native-web's responder system, which listens for mouse events. */
function press(element: HTMLElement) {
  fireEvent.mouseDown(element, { button: 0, buttons: 1 });
  fireEvent.mouseUp(element, { button: 0 });
  fireEvent.click(element);
}

/**
 * A finger's tap: its touch starts (which a host hears first, in the capture
 * phase), then the responder takes it. react-native-web presses a Pressable
 * on the click that follows, which native has none of: `click` adds it, for
 * a tap meant to press one.
 */
function tap(element: HTMLElement, { click = true } = {}) {
  const { left, top } = element.getBoundingClientRect();
  const touch = {
    identifier: 0,
    target: element,
    pageX: left,
    pageY: top,
    clientX: left,
    clientY: top,
    force: 1,
  };
  fireEvent.touchStart(element, { touches: [touch], changedTouches: [touch] });
  fireEvent.touchEnd(element, { touches: [], changedTouches: [touch] });
  if (click) fireEvent.click(element);
}
/** A tap on a tooltip's trigger or the tooltip, which only the responder takes on native. */
const tapOwn = (element: HTMLElement) => tap(element, { click: false });

const tip = () => screen.queryByRole('tooltip');

function SortMenu(props: { readonly open: boolean; readonly onOpenChange: (open: boolean) => void }) {
  const anchor = useRef<ComponentRef<typeof View>>(null);
  return (
    <Popover.Root {...props} anchor={anchor}>
      <View ref={anchor} testID="trigger" />
      <Popover.Content>
        <Text>Sort by date</Text>
      </Popover.Content>
    </Popover.Root>
  );
}

/** A pressable row with a tooltip on a number in it. */
function Row({ presses }: { readonly presses: number[] }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Order"
      onPress={() => presses.push(1)}
    >
      <Text>Order 12</Text>
      <Tooltip.Root>
        <Tooltip.Trigger testID="trigger">
          <Text>3 days</Text>
        </Tooltip.Trigger>
        <Tooltip.Content>Time to ship</Tooltip.Content>
      </Tooltip.Root>
    </Pressable>
  );
}

test('one tap outside an open tooltip closes it and presses what it landed on', () => {
  const presses: number[] = [];
  const others: number[] = [];
  render(
    <SilkProvider>
      <Row presses={presses} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Next"
        onPress={() => others.push(1)}
      />
    </SilkProvider>,
  );
  tapOwn(screen.getByTestId('trigger'));
  expect(tip()?.textContent).toBe('Time to ship');
  tap(screen.getByRole('button', { name: 'Next' }));
  expect(tip()).toBeNull();
  expect(others).toEqual([1]);
  // And on the row around its trigger, which presses the row.
  tapOwn(screen.getByTestId('trigger'));
  tap(screen.getByText('Order 12'));
  expect(tip()).toBeNull();
  expect(presses).toEqual([1]);
});

test('a tap on the trigger or the tooltip closes it, pressing nothing under them', () => {
  const presses: number[] = [];
  render(
    <SilkProvider>
      <Row presses={presses} />
    </SilkProvider>,
  );
  const trigger = screen.getByTestId('trigger');
  tapOwn(trigger);
  tapOwn(trigger);
  expect(tip()).toBeNull();
  tapOwn(trigger);
  tapOwn(tip()!);
  expect(tip()).toBeNull();
});

test('a popover still takes the tap outside it, which only closes it', () => {
  const presses: number[] = [];
  function Menu() {
    const [open, setOpen] = useState(true);
    return <SortMenu open={open} onOpenChange={setOpen} />;
  }
  render(
    <SilkProvider>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Next"
        onPress={() => presses.push(1)}
      />
      <Menu />
    </SilkProvider>,
  );
  expect(screen.getByText('Sort by date')).toBeTruthy();
  // The press lands on the Modal's catcher over the page.
  press(screen.getByRole('button', { name: 'Close' }));
  expect(screen.queryByText('Sort by date')).toBeNull();
  expect(presses).toEqual([]);
});

test("in a dialog it draws in the dialog's window, and back closes it before the dialog", () => {
  // Shown at once: react-native-web's Modal hears Escape once its fade-in ends.
  setPrefersReducedMotion(true);
  const closes: number[] = [];
  render(
    <SilkProvider>
      <BaseDialog.Root open onOpenChange={() => closes.push(1)}>
        <BaseDialog.Content>
          <BaseDialog.Title>Shipping</BaseDialog.Title>
          <Tooltip.Root defaultOpen>
            <Tooltip.Trigger>
              <Text>3 days</Text>
            </Tooltip.Trigger>
            <Tooltip.Content>Time to ship</Tooltip.Content>
          </Tooltip.Root>
        </BaseDialog.Content>
      </BaseDialog.Root>
    </SilkProvider>,
  );
  expect(document.querySelector('[aria-modal="true"]')!.contains(tip())).toBe(true);
  // react-native-web's Modal asks to close on Escape, as Android's back does.
  const escape = () => {
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    fireEvent.keyUp(document.activeElement ?? document.body, { key: 'Escape' });
  };
  escape();
  expect(tip()).toBeNull();
  expect(closes).toEqual([]);
  escape();
  expect(closes).toEqual([1]);
});

test("Android's back closes the tooltip first, and is left to the app once it has", () => {
  const handlers: (() => boolean | null | undefined)[] = [];
  rs.spyOn(BackHandler, 'addEventListener').mockImplementation((_, handler) => {
    handlers.push(handler);
    return { remove: () => handlers.splice(handlers.indexOf(handler), 1) };
  });
  render(
    <SilkProvider>
      <Row presses={[]} />
    </SilkProvider>,
  );
  tapOwn(screen.getByTestId('trigger'));
  expect(handlers).toHaveLength(1);
  let handled: boolean | null | undefined;
  act(() => {
    handled = handlers[0]!();
  });
  expect(handled).toBe(true);
  expect(tip()).toBeNull();
  expect(handlers).toHaveLength(0);
});

test('back closes a tooltip its owner keeps open once, then goes on to the dialog', () => {
  setPrefersReducedMotion(true);
  const closes: number[] = [];
  render(
    <SilkProvider>
      <BaseDialog.Root open onOpenChange={() => closes.push(1)}>
        <BaseDialog.Content>
          <BaseDialog.Title>Shipping</BaseDialog.Title>
          <Tooltip.Root open>
            <Tooltip.Trigger>
              <Text>3 days</Text>
            </Tooltip.Trigger>
            <Tooltip.Content>Time to ship</Tooltip.Content>
          </Tooltip.Root>
        </BaseDialog.Content>
      </BaseDialog.Root>
    </SilkProvider>,
  );
  const escape = () => {
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    fireEvent.keyUp(document.activeElement ?? document.body, { key: 'Escape' });
  };
  escape();
  expect(tip()).not.toBeNull();
  expect(closes).toEqual([]);
  escape();
  expect(closes).toEqual([1]);
});

test('back asks a kept-open layer again once another has opened over it and closed', async () => {
  const { createWindowHost } = await import('./floatingHost.js');
  const windowHost = createWindowHost();
  const asked: string[] = [];
  const layer = (id: string) => ({
    element: null,
    anchor: { current: null },
    surface: { current: null },
    onDismiss: () => asked.push(id),
  });
  windowHost.show('kept', layer('kept'));
  expect(windowHost.dismissTop()).toBe(true);
  expect(windowHost.dismissTop()).toBe(false);
  // Another opens over it and closes, by a tap, without back.
  windowHost.show('over', layer('over'));
  windowHost.hide('over');
  expect(windowHost.dismissTop()).toBe(true);
  expect(asked).toEqual(['kept', 'kept']);
});

/** Which views are a layer's surface and its window host's overlay. */
interface LayerParts {
  readonly surface: (element: HTMLElement) => boolean;
  readonly host: (element: HTMLElement) => boolean;
}

/** A tooltip's: its surface holds it, and the host's overlay holds its surface. */
const tooltipParts: LayerParts = {
  surface: (element) => !!element.querySelector(':scope > [role="tooltip"]'),
  host: (element) => !!element.querySelector(':scope > * > [role="tooltip"]'),
};

/**
 * Lays views out as on a device, for a test of where a layer goes: the
 * trigger, the window host's overlay and the layer's surface at the boxes
 * given, and `room`, where it returns one, for any other view.
 */
async function laidOut(
  boxes: { readonly trigger: DOMRect; readonly host: DOMRect; readonly surface: DOMRect },
  room: (element: HTMLElement) => DOMRect | undefined = () => undefined,
  { surface, host }: LayerParts = tooltipParts,
) {
  const rect = HTMLElement.prototype.getBoundingClientRect;
  HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    if (this.dataset.testid === 'trigger') return boxes.trigger;
    if (host(this)) return boxes.host;
    return room(this) ?? rect.call(this);
  };
  // react-native-web's onLayout reads a view's size from these.
  const sizes = { offsetWidth: boxes.surface.width, offsetHeight: boxes.surface.height };
  const jsdomSizes = Object.keys(sizes).map(
    (name) => [name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)!] as const,
  );
  for (const [name, value] of Object.entries(sizes)) {
    Object.defineProperty(HTMLElement.prototype, name, {
      configurable: true,
      get(this: HTMLElement) {
        return surface(this) ? value : 0;
      },
    });
  }
  try {
    for (let pass = 0; pass < 3; pass++) {
      await act(async () => {
        resizeObserved();
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    }
  } finally {
    HTMLElement.prototype.getBoundingClientRect = rect;
    for (const [name, size] of jsdomSizes) Object.defineProperty(HTMLElement.prototype, name, size);
  }
}

const placed = () => tip()!.parentElement!.style;

test('low in the window it opens above, placed in the window wherever the host lies', async () => {
  render(
    <SilkProvider>
      <Row presses={[]} />
    </SilkProvider>,
  );
  tapOwn(screen.getByTestId('trigger'));
  // As Android lays the host out: an empty box where the app's views end.
  const host = new DOMRect(0, window.innerHeight, window.innerWidth, 0);
  await laidOut({
    trigger: new DOMRect(50, window.innerHeight - 60, 60, 20),
    host,
    surface: new DOMRect(0, 0, 200, 100),
  });
  // Above the trigger, by the offset, in the host's own coordinates.
  const above = window.innerHeight - 60 - 4 - 100;
  expect(placed().top).toBe(`${above - host.y}px`);
});

/** Opens a tooltip in a dialog; what it returns opens or closes the dialog. */
function openTooltipInDialog() {
  setPrefersReducedMotion(true);
  let setOpen: (open: boolean) => void = () => {};
  function Shipping() {
    const [open, set] = useState(true);
    setOpen = set;
    return (
      <BaseDialog.Root open={open} onOpenChange={set}>
        <BaseDialog.Content>
          <BaseDialog.Title>Shipping</BaseDialog.Title>
          <Row presses={[]} />
        </BaseDialog.Content>
      </BaseDialog.Root>
    );
  }
  render(
    <SilkProvider>
      <Shipping />
    </SilkProvider>,
  );
  tapOwn(screen.getByTestId('trigger'));
  return (open: boolean) => act(() => setOpen(open));
}

/**
 * For `laidOut`: the dialog's window at `box`. It is the view around the
 * window's host, which holds the host's overlay, which holds the surface.
 */
const dialogWindowAt = (box: DOMRect) => (element: HTMLElement) =>
  element.querySelector(':scope > * > * > * > [role="tooltip"]') ? box : undefined;

/** Lays views out as `laidOut` does, but the dialog's window answers no measure. */
async function laidOutUnmeasured(
  boxes: Parameters<typeof laidOut>[0],
  room: ReturnType<typeof dialogWindowAt>,
) {
  const { measureInWindow } = UIManager;
  UIManager.measureInWindow = (node, callback) => {
    if (!room(node as unknown as HTMLElement)) measureInWindow(node, callback);
  };
  try {
    await laidOut(boxes, room);
  } finally {
    UIManager.measureInWindow = measureInWindow;
  }
}

test("in a dialog it is placed in the dialog's window, not the app's", async () => {
  // A Modal's window shorter than the app's. Measured inside the Modal, its corner is (0, 0);
  // here it is 30px down only to check that the anchor is moved into the window's coordinates.
  openTooltipInDialog();
  const room = dialogWindowAt(new DOMRect(0, 30, window.innerWidth, 150));
  await laidOut(
    {
      trigger: new DOMRect(50, 80, 60, 20),
      host: new DOMRect(0, 30, window.innerWidth, 0),
      surface: new DOMRect(0, 0, 200, 100),
    },
    room,
  );
  // Fits neither side: below, the roomier, shrunk to the dialog's window.
  expect(placed().top).toBe(`${50 + 20 + 4}px`);
  expect(placed().maxHeight).toBe(`${150 - (50 + 20) - 4 - 8}px`);
});

test("in a dialog it stays unplaced until the dialog's window is measured", async () => {
  openTooltipInDialog();
  const room = dialogWindowAt(new DOMRect(0, 0, window.innerWidth, 150));
  const boxes = {
    trigger: new DOMRect(50, 50, 60, 20),
    host: new DOMRect(0, 0, window.innerWidth, 0),
    surface: new DOMRect(0, 0, 200, 100),
  };
  await laidOutUnmeasured(boxes, room);
  expect(placed().top).toBe('');
  await laidOut(boxes, room);
  expect(placed().top).toBe(`${50 + 20 + 4}px`);
});

test('in a dialog opened again it waits for the window to be measured again', async () => {
  const setOpen = openTooltipInDialog();
  const room = dialogWindowAt(new DOMRect(0, 0, window.innerWidth, 150));
  const boxes = {
    trigger: new DOMRect(50, 50, 60, 20),
    host: new DOMRect(0, 0, window.innerWidth, 0),
    surface: new DOMRect(0, 0, 200, 100),
  };
  await laidOut(boxes, room);
  expect(placed().top).toBe(`${50 + 20 + 4}px`);
  setOpen(false);
  setOpen(true);
  tapOwn(screen.getByTestId('trigger'));
  await laidOutUnmeasured(boxes, room);
  expect(placed().top).toBe('');
});

test("in a dialog it moves with its trigger as the dialog's window is laid out anew", async () => {
  const surface = new DOMRect(0, 0, 200, 100);
  const host = new DOMRect(0, 0, window.innerWidth, 0);
  const at = (room: DOMRect, trigger: DOMRect) =>
    laidOut({ trigger, host, surface }, dialogWindowAt(room));
  openTooltipInDialog();
  await at(new DOMRect(0, 0, window.innerWidth, 150), new DOMRect(50, 50, 60, 20));
  expect(placed().top).toBe(`${50 + 20 + 4}px`);
  // Laid out anew: the window is taller, and the trigger lower.
  await at(new DOMRect(0, 0, window.innerWidth, 300), new DOMRect(50, 100, 60, 20));
  expect(placed().top).toBe(`${100 + 20 + 4}px`);
});

test("a popover is placed in its Modal's window, from the window host's overlay", async () => {
  render(
    <SilkProvider>
      <SortMenu open onOpenChange={() => {}} />
    </SilkProvider>,
  );
  // In the Modal's window: the press catcher, the surface, then the host's overlay.
  const catcher = screen.getByRole('button', { name: 'Close' });
  const surface = catcher.nextElementSibling as HTMLElement;
  const popover: LayerParts = {
    surface: (element) => element === surface,
    host: (element) => element === catcher.parentElement!.lastElementChild,
  };
  await laidOut(
    {
      trigger: new DOMRect(250, 50, 60, 20),
      // 7px right and 10px down only to check that the surface is placed from it.
      host: new DOMRect(7, 10, window.innerWidth, 0),
      surface: new DOMRect(0, 0, 200, 100),
    },
    (element) =>
      element === catcher.parentElement!.parentElement
        ? new DOMRect(0, 0, window.innerWidth, 300)
        : undefined,
    popover,
  );
  expect(surface.style.top).toBe(`${50 + 20 + 4 - 10}px`);
  // Centered under the trigger: 250 + 60 / 2 - 200 / 2.
  expect(surface.style.left).toBe(`${180 - 7}px`);
});

test("a popover's Modal starts where the app's window does", () => {
  popoverModals.length = 0;
  render(
    <SilkProvider>
      <SortMenu open onOpenChange={() => {}} />
    </SilkProvider>,
  );
  expect(popoverModals.at(-1)).toStrictEqual({
    statusBarTranslucent: undefined,
    navigationBarTranslucent: undefined,
  });
});

test("in a dialog a popover's Modal starts where the dialog's window does, under the status bar", () => {
  setPrefersReducedMotion(true);
  popoverModals.length = 0;
  render(
    <SilkProvider>
      <BaseDialog.Root open onOpenChange={() => {}}>
        <BaseDialog.Content>
          <BaseDialog.Title>Sort</BaseDialog.Title>
          <SortMenu open onOpenChange={() => {}} />
        </BaseDialog.Content>
      </BaseDialog.Root>
    </SilkProvider>,
  );
  expect(popoverModals.at(-1)).toStrictEqual({
    statusBarTranslucent: true,
    navigationBarTranslucent: undefined,
  });
});

test('under a ThemeProvider alone, its tooltips open in the root host', () => {
  render(
    <ThemeProvider>
      <Row presses={[]} />
    </ThemeProvider>,
  );
  tapOwn(screen.getByTestId('trigger'));
  expect(tip()?.textContent).toBe('Time to ship');
});

test('what its content throws is caught around where it opened', () => {
  // React reports the caught error; this test expects it.
  rs.spyOn(console, 'error').mockImplementation(() => {});
  class Boundary extends Component<{ readonly children: ReactNode }, { readonly caught: boolean }> {
    override state = { caught: false };
    static getDerivedStateFromError() {
      return { caught: true };
    }
    override render() {
      return this.state.caught ? <Text>Caught</Text> : this.props.children;
    }
  }
  function Broken(): JSX.Element {
    throw new Error('no ship date');
  }
  render(
    <SilkProvider>
      <Boundary>
        <Tooltip.Root defaultOpen>
          <Tooltip.Trigger>
            <Text>3 days</Text>
          </Tooltip.Trigger>
          <Tooltip.Content>
            <Broken />
          </Tooltip.Content>
        </Tooltip.Root>
      </Boundary>
    </SilkProvider>,
  );
  expect(screen.getByText('Caught')).toBeTruthy();
  expect(tip()).toBeNull();
});

test('a press on the trigger that turns into a scroll closes it', () => {
  render(
    <SilkProvider>
      <Row presses={[]} />
    </SilkProvider>,
  );
  const trigger = screen.getByTestId('trigger');
  tapOwn(trigger);
  const { left, top } = trigger.getBoundingClientRect();
  const touch = { identifier: 0, target: trigger, pageX: left, pageY: top, force: 1 };
  fireEvent.touchStart(trigger, { touches: [touch], changedTouches: [touch] });
  // The list around it takes the touch over as it scrolls.
  fireEvent.touchCancel(trigger, { touches: [], changedTouches: [touch] });
  expect(tip()).toBeNull();
});

test('a nested theme draws its tooltips in that theme, in the host at the root', () => {
  const dark = createTheme({ colorScheme: 'dark' });
  const shown = (
    <Tooltip.Root defaultOpen>
      <Tooltip.Trigger>
        <Text>3 days</Text>
      </Tooltip.Trigger>
      <Tooltip.Content>Time to ship</Tooltip.Content>
    </Tooltip.Root>
  );
  const background = (ui: JSX.Element) => {
    const { unmount } = render(ui);
    const color = tip()!.style.backgroundColor;
    unmount();
    return color;
  };
  const nested = background(
    <SilkProvider>
      <SilkProvider theme={dark}>{shown}</SilkProvider>
    </SilkProvider>,
  );
  expect(nested).toBe(background(<SilkProvider theme={dark}>{shown}</SilkProvider>));
  expect(nested).not.toBe(background(<SilkProvider>{shown}</SilkProvider>));
});
