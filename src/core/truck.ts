// Step 28f: the Mars truck, pure rules (no Phaser, no DOM). Art is 28g, driving is 28h.
// Energy 0..100. A full charge lasts exactly TRUCK.DRIVE_SECONDS of driving; solar charging fills it from 0 in TRUCK.CHARGE_SECONDS,
// but ONLY while the truck is parked and idle (not driving). The truck can never enter the base: the whole base footprint and the airlock apron are blocked for it.
import type { TruckState } from './types';

export const TRUCK = { MAX: 100, DRIVE_SECONDS: 60, CHARGE_SECONDS: 120 } as const;
export const TRUCK_DRAIN_PER_S = TRUCK.MAX / TRUCK.DRIVE_SECONDS;
export const TRUCK_CHARGE_PER_S = TRUCK.MAX / TRUCK.CHARGE_SECONDS;

/** Tile rectangles [x, y, w, h] the truck may never enter: base walls and rooms (x4-39, y2-18), the storage annex (x18-29, y19-21), and the airlock apron south of the door. */
export const TRUCK_BLOCKED_RECTS: readonly [number, number, number, number][] = [
  [4, 2, 36, 17],   // the whole base, walls included (greenhouse, kitchen, life support, comms, rec room, gym, lab, bath, corridor)
  [18, 19, 12, 3],  // storage annex
  [13, 19, 6, 2],   // airlock apron: the door tiles (15-16, 18) open onto it, people walk here, the truck does not
];

export const newTruckState = (): TruckState => ({ energy: TRUCK.MAX, driving: false });

const clampE = (e: number) => (e <= 1e-6 ? 0 : e >= TRUCK.MAX - 1e-6 ? TRUCK.MAX : e); // full precision; only values within a hair of empty/full snap, so many tiny steps still hit exactly 0 and 100

/** Can the truck stand on this tile? (Base footprint rule only; rocks and the map edge are the collision grid's job in 28h.) */
export function canEnter(tile: { x: number; y: number }): boolean {
  return !TRUCK_BLOCKED_RECTS.some(([x, y, w, h]) => tile.x >= x && tile.x < x + w && tile.y >= y && tile.y < y + h);
}

/** Drive for dt seconds. Needs energy; at 0 the truck stops (driving false), no damage. */
export function drive(t: TruckState, dt: number): TruckState {
  if (!(dt > 0) || t.energy <= 0) return { energy: clampE(t.energy), driving: false };
  const energy = clampE(t.energy - TRUCK_DRAIN_PER_S * dt);
  return { energy, driving: energy > 0 };
}

/** The driver stops (or gets out): the truck is parked and idle. */
export const park = (t: TruckState): TruckState => ({ energy: t.energy, driving: false });

/** Solar charging for dt seconds. Does nothing while driving. */
export function charge(t: TruckState, dt: number): TruckState {
  if (t.driving || !(dt > 0)) return t;
  return { energy: clampE(t.energy + TRUCK_CHARGE_PER_S * dt), driving: false };
}

/** Whole seconds of driving left on the current energy (for the HUD bar text). */
export const driveSecondsLeft = (t: TruckState): number => Math.ceil(clampE(t.energy) / TRUCK_DRAIN_PER_S - 1e-9) || 0; // || 0 turns -0 into 0

// ----- Step 28h: driving (pure) -----
// The truck is sealed: the driver needs no suit. Energy only drains while the driver is actually moving; with no input the truck is parked and idle (solar charging works).
// At 0 energy it simply stops (empty: true), no damage and no failure. While keys are held on an empty battery it does NOT charge, so it never stutters.
export const TRUCK_SPEED = 150;        // px per second (the walking explorer is 86 outside)
export const TRUCK_HALF_W = 24;        // collision half width in px (the art is wider; the tyres may overhang rocks a little)
export const TRUCK_REACH = 56;         // px: how close the explorer must stand to climb in
export const TRUCK_TILE = 32;

