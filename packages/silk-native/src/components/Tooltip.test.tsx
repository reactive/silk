import { expect, rs, test } from '@rstest/core';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { type ComponentRef, type RefObject, useRef } from 'react';
import { Text as RNText, type View } from 'react-native';
import { SilkProvider } from '../theme/SilkProvider.js';
import { Field } from './Field.js';
import { Pressable } from './Pressable.js';
import { Switch } from './Switch.js';
import { Text } from './Text.js';
import { Tooltip } from './Tooltip.js';

/** Lets Radix register its outside-press listener, which it defers a tick. */
const tick = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));

function Harness({ onOpenChange }: { readonly onOpenChange?: (open: boolean) => void }) {
  return (
    <SilkProvider>
      <Tooltip.Root delayDuration={300} onOpenChange={onOpenChange}>
        <Tooltip.Trigger testID="trigger">
          <Switch accessibilityLabel="Hints" disabled checked={false} />
        </Tooltip.Trigger>
        <Tooltip.Content>Only in Explore</Tooltip.Content>
      </Tooltip.Root>
      <Pressable accessibilityRole="button" accessibilityLabel="Elsewhere" />
    </SilkProvider>
  );
}

/** A press through react-native-web's responder system, which listens for mouse events. */
function click(element: HTMLElement) {
  fireEvent.mouseDown(element, { button: 0, buttons: 1 });
  fireEvent.mouseUp(element, { button: 0 });
  fireEvent.click(element);
}

/** Focuses `element` as the keyboard does: the browser matches :focus-visible (jsdom never does). */
function tabTo(element: HTMLElement) {
  element.matches = (selector: string) =>
    selector === ':focus-visible' || Element.prototype.matches.call(element, selector);
  act(() => element.focus());
}

const tip = () => screen.queryByRole('tooltip');

test('a mouse resting on the trigger opens it after the delay, and leaving closes it', () => {
  rs.useFakeTimers();
  try {
    const changes: boolean[] = [];
    render(<Harness onOpenChange={(open) => changes.push(open)} />);
    const trigger = screen.getByTestId('trigger');
    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });
    act(() => rs.advanceTimersByTime(299));
    expect(tip()).toBeNull();
    act(() => rs.advanceTimersByTime(1));
    expect(tip()?.textContent).toBe('Only in Explore');
    // Moving onto the tooltip within the grace keeps it.
    fireEvent.pointerLeave(trigger, { pointerType: 'mouse' });
    fireEvent.pointerEnter(tip()!, { pointerType: 'mouse' });
    act(() => rs.advanceTimersByTime(500));
    expect(tip()).not.toBeNull();
    fireEvent.pointerLeave(tip()!, { pointerType: 'mouse' });
    act(() => rs.advanceTimersByTime(100));
    expect(tip()).toBeNull();
    expect(changes).toEqual([true, false]);
  } finally {
    rs.useRealTimers();
  }
});

test('a mouse passing over without resting opens nothing; a touch does not hover', () => {
  rs.useFakeTimers();
  try {
    render(<Harness />);
    const trigger = screen.getByTestId('trigger');
    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });
    fireEvent.pointerLeave(trigger, { pointerType: 'mouse' });
    fireEvent.pointerEnter(trigger, { pointerType: 'touch' });
    act(() => rs.advanceTimersByTime(1000));
    expect(tip()).toBeNull();
  } finally {
    rs.useRealTimers();
  }
});

test('a touch lifting off a tapped-open tooltip leaves it open', () => {
  rs.useFakeTimers();
  try {
    render(<Harness />);
    click(screen.getByRole('switch', { name: 'Hints' }));
    fireEvent.pointerEnter(tip()!, { pointerType: 'touch' });
    fireEvent.pointerLeave(tip()!, { pointerType: 'touch' });
    act(() => rs.advanceTimersByTime(500));
    expect(tip()).not.toBeNull();
  } finally {
    rs.useRealTimers();
  }
});

test('a press on a disabled control opens it, and a press outside closes it', async () => {
  render(<Harness />);
  const toggle = screen.getByRole('switch', { name: 'Hints' });
  click(toggle);
  expect(tip()?.textContent).toBe('Only in Explore');
  await tick();
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Elsewhere' }));
  expect(tip()).toBeNull();
});

