/**
 * Lists that rearrange: measure items by key before a change, then glide
 * each from where it was to where it is (FLIP, translate only), on the web
 * (adapted from the motion code of data-client's website).
 */
import type { MotionRecord, Spring } from '@reactive/silk-core';
import type { MotionKey } from './types.js';
import {
  ancestors,
  arrive,
  destinationOf,
  glide,
  isCrossing,
  leave,
  measureOf,
  type MotionElement,
  type Point,
  type Position,
  stop,
  translateOf,
} from './webAnimations.js';
import { SUBPIXEL } from '../../motion/subpixel.js';

type Items = ReadonlyMap<MotionKey, MotionElement>;
export type Positions = ReadonlyMap<MotionKey, Position>;

/** The theme's motion a list plays: a spring for glides, durations for fades. */
export interface ListMotion {
  readonly glide: Spring;
  readonly arrive: MotionRecord;
  readonly leave: MotionRecord;
}

/**
 * Reads where `items` are, and how fast they move on screen, before a change
 * moves them. An item with no box (inside a hidden parent) has no place to
 * glide from, so it's left out.
 */
export function measure(items: Items): Positions {
  const positions = new Map<MotionKey, Position>();
  const gliding = new Map<MotionElement, Point>();
  for (const [key, el] of items) {
    const position = measureOf(el);
    if (position.velocity.x || position.velocity.y) gliding.set(el, position.velocity);
    if (position.width || position.height) positions.set(key, position);
  }
  if (!gliding.size) return positions;
  // Like `at`, each speed is on screen, so an item keeps it even when the change moves it to
  // another carrier: `reorder` subtracts the new carrier's, as it does with offsets.
  for (const [key, position] of positions) {
    const velocity = { ...position.velocity };
    for (const up of ancestors(position.el)) {
      const carried = gliding.get(up);
      if (carried) velocity.x += carried.x;
      if (carried) velocity.y += carried.y;
    }
    positions.set(key, { ...position, velocity });
  }
  return positions;
}

/**
 * Glides each item from where `before` saw its key to where it is now, so an
 * item React put under another parent travels there too. An item inside
 * another that moves rides along and travels only the rest of the way. A key
 * `before` lacks fades in, and a key that left fades out where it was. With
 * `fades` off, both just appear and go. Items crossing the others are lifted
 * over them until they land.
 */
export function reorder(
  before: Positions,
  items: Items,
  motion: ListMotion,
  { fades }: { readonly fades: boolean },
): void {
  // read before `glide` restarts, and so puts down, the lifted glides
  const wereCrossing = new Set([...items.values()].filter(isCrossing));
  const listed = new Set(items.values());
  const moves = new Map<MotionElement, Move>();
  const arrivals: MotionElement[] = [];
  for (const [key, el] of items) {
    const was = before.get(key);
    if (was) moves.set(el, { velocity: was.velocity, was: was.at, at: restOf(el, listed) });
    else arrivals.push(el);
  }
  // every read is done: start the animations
  const planned = [...moves].map(([el, move]) => {
    const carrier = carrierOf(el, moves);
    const carried = carrier && moves.get(carrier)!;
    // a carried item travels, and keeps the speed, its carrier's glide doesn't give it
    const from = carried ? minus(offsetOf(move), offsetOf(carried)) : offsetOf(move);
    const velocity = carried ? minus(move.velocity, carried.velocity) : move.velocity;
    return { el, carrier, to: move.at, from, velocity, length: Math.hypot(from.x, from.y) };
  });
  const farthest = Math.max(0, ...planned.map(({ length }) => length));
  const lifts = new Map(
    planned.map(({ el, length }) => [
      el,
      // a crossing interrupted by another commit carries on lifted
      length > NUDGE &&
        (wereCrossing.has(el) || (length >= farthest / 2 && passesAnother(el, moves))),
    ]),
  );
  // A glide still headed where its item now rests runs on, unless it must lift now or its
  // carrier's glide restarts: this one moves against the carrier's, so it would jump.
  const keeps = new Map<MotionElement, boolean>();
  const keeping = (el: MotionElement, carrier: MotionElement | undefined): boolean => {
    let keep = keeps.get(el);
    if (keep !== undefined) return keep;
    const { at } = moves.get(el)!;
    keep =
      same(destinationOf(el), at) &&
      (!lifts.get(el) || wereCrossing.has(el)) &&
      (!carrier || keeping(carrier, carrierOf(carrier, moves)));
    keeps.set(el, keep);
    return keep;
  };
  for (const { el, carrier, to, from, velocity } of planned) {
    if (keeping(el, carrier)) continue;
    glide(el, motion.glide, from, velocity, { lifted: lifts.get(el)!, to });
  }
  for (const el of arrivals) stop(el);
  if (!fades) return;
  leave(
    [...before].filter(([key]) => !items.has(key)).map(([, position]) => position),
    motion.leave,
  );
  // an arrival holding an item that moves in shows at once, or its fade would hide that glide;
  // a walk up stops at an ancestor already added, whose own ancestors were added with it
  const ancestorsOfMoving = new Set<MotionElement>();
  for (const { el } of planned) {
    for (const up of ancestors(el)) {
      if (ancestorsOfMoving.has(up)) break;
      ancestorsOfMoving.add(up);
    }
  }
  for (const el of arrivals) if (!ancestorsOfMoving.has(el)) arrive(el, motion.arrive);
}

interface Move {
  readonly velocity: Point;
  readonly was: Point;
  readonly at: Point;
}

const minus = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
const same = (a: Point | undefined, b: Point) =>
  !!a && Math.abs(a.x - b.x) <= SUBPIXEL && Math.abs(a.y - b.y) <= SUBPIXEL;

/**
 * Where layout puts `el`, without the glides in flight: its place on screen
 * less its own glide's offset and those of the items of this list it's
 * inside. Reading them, not stopping the glides to measure, lets a glide
 * whose destination stayed run on.
 */
function restOf(el: MotionElement, listed: ReadonlySet<MotionElement>): Point {
  let { at } = measureOf(el);
  for (const up of [el, ...ancestors(el)]) if (listed.has(up)) at = minus(at, translateOf(up));
  return at;
}
const offsetOf = ({ was, at }: Move): Point => minus(was, at);

/** px: a move this short crosses nothing */
const NUDGE = 1;

/** Whether `el` changed sides with another item that stayed, not only slid into a gap */
function passesAnother(el: MotionElement, moves: ReadonlyMap<MotionElement, Move>) {
  const { was, at } = moves.get(el)!;
  for (const [other, them] of moves) {
    if (other === el) continue;
    const swapped = (['x', 'y'] as const).some((axis) => {
      const before = side(was[axis] - them.was[axis]);
      const after = side(at[axis] - them.at[axis]);
      return before && after && before !== after;
    });
    // checked last: the DOM calls cost the most
    if (swapped && !other.contains(el) && !el.contains(other)) return true;
  }
  return false;
}
const side = (d: number) => (Math.abs(d) <= NUDGE ? 0 : Math.sign(d));

/** The nearest moving item `el` is inside, if any */
function carrierOf(el: MotionElement, moving: ReadonlyMap<MotionElement, unknown>) {
  for (let up = el.parentElement; up; up = up.parentElement) if (moving.has(up)) return up;
}