// ----- Chunk 2: steering with a heading (pure) -----
// The truck has a HEADING and a SPEED. The input vector (arrow keys or joystick) is where the driver WANTS to go: the truck turns toward it smoothly,
// at a turn rate that grows with speed (so it cannot spin on the spot), and speeds up or slows down with momentum. Pressing the opposite way
// brakes and then reverses slowly, so the truck can never get stuck nose-first against a rock. Let go and it coasts to a stop.
// Energy rules are unchanged: it drains ONLY while the truck really moves under power, pushing on a rock costs nothing, and charging needs it parked and idle.
export const TRUCK_ACCEL = 230;          // px/s^2 pulling away
export const TRUCK_BRAKE = 460;          // px/s^2 braking (and the first part of reversing)
export const TRUCK_COAST = 150;          // px/s^2 slowing down when the driver lets go
export const TRUCK_REVERSE_FRACTION = 0.4; // reverse top speed, as a fraction of TRUCK_SPEED
export const TRUCK_TURN_RATE = 2.8;      // rad/s at full speed (about 160 degrees a second)
export const TRUCK_MIN_TURN = 0.35;      // share of the turn rate available when nearly stopped (it can start a wide arc, but not spin)
export const TRUCK_REVERSE_CONE = (70 * Math.PI) / 180; // a wish within 70 degrees of straight behind means "reverse"
export const TRUCK_VIEWS = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'] as const;

export interface TruckPos { x: number; y: number; facing: 1 | -1; /** radians, 0 = east, PI/2 = south (down the screen). Missing in old saves: derived from facing. */ heading?: number; /** px/s along the heading, negative = reversing */ speed?: number }
export interface DriveResult { truck: TruckState; pos: TruckPos & { heading: number; speed: number }; moving: boolean; /** the battery is empty and the driver tried to move */ empty: boolean }

const TAU = Math.PI * 2;
export const wrapAngle = (a: number): number => { const w = ((a + Math.PI) % TAU + TAU) % TAU - Math.PI; return w === -Math.PI ? Math.PI : w; };
/** The heading a truck has when only its old left/right facing is known (old saves, or the very first frame). */
export const headingOf = (p: { facing: 1 | -1; heading?: number }): number => (typeof p.heading === 'number' && Number.isFinite(p.heading) ? wrapAngle(p.heading) : p.facing < 0 ? Math.PI : 0);
/** Which of the 8 drawn views to show: 0 E, 1 SE, 2 S, 3 SW, 4 W, 5 NW, 6 N, 7 NE (see TRUCK_VIEWS). */
export const truckView = (heading: number): number => ((Math.round(wrapAngle(heading) / (Math.PI / 4)) % 8) + 8) % 8;
/** 0..1 how hard the engine is working, for the engine sound pitch and the wheel spin. */
export const truckSpeedFraction = (speed: number): number => Math.min(1, Math.abs(speed) / TRUCK_SPEED);

/** True when the truck's ground box at feet position (x, y) touches a blocked tile. `gridBlocked(tx, ty)` is the collision grid (true off the map). Base footprint rule comes from canEnter. */
export function truckBlocked(gridBlocked: (tx: number, ty: number) => boolean, x: number, y: number): boolean {
  const pts: [number, number][] = [[-TRUCK_HALF_W, -6], [TRUCK_HALF_W, -6], [-TRUCK_HALF_W, 2], [TRUCK_HALF_W, 2], [0, -6], [0, 2]];
  return pts.some(([ox, oy]) => { const tx = Math.floor((x + ox) / TRUCK_TILE), ty = Math.floor((y + oy) / TRUCK_TILE); return gridBlocked(tx, ty) || !canEnter({ x: tx, y: ty }); });
}

const approach = (v: number, to: number, by: number): number => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));