test('an enabled control keeps its press', () => {
  const presses: number[] = [];
  render(
    <SilkProvider>
      <Tooltip.Root>
        <Tooltip.Trigger>
          <Pressable accessibilityRole="button" accessibilityLabel="Go" onPress={() => presses.push(1)} />
        </Tooltip.Trigger>
        <Tooltip.Content>Starts the game</Tooltip.Content>
      </Tooltip.Root>
    </SilkProvider>,
  );
  const go = screen.getByRole('button', { name: 'Go' });
  click(go);
  // A press focuses what it lands on, which isn't keyboard focus.
  act(() => go.focus());
  expect(presses).toEqual([1]);
  expect(tip()).toBeNull();
});

/** A row that opens an item, with a tooltip on a number in it. */
function Row({ presses }: { presses: number[] }) {
  return (
    <SilkProvider>
      <Pressable accessibilityRole="button" accessibilityLabel="Apple" onPress={() => presses.push(1)}>
        <Tooltip.Root>
          <Tooltip.Trigger>
            <Text>12%</Text>
          </Tooltip.Trigger>
          <Tooltip.Content>Share of this week's orders</Tooltip.Content>
        </Tooltip.Root>
      </Pressable>
    </SilkProvider>
  );
}

/** A finger's tap: the responder hears the touch end before the click lands. */
function tap(element: HTMLElement) {
  const touch = { identifier: 0, pageX: 0, pageY: 0, force: 1, target: element };
  fireEvent.pointerDown(element, { pointerType: 'touch', button: 0 });
  fireEvent.touchStart(element, { touches: [touch], changedTouches: [touch] });
  fireEvent.touchEnd(element, { touches: [], changedTouches: [touch] });
}

/** A tap and its click; answers whether nothing prevented the click's default (a link's). */
function tapClick(element: HTMLElement, init?: object) {
  tap(element);
  return fireEvent.click(element, init);
}

test('in a pressable row, a tap on the trigger opens it and presses nothing else', async () => {
  const presses: number[] = [];
  render(<Row presses={presses} />);
  tapClick(screen.getByText('12%'));
  expect(tip()?.textContent).toBe("Share of this week's orders");
  // A tap on the tooltip closes it once its click lands there, not at the touch's
  // end, so the click can't land on what was under it; and it presses nothing,
  // though React bubbles its click out of the portal to the row.
  tap(tip()!);
  expect(tip()).not.toBeNull();
  expect(presses).toEqual([]);
  fireEvent.click(tip()!);
  expect(tip()).toBeNull();
  expect(presses).toEqual([]);
  // A second tap on the trigger closes it, as on native.
  tapClick(screen.getByText('12%'));
  expect(tip()).not.toBeNull();
  tapClick(screen.getByText('12%'));
  expect(tip()).toBeNull();
  expect(presses).toEqual([]);
  // So does one whose press comes just after the last tap's click.
  tapClick(screen.getByText('12%'));
  tap(screen.getByText('12%'));
  await tick();
  fireEvent.click(screen.getByText('12%'));
  expect(tip()).toBeNull();
  expect(presses).toEqual([]);
  // The rest of the row keeps its press.
  click(screen.getByRole('button', { name: 'Apple' }));
  expect(presses).toEqual([1]);
});

test('in a pressable row, a click on the trigger with no tap before it presses the row', async () => {
  const presses: number[] = [];
  render(<Row presses={presses} />);
  // Assistive tech clicks what lies at the row's center, with no press before it.
  fireEvent.click(screen.getByText('12%'));
  expect(presses).toEqual([1]);
  // Nor after a touch that ended with no click: a scroll, which cancels it,
  // or a swipe, which the next press (here a right-click) ends.
  fireEvent.pointerDown(screen.getByText('12%'), { pointerType: 'touch', button: 0 });
  fireEvent.pointerCancel(screen.getByText('12%'));
  fireEvent.click(screen.getByText('12%'));
  fireEvent.pointerDown(screen.getByText('12%'), { pointerType: 'touch', button: 0 });
  fireEvent.pointerDown(screen.getByText('12%'), { pointerType: 'mouse', button: 2 });
  fireEvent.click(screen.getByText('12%'));
  expect(presses).toEqual([1, 1, 1]);
  // Nor after a tap whose click landed elsewhere (the finger moved off).
  fireEvent.pointerDown(screen.getByText('12%'), { pointerType: 'touch', button: 0 });
  fireEvent.click(document.body);
  await tick();
  fireEvent.click(screen.getByText('12%'));
  expect(presses).toEqual([1, 1, 1, 1]);
});

