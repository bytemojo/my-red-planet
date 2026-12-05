import { describe, expect, it } from 'vitest';
import { TRUCK, TRUCK_ACCEL, TRUCK_HALF_W, TRUCK_SPEED, TRUCK_VIEWS, canEnter, exitSpot, headingOf, nearTruck, newTruckState, stepTruck, truckBarText, truckBlocked, truckSpeedFraction, truckView, wrapAngle, type TruckPos } from '../src/core/truck';

const open = () => false; // no rocks anywhere
const free = (_x: number, _y: number) => false; // truck may stand anywhere
const start: TruckPos = { x: 40 * 32, y: 40 * 32, facing: 1 };

const F = 1 / 60;
/** Run `secs` of the same input; returns the final result and the energy spent. */
function run(t0: ReturnType<typeof newTruckState>, pos0: TruckPos, input: { dx: number; dy: number }, secs: number, blocked: (x: number, y: number) => boolean = free) {
  let t = t0, pos = pos0, last = stepTruck(t, pos, input, F, blocked);
  for (let i = 0; i < Math.round(secs / F); i++) { last = stepTruck(t, pos, input, F, blocked); t = last.truck; pos = last.pos; }
  return { t, pos: pos as TruckPos & { heading: number; speed: number }, last };
}

describe('Step 28h + chunk 2: driving the truck with a heading and momentum', () => {
  it('a full charge drives exactly 60 seconds of power, then the truck rolls to a gentle stop with no damage', () => {
    let t = newTruckState(), pos: TruckPos = start, drained = 0, empty = false;
    for (let i = 0; i < 60 * 130; i++) { const before = t.energy, r = stepTruck(t, pos, { dx: 0, dy: -1 }, F, free); t = r.truck; pos = r.pos; drained += before - t.energy; empty ||= r.empty; }
    expect(drained / (TRUCK.MAX / TRUCK.DRIVE_SECONDS)).toBeCloseTo(TRUCK.DRIVE_SECONDS, 0);
    expect(t.energy).toBe(0); expect(t.driving).toBe(false); expect(empty).toBe(true); expect(pos.speed).toBe(0);
  });
  it('speeds up with momentum to TRUCK_SPEED, never faster; a diagonal wish is not faster', () => {
    const one = stepTruck(newTruckState(), start, { dx: 1, dy: 0 }, 0.1, free);
    expect(one.pos.speed).toBeCloseTo(TRUCK_ACCEL * 0.1, 5); expect(one.pos.speed).toBeLessThan(TRUCK_SPEED);
    const cruise = run(newTruckState(), start, { dx: 1, dy: 0 }, 3);
    expect(cruise.pos.speed).toBeCloseTo(TRUCK_SPEED, 5); expect(cruise.pos.heading).toBeCloseTo(0, 5);
    const diag = run(newTruckState(), start, { dx: 5, dy: 5 }, 4);
    expect(diag.pos.speed).toBeLessThanOrEqual(TRUCK_SPEED + 1e-6);
    expect(Math.abs(diag.pos.heading - Math.PI / 4)).toBeLessThan(0.05);
  });
  it('turns gradually toward the wish: it cannot snap round or spin on the spot', () => {
    const still = stepTruck(newTruckState(), start, { dx: 0, dy: 1 }, F, free);
    expect(Math.abs(still.pos.heading)).toBeLessThan(0.05);                 // one frame: only a sliver
    const cruising = run(newTruckState(), { ...start, speed: TRUCK_SPEED, heading: 0 }, { dx: 0, dy: 1 }, 0.25);
    expect(cruising.pos.heading).toBeGreaterThan(0.3); expect(cruising.pos.heading).toBeLessThan(Math.PI / 2);   // swinging round, not there yet
    const done = run(newTruckState(), { ...start, speed: TRUCK_SPEED, heading: 0 }, { dx: 0, dy: 1 }, 2);
    expect(done.pos.heading).toBeCloseTo(Math.PI / 2, 2);
    const parked = run(newTruckState(), start, { dx: 0, dy: 0 }, 1); expect(parked.pos.heading).toBe(0);
  });
  it('can drive a full circle (hold a direction that keeps moving round)', () => {
    let t = newTruckState(), pos: TruckPos = { ...start, speed: TRUCK_SPEED, heading: 0 }; const seen = new Set<number>();
    for (let i = 0; i < 60 * 12; i++) { const a = (i / 60) * 1.2, r = stepTruck({ ...t, energy: 100 }, pos, { dx: Math.cos(a), dy: Math.sin(a) }, F, free); pos = r.pos; seen.add(truckView(pos.heading ?? 0)); }
    expect(seen.size).toBe(8);
  });
  it('braking: pressing the opposite way slows first, then backs up slowly; reverse is slower than forward', () => {
    const fwd = run(newTruckState(), start, { dx: 1, dy: 0 }, 2);
    const b1 = stepTruck(fwd.t, fwd.pos, { dx: -1, dy: 0 }, 0.1, free);
    expect(b1.pos.speed).toBeLessThan(fwd.pos.speed); expect(b1.pos.speed).toBeGreaterThan(0);   // braking, not instantly reversing
    const rev = run(fwd.t, fwd.pos, { dx: -1, dy: 0 }, 3);
    expect(rev.pos.speed).toBeLessThan(0); expect(Math.abs(rev.pos.speed)).toBeLessThan(TRUCK_SPEED * 0.5); expect(rev.pos.x).toBeLessThan(fwd.pos.x);
    expect(rev.pos.heading).toBeCloseTo(0, 2);                                                   // it backs up straight, it does not turn round
  });
  it('letting go coasts to a stop (no instant stop); energy does not drain while coasting', () => {
    const fwd = run(newTruckState(), start, { dx: 1, dy: 0 }, 2);
    const c1 = stepTruck(fwd.t, fwd.pos, { dx: 0, dy: 0 }, 0.2, free);
    expect(c1.pos.speed).toBeGreaterThan(0); expect(c1.pos.speed).toBeLessThan(fwd.pos.speed); expect(c1.truck.energy).toBe(fwd.t.energy); expect(c1.truck.driving).toBe(false);
    const coast = run(fwd.t, fwd.pos, { dx: 0, dy: 0 }, 3); expect(coast.pos.speed).toBe(0); expect(coast.pos.x).toBeGreaterThan(fwd.pos.x);
    expect(coast.t.energy).toBeGreaterThanOrEqual(fwd.t.energy);                                  // once fully stopped it is parked and idle, so the sun may start charging
  });
  it('an empty truck does not pull away and does not charge while keys are held; it rolls to a stop if it was moving', () => {
    const r = stepTruck({ energy: 0, driving: false }, start, { dx: 1, dy: 0 }, 1, free);
    expect(r.moving).toBe(false); expect(r.empty).toBe(true); expect(r.truck.energy).toBe(0); expect(r.pos.x).toBe(start.x); expect(r.pos.speed).toBe(0);
    const rolling = run({ energy: 0, driving: false }, { ...start, speed: TRUCK_SPEED, heading: 0 }, { dx: 1, dy: 0 }, 2);
    expect(rolling.pos.speed).toBe(0); expect(rolling.pos.x).toBeGreaterThan(start.x); expect(rolling.t.energy).toBe(0);
  });
  it('idle (no input, stopped) charges 0 to full in 120 s; driving or rolling never charges', () => {
    let t = { energy: 0, driving: false };
    for (let i = 0; i < 120; i++) t = stepTruck(t, start, { dx: 0, dy: 0 }, 1, free).truck;
    expect(t.energy).toBe(TRUCK.MAX);
    const d = stepTruck({ energy: 50, driving: false }, start, { dx: 1, dy: 0 }, 1, free).truck;
    expect(d.energy).toBeLessThan(50);
    const rolling = stepTruck({ energy: 50, driving: false }, { ...start, speed: 100, heading: 0 }, { dx: 0, dy: 0 }, 0.1, free).truck;
    expect(rolling.energy).toBe(50);
  });
  it('a blocked move costs nothing and slides along the free axis', () => {
    const wallEast = (x: number) => x > start.x + 10; // blocked beyond 10 px east
    const slide = run(newTruckState(), { ...start, heading: Math.PI / 4, speed: TRUCK_SPEED }, { dx: 1, dy: 1 }, 0.5, wallEast);
    expect(slide.pos.x).toBeLessThanOrEqual(start.x + 10); expect(slide.pos.y).toBeGreaterThan(start.y + 20); // slid south along the wall
    const stuck = run(newTruckState(), { ...start, heading: 0, speed: TRUCK_SPEED }, { dx: 1, dy: 0 }, 1, wallEast);
    expect(stuck.pos.speed).toBe(0); expect(stuck.last.moving).toBe(false);                         // pressed against the wall: stops dead
    const fresh = stepTruck(newTruckState(), { ...start, x: start.x + 10, speed: 0, heading: 0 }, { dx: 1, dy: 0 }, 1, wallEast);
    expect(fresh.moving).toBe(false); expect(fresh.truck.energy).toBe(TRUCK.MAX);                    // pushing on a rock costs nothing
  });
  it('faces the way it drives and keeps the facing when driving up or down', () => {
    expect(run(newTruckState(), { ...start, heading: Math.PI, speed: 100 }, { dx: -1, dy: 0 }, 0.2).pos.facing).toBe(-1);
    expect(stepTruck(newTruckState(), { ...start, facing: -1 }, { dx: 0, dy: 1 }, 0.1, free).pos.facing).toBe(-1);  // starting a turn from rest: still facing left
  });
  it('the truck can never enter the base, the annex or the airlock apron', () => {
    for (const [x, y] of [[10, 10], [24, 20], [15, 19], [35, 3], [4, 2], [39, 18]]) expect(canEnter({ x, y })).toBe(false);
    expect(truckBlocked(open, 10 * 32 + 16, 10 * 32 + 16)).toBe(true);
    expect(truckBlocked(open, 34.5 * 32, 32 * 32)).toBe(false); // the truck bay pad
    // drive north from the bay on open ground: it stops at the base wall line (y 19 tiles) and never gets in
    let t = newTruckState(), pos: TruckPos = { x: 24 * 32, y: 30 * 32, facing: 1, heading: -Math.PI / 2, speed: 0 };
    for (let i = 0; i < 60 * 60; i++) { const r = stepTruck({ ...t, energy: 100 }, pos, { dx: 0, dy: -1 }, 1 / 60, (x, y) => truckBlocked(open, x, y)); pos = r.pos; }
    expect(pos.y).toBeGreaterThanOrEqual(22 * 32 - 2); // annex is y19-21: stopped just south of it
    expect(canEnter({ x: Math.floor(pos.x / 32), y: Math.floor((pos.y - 6) / 32) })).toBe(true);
  });
  it('rocks and the map edge (the collision grid) stop the truck too', () => {
    const grid = (tx: number, ty: number) => tx < 0 || ty < 0 || tx >= 64 || ty >= 44 || (tx === 41 && ty === 40);
    expect(truckBlocked(grid, 41 * 32 + 16, 40 * 32 + 16)).toBe(true);
    expect(truckBlocked(grid, 5, 41 * 32)).toBe(true); // off the west edge (half width overhang)
    expect(truckBlocked(grid, 50 * 32, 41 * 32)).toBe(false);
    expect(TRUCK_HALF_W).toBeLessThan(32); // can pass a gap two tiles wide
  });
  it('the explorer steps out onto the first free spot, or stays in if there is none', () => {
    const p = { x: 500, y: 500, facing: 1 as const };
    const first = exitSpot(p, () => true)!; expect(first).toEqual({ x: 460, y: 514 });
    const second = exitSpot(p, (x) => x > 500)!; expect(second.x).toBeGreaterThan(500);
    expect(exitSpot(p, () => false)).toBeNull();
  });
  it('near the truck within reach only', () => {
    expect(nearTruck(500, 520, { x: 500, y: 500 })).toBe(true); expect(nearTruck(500, 600, { x: 500, y: 500 })).toBe(false);
  });
  it('bar text is minutes and seconds left', () => {
    expect(truckBarText(newTruckState())).toBe('TRUCK: 1:00 left');
    expect(truckBarText({ energy: 50, driving: true })).toBe('TRUCK: 0:30 left');
    expect(truckBarText({ energy: 0, driving: false })).toBe('TRUCK: 0:00 left');
  });
  it('heading helpers: old saves, wrap-around, the 8 views and engine/wheel fraction', () => {
    expect(headingOf({ facing: 1 })).toBe(0); expect(headingOf({ facing: -1 })).toBe(Math.PI); expect(headingOf({ facing: 1, heading: 1.25 })).toBeCloseTo(1.25, 9); expect(headingOf({ facing: 1, heading: NaN })).toBe(0);
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI, 9); expect(wrapAngle(-3 * Math.PI / 2)).toBeCloseTo(Math.PI / 2, 9);
    expect(TRUCK_VIEWS.length).toBe(8);
    const deg = (d: number) => (d * Math.PI) / 180;
    expect([0, 45, 90, 135, 180, -135, -90, -45].map(d => truckView(deg(d)))).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(truckView(deg(20))).toBe(0); expect(truckView(deg(25))).toBe(1); expect(truckView(deg(-170))).toBe(4); expect(truckView(deg(360))).toBe(0);
    expect(truckSpeedFraction(0)).toBe(0); expect(truckSpeedFraction(-TRUCK_SPEED / 2)).toBeCloseTo(0.5, 9); expect(truckSpeedFraction(1e6)).toBe(1);
  });
  it('a missing or broken saved heading and speed never produce NaN positions', () => {
    const r = stepTruck(newTruckState(), { x: 100, y: 100, facing: 1, heading: undefined, speed: NaN as unknown as number }, { dx: 1, dy: 0 }, F, free);
    expect(Number.isFinite(r.pos.x)).toBe(true); expect(Number.isFinite(r.pos.y)).toBe(true); expect(Number.isFinite(r.pos.heading)).toBe(true); expect(Number.isFinite(r.pos.speed)).toBe(true);
  });
});