/** One frame of driving. `input` is the raw wish direction (keys and joystick, any length); `blocked(x, y)` says whether the truck may stand there. */
export function stepTruck(t: TruckState, pos: TruckPos, input: { dx: number; dy: number }, dt: number, blocked: (x: number, y: number) => boolean): DriveResult {
  let h = headingOf(pos), v = Number.isFinite(pos.speed as number) ? (pos.speed as number) : 0;
  const keep = (truck: TruckState, speed = v, moving = false, empty = false): DriveResult => ({ truck, pos: { x: pos.x, y: pos.y, facing: pos.facing, heading: h, speed }, moving, empty });
  if (!(dt > 0)) return keep(t);
  let dx = input.dx, dy = input.dy; const m = Math.hypot(dx, dy), active = m >= 0.1, strength = Math.min(1, m);
  const powered = t.energy > 0;

  // ----- 1. what the driver wants: a turn and a target speed -----
  let targetSpeed = 0, turn = 0, brake = TRUCK_COAST;
  if (active && powered) {
    const want = Math.atan2(dy, dx), diff = wrapAngle(want - h), behind = Math.abs(Math.abs(diff) - Math.PI) < TRUCK_REVERSE_CONE;
    if (!behind) { // forward: swing toward the wish, slower in a sharp turn
      turn = diff; targetSpeed = TRUCK_SPEED * strength * Math.max(0.45, Math.cos(diff)); brake = TRUCK_BRAKE;
    } else {      // wish is behind: brake, then back up slowly, steering the way a reversing car would
      turn = wrapAngle(want + Math.PI - h); targetSpeed = -TRUCK_SPEED * TRUCK_REVERSE_FRACTION * strength; brake = TRUCK_BRAKE;
    }
  } else if (active) brake = TRUCK_BRAKE; // empty battery: no power, so just roll to a gentle stop
  const speedShare = Math.min(1, Math.abs(v) / TRUCK_SPEED), maxTurn = TRUCK_TURN_RATE * (TRUCK_MIN_TURN + (1 - TRUCK_MIN_TURN) * speedShare) * dt;
  if (turn !== 0 && (Math.abs(v) > 0.5 || targetSpeed !== 0)) h = wrapAngle(h + Math.max(-maxTurn, Math.min(maxTurn, turn)));

  // ----- 2. speed: pulling away is gentle, slowing is firmer, and reversing from forward brakes first -----
  const up = (targetSpeed > v && v >= 0) || (targetSpeed < v && v <= 0) ? TRUCK_ACCEL : brake;
  v = approach(v, targetSpeed, up * dt);
  if (Math.abs(v) < 0.5 && targetSpeed === 0) v = 0;

  // ----- 3. move along the heading, sliding along walls one axis at a time -----
  let { x, y } = pos; const dist = v * dt, nx = x + Math.cos(h) * dist, ny = y + Math.sin(h) * dist;
  if (dist !== 0) { if (!blocked(nx, y)) x = nx; if (!blocked(x, ny)) y = ny; }
  const moved = x !== pos.x || y !== pos.y, wanted = Math.abs(dist) > 1e-9;
  if (wanted && !moved) v = 0;                                                   // pressed against something: stop dead, no damage
  else if (wanted && Math.hypot(x - pos.x, y - pos.y) < Math.abs(dist) * 0.6) v *= 0.6; // scraping along a wall loses speed
  const facing: 1 | -1 = Math.cos(h) < -0.2 ? -1 : Math.cos(h) > 0.2 ? 1 : pos.facing;

  // ----- 4. energy: only real movement under power costs anything; parked and idle charges -----
  let truck: TruckState;
  if (moved && active && powered) truck = drive(t, dt);
  else if (!active && v === 0 && !moved) truck = charge(park(t), dt);
  else truck = { energy: clampE(t.energy), driving: false };
  const empty = active && !powered;
  return { truck, pos: { x, y, facing, heading: h, speed: v }, moving: moved && Math.abs(v) > 1, empty };
}

export const nearTruck = (px: number, py: number, pos: { x: number; y: number }): boolean => Math.hypot(px - pos.x, py - pos.y) <= TRUCK_REACH;

/** Where the explorer steps out: the first free spot around the truck (right door side first). `free(x, y)` is the explorer's own collision test. Null = nowhere (caller keeps the driver in the cab). */
export function exitSpot(pos: { x: number; y: number; facing: 1 | -1 }, free: (x: number, y: number) => boolean): { x: number; y: number } | null {
  const f = pos.facing, c: [number, number][] = [[-f * 40, 14], [f * 40, 14], [0, 24], [-f * 40, -6], [f * 40, -6], [0, -22], [-f * 56, 24], [f * 56, 24]];
  for (const [ox, oy] of c) if (free(pos.x + ox, pos.y + oy)) return { x: pos.x + ox, y: pos.y + oy };
  return null;
}

/** HUD text for the truck energy bar while driving: time left at the current charge (m:ss). */
export const truckBarText = (t: TruckState): string => { const s = driveSecondsLeft(t); return `TRUCK: ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} left`; };