test("in a pressable row, a mouse's click on the trigger presses the row and one on the tooltip closes it", () => {
  const presses: number[] = [];
  render(<Row presses={presses} />);
  // A mouse opens the tooltip by resting on the trigger, so its click there presses the row.
  fireEvent.pointerDown(screen.getByText('12%'), { pointerType: 'mouse', button: 0 });
  click(screen.getByText('12%'));
  expect(presses).toEqual([1]);
  // A mouse's click on the tooltip closes it and presses nothing under it.
  fireEvent.pointerDown(tip()!, { pointerType: 'mouse', button: 0 });
  click(tip()!);
  expect(tip()).toBeNull();
  expect(presses).toEqual([1]);
});

/** A mouse dragging across the tooltip's text, which selects it, and its click. */
function selectTextOf(element: HTMLElement) {
  fireEvent.pointerDown(element, { pointerType: 'mouse', button: 0 });
  document.getSelection()?.selectAllChildren(element);
  click(element);
}

test("a mouse's click that selected the tooltip's text keeps it", () => {
  const presses: number[] = [];
  render(<Row presses={presses} />);
  fireEvent.pointerDown(screen.getByText('12%'), { pointerType: 'mouse', button: 0 });
  click(screen.getByText('12%'));
  selectTextOf(tip()!);
  expect(tip()).not.toBeNull();
  document.getSelection()?.removeAllRanges();
});

test('in a link, a press on the trigger opens it and follows no link but its own', () => {
  const follows: number[] = [];
  render(
    <SilkProvider>
      <RNText href="/orders/apple" onPress={() => follows.push(1)}>
        Apple{' '}
        <Tooltip.Root>
          <Tooltip.Trigger>
            <Text>12%</Text> <RNText href="/help/shares">how?</RNText>
          </Tooltip.Trigger>
          <Tooltip.Content>Share of this week's orders</Tooltip.Content>
        </Tooltip.Root>
      </RNText>
    </SilkProvider>,
  );
  // False: the browser follows no href.
  expect(tapClick(screen.getByText('12%'))).toBe(false);
  expect(tip()).not.toBeNull();
  expect(follows).toEqual([]);
  // A link inside the trigger still goes where it says, and one with a modifier key opens the link around it elsewhere.
  expect(tapClick(screen.getByText('how?'))).toBe(true);
  for (const key of ['metaKey', 'ctrlKey', 'shiftKey', 'altKey']) {
    expect(tapClick(screen.getByText('12%'), { [key]: true })).toBe(true);
  }
  expect(follows).toEqual([]);
});

test("an enabled field's label keeps its press, and a disabled one's opens it", async () => {
  const field = (disabled: boolean) => (
    <SilkProvider>
      <Tooltip.Root>
        <Tooltip.Trigger>
          <Field.Root orientation="horizontal" disabled={disabled}>
            <Switch />
            <Field.Label>Warn of traps</Field.Label>
          </Field.Root>
        </Tooltip.Trigger>
        <Tooltip.Content>Draws a trap before you fall into it</Tooltip.Content>
      </Tooltip.Root>
    </SilkProvider>
  );
  const { rerender } = render(field(false));
  click(screen.getByText('Warn of traps'));
  await waitFor(() => expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true'));
  expect(tip()).toBeNull();
  rerender(field(true));
  click(screen.getByText('Warn of traps'));
  expect(tip()).not.toBeNull();
});

test('keyboard focus opens it without taking focus, and Escape or leaving closes it', () => {
  render(
    <SilkProvider>
      <Tooltip.Root>
        <Tooltip.Trigger>
          <Pressable accessibilityRole="button" accessibilityLabel="Go" />
        </Tooltip.Trigger>
        <Tooltip.Content>Starts the game</Tooltip.Content>
      </Tooltip.Root>
      <Pressable accessibilityRole="button" accessibilityLabel="Next" />
    </SilkProvider>,
  );
  const go = screen.getByRole('button', { name: 'Go' });
  tabTo(go);
  expect(tip()?.textContent).toBe('Starts the game');
  expect(document.activeElement).toBe(go);
  fireEvent.keyDown(go, { key: 'Escape' });
  expect(tip()).toBeNull();
  act(() => go.blur());
  tabTo(go);
  expect(tip()).not.toBeNull();
  tabTo(screen.getByRole('button', { name: 'Next' }));
  expect(tip()).toBeNull();
});

test('focus that is not from the keyboard does not open it; focus moving inside keeps it open', () => {
  const changes: boolean[] = [];
  render(
    <SilkProvider>
      <Tooltip.Root onOpenChange={(open) => changes.push(open)}>
        <Tooltip.Trigger>
          <Pressable accessibilityRole="button" accessibilityLabel="One" />
          <Pressable accessibilityRole="button" accessibilityLabel="Two" />
        </Tooltip.Trigger>
        <Tooltip.Content>{2}</Tooltip.Content>
      </Tooltip.Root>
      <Pressable accessibilityRole="button" accessibilityLabel="Next" />
    </SilkProvider>,
  );
  const one = screen.getByRole('button', { name: 'One' });
  act(() => one.focus());
  expect(tip()).toBeNull();
  act(() => one.blur());
  tabTo(one);
  expect(tip()?.textContent).toBe('2');
  tabTo(screen.getByRole('button', { name: 'Two' }));
  expect(tip()).not.toBeNull();
  expect(changes).toEqual([true]);
  tabTo(screen.getByRole('button', { name: 'Next' }));
  expect(changes).toEqual([true, false]);
});

test('controlled, it shows what it is told and asks to change', () => {
  const asks: boolean[] = [];
  render(
    <SilkProvider>
      <Tooltip.Root open onOpenChange={(open) => asks.push(open)}>
        <Tooltip.Trigger>
          <Pressable accessibilityRole="button" accessibilityLabel="Go" />
        </Tooltip.Trigger>
        <Tooltip.Content>
          <Switch accessibilityLabel="Inside" checked={false} />
        </Tooltip.Content>
      </Tooltip.Root>
    </SilkProvider>,
  );
  expect(screen.getByRole('switch', { name: 'Inside' })).toBeTruthy();
  fireEvent.keyDown(document.body, { key: 'Escape' });
  expect(asks).toEqual([false]);
  expect(tip()).not.toBeNull();
});

test('with an anchor and no trigger, it opens beside the anchor by `open` alone', () => {
  const asks: boolean[] = [];
  function Row() {
    const row = useRef<ComponentRef<typeof View>>(null);
    return (
      <>
        <Pressable ref={row} accessibilityRole="button" accessibilityLabel="Order 12" />
        <Tooltip.Root open anchor={row} onOpenChange={(open) => asks.push(open)}>
          <Tooltip.Content>Ships in 3 days</Tooltip.Content>
        </Tooltip.Root>
      </>
    );
  }
  render(
    <SilkProvider>
      <Row />
    </SilkProvider>,
  );
  expect(tip()?.textContent).toBe('Ships in 3 days');
  // A press on its anchor is the anchor's own, not one outside.
  click(screen.getByRole('button', { name: 'Order 12' }));
  expect(asks).toEqual([]);
  fireEvent.keyDown(document.body, { key: 'Escape' });
  expect(asks).toEqual([false]);
});

test("a trigger beside an anchor leaves the anchor's ref to its owner", () => {
  let row: RefObject<ComponentRef<typeof View> | null> | undefined;
  function Row() {
    row = useRef<ComponentRef<typeof View>>(null);
    return (
      <>
        <Pressable ref={row} accessibilityRole="button" accessibilityLabel="Order 12" />
        <Tooltip.Root anchor={row}>
          <Tooltip.Trigger testID="trigger">
            <Text>3 days</Text>
          </Tooltip.Trigger>
          <Tooltip.Content>Ships in 3 days</Tooltip.Content>
        </Tooltip.Root>
      </>
    );
  }
  render(
    <SilkProvider>
      <Row />
    </SilkProvider>,
  );
  expect(row?.current).toBe(screen.getByRole('button', { name: 'Order 12' }));
});

test('a press on a part inside that takes no focus keeps it open, however long it is held', () => {
  rs.useFakeTimers();
  try {
    render(
      <SilkProvider>
        <Tooltip.Root>
          <Tooltip.Trigger testID="trigger">
            <Pressable accessibilityRole="button" accessibilityLabel="Go" />
          </Tooltip.Trigger>
          <Tooltip.Content>Starts the game</Tooltip.Content>
        </Tooltip.Root>
        <Pressable accessibilityRole="button" accessibilityLabel="Outside" />
      </SilkProvider>,
    );
    const go = screen.getByRole('button', { name: 'Go' });
    tabTo(go);
    expect(tip()).not.toBeNull();
    // The press's mousedown takes focus off the control, to nothing or to a
    // focusable box outside; its click comes later.
    fireEvent.pointerDown(screen.getByTestId('trigger'), { pointerType: 'mouse', button: 0 });
    act(() => go.blur());
    tabTo(screen.getByRole('button', { name: 'Outside' }));
    act(() => rs.advanceTimersByTime(500));
    fireEvent.click(screen.getByTestId('trigger'));
    expect(tip()).not.toBeNull();
    // Focus going to nothing with no press closes it.
    tabTo(go);
    act(() => go.blur());
    expect(tip()).toBeNull();
  } finally {
    rs.useRealTimers();
  }
});

test('a press on the tooltip keeps it open as focus leaves the trigger, until its click', () => {
  render(
    <SilkProvider>
      <Tooltip.Root>
        <Tooltip.Trigger>
          <Pressable accessibilityRole="button" accessibilityLabel="Go" />
        </Tooltip.Trigger>
        <Tooltip.Content>Starts the game</Tooltip.Content>
      </Tooltip.Root>
    </SilkProvider>,
  );
  const go = screen.getByRole('button', { name: 'Go' });
  tabTo(go);
  expect(tip()).not.toBeNull();
  // Its mousedown takes focus off the control to nothing; its click (here
  // ending a text selection, which keeps it) comes later.
  fireEvent.pointerDown(tip()!, { pointerType: 'mouse', button: 0 });
  act(() => go.blur());
  document.getSelection()?.selectAllChildren(tip()!);
  click(tip()!);
  document.getSelection()?.removeAllRanges();
  expect(tip()).not.toBeNull();
  // A tap's mousedown does the same as the finger lifts; its click then closes it.
  act(() => go.focus());
  tap(tip()!);
  act(() => go.blur());
  expect(tip()).not.toBeNull();
  fireEvent.click(tip()!);
  expect(tip()).toBeNull();
});

test('focus a press moved into the tooltip goes back to the control inside the trigger as it closes', () => {
  render(
    <SilkProvider>
      <Tooltip.Root>
        <Tooltip.Trigger>
          <Pressable accessibilityRole="button" accessibilityLabel="Go" />
        </Tooltip.Trigger>
        <Tooltip.Content>Starts the game</Tooltip.Content>
      </Tooltip.Root>
    </SilkProvider>,
  );
  const go = screen.getByRole('button', { name: 'Go' });
  tabTo(go);
  // A mouse's press on the tooltip focuses its layer.
  const layer = tip()!.closest<HTMLElement>('[tabindex]')!;
  act(() => layer.focus());
  fireEvent.keyDown(layer, { key: 'Escape' });
  expect(tip()).toBeNull();
  expect(document.activeElement).toBe(go);
});

test('one tooltip shows at a time', () => {
  render(
    <SilkProvider>
      <Tooltip.Root>
        <Tooltip.Trigger>
          <Text>12%</Text>
        </Tooltip.Trigger>
        <Tooltip.Content>Share of orders</Tooltip.Content>
      </Tooltip.Root>
      <Tooltip.Root>
        <Tooltip.Trigger>
          <Text>3 days</Text>
        </Tooltip.Trigger>
        <Tooltip.Content>Time to ship</Tooltip.Content>
      </Tooltip.Root>
    </SilkProvider>,
  );
  tapClick(screen.getByText('12%'));
  tapClick(screen.getByText('3 days'));
  expect(screen.getAllByRole('tooltip').map((t) => t.textContent)).toEqual(['Time to ship']);
});

test('a controlled owner that keeps it open is asked again on the next close', () => {
  const asks: boolean[] = [];
  render(
    <SilkProvider>
      <Tooltip.Root open onOpenChange={(open) => asks.push(open)}>
        <Tooltip.Trigger>
          <Pressable accessibilityRole="button" accessibilityLabel="Go" />
        </Tooltip.Trigger>
        <Tooltip.Content>Starts the game</Tooltip.Content>
      </Tooltip.Root>
    </SilkProvider>,
  );
  fireEvent.keyDown(document.body, { key: 'Escape' });
  return new Promise<void>((resolve) => {
    setTimeout(() => {
      fireEvent.keyDown(document.body, { key: 'Escape' });
      expect(asks).toEqual([false, false]);
      resolve();
    });
  });
});

test('a press that went down inside and came up outside ends there', () => {
  render(
    <SilkProvider>
      <Tooltip.Root>
        <Tooltip.Trigger testID="trigger">
          <Pressable accessibilityRole="button" accessibilityLabel="Go" />
        </Tooltip.Trigger>
        <Tooltip.Content>Starts the game</Tooltip.Content>
      </Tooltip.Root>
    </SilkProvider>,
  );
  const go = screen.getByRole('button', { name: 'Go' });
  fireEvent.pointerDown(screen.getByTestId('trigger'), { button: 0 });
  // Released off the trigger: the click lands on what holds both.
  fireEvent.click(document.body);
  tabTo(go);
  expect(tip()).not.toBeNull();
  act(() => go.blur());
  expect(tip()).toBeNull();
});

test('two closes in one event ask the owner once', () => {
  const asks: boolean[] = [];
  render(
    <SilkProvider>
      <Tooltip.Root defaultOpen onOpenChange={(open) => asks.push(open)}>
        <Tooltip.Trigger>
          <Pressable accessibilityRole="button" accessibilityLabel="Go" />
        </Tooltip.Trigger>
        <Tooltip.Content>Starts the game</Tooltip.Content>
      </Tooltip.Root>
      <Pressable accessibilityRole="button" accessibilityLabel="Next" />
    </SilkProvider>,
  );
  tabTo(screen.getByRole('button', { name: 'Go' }));
  // Focus leaving the trigger for outside: the trigger's blur and the layer both close it.
  tabTo(screen.getByRole('button', { name: 'Next' }));
  expect(asks).toEqual([false]);
});

test('a press that ends without a click (a context menu) holds it no longer', () => {
  render(
    <SilkProvider>
      <Tooltip.Root>
        <Tooltip.Trigger testID="trigger">
          <Pressable accessibilityRole="button" accessibilityLabel="Go" />
        </Tooltip.Trigger>
        <Tooltip.Content>Starts the game</Tooltip.Content>
      </Tooltip.Root>
    </SilkProvider>,
  );
  const go = screen.getByRole('button', { name: 'Go' });
  tabTo(go);
  fireEvent.pointerDown(screen.getByTestId('trigger'), { button: 0 });
  fireEvent.contextMenu(screen.getByTestId('trigger'));
  act(() => go.blur());
  expect(tip()).toBeNull();
});

test('a tap that ends with no click (a swipe) holds it no longer than the next press', async () => {
  render(
    <SilkProvider>
      <Tooltip.Root>
        <Tooltip.Trigger>
          <Text>12%</Text>
        </Tooltip.Trigger>
        <Tooltip.Content>Share of this week's orders</Tooltip.Content>
      </Tooltip.Root>
      <Pressable accessibilityRole="button" accessibilityLabel="Elsewhere" />
    </SilkProvider>,
  );
  tap(screen.getByText('12%'));
  expect(tip()).not.toBeNull();
  await tick();
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Elsewhere' }));
  expect(tip()).toBeNull();
});

test('a trigger unmounted mid-press holds it no longer', () => {
  function Toggle({ shown }: { readonly shown: boolean }) {
    return (
      <SilkProvider>
        <Tooltip.Root defaultOpen>
          {shown ? (
            <Tooltip.Trigger testID="trigger">
              <Pressable accessibilityRole="button" accessibilityLabel="Go" />
            </Tooltip.Trigger>
          ) : null}
          <Tooltip.Content>Starts the game</Tooltip.Content>
        </Tooltip.Root>
      </SilkProvider>
    );
  }
  const { rerender } = render(<Toggle shown />);
  fireEvent.pointerDown(screen.getByTestId('trigger'), { button: 0 });
  rerender(<Toggle shown={false} />);
  fireEvent.keyDown(document.body, { key: 'Escape' });
  expect(tip()).toBeNull();
});

test('a Provider sets the delay of the tooltips inside it', () => {
  rs.useFakeTimers();
  try {
    render(
      <SilkProvider>
        <Tooltip.Provider delayDuration={50}>
          <Tooltip.Root>
            <Tooltip.Trigger testID="trigger">
              <Pressable accessibilityRole="button" accessibilityLabel="Go" />
            </Tooltip.Trigger>
            <Tooltip.Content>Starts the game</Tooltip.Content>
          </Tooltip.Root>
        </Tooltip.Provider>
      </SilkProvider>,
    );
    fireEvent.pointerEnter(screen.getByTestId('trigger'), { pointerType: 'mouse' });
    act(() => rs.advanceTimersByTime(50));
    expect(tip()).not.toBeNull();
  } finally {
    rs.useRealTimers();
  }
});
