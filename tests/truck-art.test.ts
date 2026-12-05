import { describe, expect, it } from 'vitest';
import { TRUCK_PARK, WHEEL_R, WHEEL_X, buildTruck, mirrorOfView, shapeOfView, stepWheel, stepWheelBySpeed, truckPose, viewOfHeading } from '../src/game/truck';
import { truckView } from '../src/core/truck';
import { LANDMARKS, T } from '../src/game/layout';
import { writeFileSync } from 'node:fs';

type Rec = { k: string; a: number[] };
function fakeScene() {
  const gfx: any[] = [];
  const make = () => {
    const g = { depth: 0, blend: 0, x: 0, y: 0, sx: 1, ops: [] as Rec[] } as any;
    const proxy: any = new Proxy(g, { get: (t, p: string) => p in t ? t[p]
      : p === 'setDepth' ? (d: number) => { t.depth = d; return proxy; } : p === 'setBlendMode' ? (b: number) => { t.blend = b; return proxy; }
      : p === 'setPosition' ? (x: number, y: number) => { t.x = x; t.y = y; return proxy; } : p === 'setScale' ? (sx: number) => { t.sx = sx; return proxy; }
      : p === 'clear' ? () => { t.ops.length = 0; return proxy; } : (...a: number[]) => { t.ops.push({ k: p, a }); return proxy; } });
    gfx.push(g); return proxy;
  };
  return { scene: { add: { graphics: make } } as any, gfx };
}
const hasColor = (g: any, c: number) => g.ops.some((o: Rec) => o.k === 'fillStyle' && o.a[0] === c);

describe('Step 28g: the Mars truck art', () => {
  it('the faint energy bar sits above the truck, never mirrors, fills left to right, and hides when parked and full', () => {
    const { scene, gfx } = fakeScene(); const art = buildTruck(scene); art.setPlacement(500, 700, -1); const bar = gfx[3];
    expect([bar.x, bar.y, bar.sx]).toEqual([500, 700, 1]);
    art.setEnergy(0.5, true, true); const fills = bar.ops.filter((o: Rec) => o.k === 'fillRect'); expect(fills.length).toBe(2); expect(fills[1].a[2]).toBe(20); expect(fills[1].a[1]).toBeLessThan(-72);
    art.setEnergy(1, false, false); expect(bar.ops.length).toBe(0);
  });
  it('parks on the truck bay pad', () => {
    const bay = LANDMARKS.find(l => l.id === 'truck_bay')!;
    expect(TRUCK_PARK.x).toBeGreaterThan(bay.x0 * T); expect(TRUCK_PARK.x).toBeLessThan((bay.x1 + 1) * T);
    expect(TRUCK_PARK.y).toBeGreaterThan(bay.y0 * T); expect(TRUCK_PARK.y).toBeLessThanOrEqual((bay.y1 + 1) * T);
  });
  it('static body is a detailed build (rack, panel, antenna, glass, lamps) and is drawn once', () => {
    const { scene, gfx } = fakeScene(); const art = buildTruck(scene); const n = gfx[0].ops.length;
    expect(n).toBeGreaterThan(100);
    for (const c of [0xd9822b, 0x2a8fb0, 0x1a2a55, 0xc9d5ea, 0xfff3c9]) expect(hasColor(gfx[0], c), c.toString(16)).toBe(true);
    art.update(0, { driving: false, lamp: 0 }); art.update(5000, { driving: true, lamp: 1 }); expect(gfx[0].ops.length).toBe(n);
  });
  it('placement moves all layers, depth follows y, facing left flips them', () => {
    const { scene, gfx } = fakeScene(); const art = buildTruck(scene);
    art.setPlacement(500, 700, -1);
    for (const g of gfx.slice(0, 3)) { expect([g.x, g.y, g.sx]).toEqual([500, 700, -1]); expect(g.depth).toBeGreaterThanOrEqual(700); expect(g.depth).toBeLessThan(704); }
  });
  it('wheels turn only while driving; dust puffs only while driving; parked idle shimmers the panel', () => {
    expect(stepWheel(0, 0.5, false)).toBe(0); expect(stepWheel(0, 0.5, true)).toBeGreaterThan(0);
    expect(truckPose(1000, false).puffs).toEqual([]); expect(truckPose(1000, true).puffs.length).toBeGreaterThan(3);
    expect(truckPose(0, false).shimmer).not.toBe(truckPose(1200, false).shimmer);
    const { scene, gfx } = fakeScene(); const art = buildTruck(scene);
    art.update(0, { driving: true, lamp: 0 }); art.update(100, { driving: true, lamp: 0 }); const a = JSON.stringify(gfx[1].ops);
    art.update(200, { driving: true, lamp: 0 }); art.update(300, { driving: true, lamp: 0 }); expect(JSON.stringify(gfx[1].ops)).not.toBe(a);   // wheel bolts moved
    const p = fakeScene(); const art2 = buildTruck(p.scene); art2.update(0, { driving: false, lamp: 0 }); art2.update(2000, { driving: false, lamp: 0 });
    expect(JSON.stringify(p.gfx[1].ops).includes('0.55')).toBe(true);                                    // the sheen is drawn while parked
    expect(WHEEL_X.length).toBe(2); expect(WHEEL_R).toBeGreaterThanOrEqual(12);                         // big tyres
  });
  it('headlights glow only when it is dark (additive layer empty in daylight) and reduced motion stops wheels and puffs', () => {
    const { scene, gfx } = fakeScene(); const art = buildTruck(scene);
    expect(gfx[2].blend).toBe(1);
    art.update(0, { driving: false, lamp: 0 }); expect(gfx[2].ops.length).toBe(0);
    art.update(100, { driving: false, lamp: 1 }); expect(hasColor(gfx[2], 0xfff3c9)).toBe(true);
    const r = fakeScene(); const art3 = buildTruck(r.scene);
    art3.update(0, { driving: true, lamp: 0, reduced: true }); const snap = JSON.stringify(r.gfx[1].ops);
    art3.update(500, { driving: true, lamp: 0, reduced: true }); expect(JSON.stringify(r.gfx[1].ops)).toBe(snap); expect(truckPose(500, true, true).puffs).toEqual([]);
  });
  it.skipIf(!process.env.TRUCK_DUMP)('dumps ops for an offline preview', () => {
    const out: any = {};
    for (const [name, d] of Object.entries({ parked: { driving: false, lamp: 0 }, driving: { driving: true, lamp: 0 }, night: { driving: false, lamp: 1 } })) {
      const { scene, gfx } = fakeScene(); const art = buildTruck(scene); art.setPlacement(0, 0, 1);
      for (let t = 0; t <= 900; t += 60) art.update(t + (name === 'parked' ? 600 : 0), d as any);
      out[name] = gfx.map(g => ({ blend: g.blend, ops: g.ops }));
    }
    writeFileSync('/tmp/truck-ops.json', JSON.stringify(out));
  });
});

describe('Chunk 2: the 8 truck views', () => {
  const deg = (d: number) => (d * Math.PI) / 180;
  it('the art picks the same view as the core rules, for every heading', () => {
    for (let d = -180; d <= 180; d += 5) expect(viewOfHeading(deg(d))).toBe(truckView(deg(d)));
  });
  it('5 shapes are drawn; W, SW and NW are mirrors of E, SE and NE', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(shapeOfView)).toEqual(['side', 'front34', 'front', 'front34', 'side', 'back34', 'back', 'back34']);
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(mirrorOfView)).toEqual([1, 1, 1, -1, -1, -1, 1, 1]);
  });
  it('turning through the views redraws the body only when the view changes, and each shape draws differently', () => {
    const { scene, gfx } = fakeScene(); const art = buildTruck(scene); const shots: string[] = [];
    for (let v = 0; v < 8; v++) { art.setPlacement(100, 100, 1, deg(v * 45 > 180 ? v * 45 - 360 : v * 45)); expect(art.view()).toBe(v); shots.push(JSON.stringify(gfx[0].ops)); }
    expect(new Set([shots[0], shots[1], shots[2], shots[5], shots[6]]).size).toBe(5);       // side, 3/4 front, front, 3/4 back, back are all different drawings
    expect(shots[4]).toBe(shots[0]); expect(shots[3]).toBe(shots[1]); expect(shots[5]).toBe(shots[7]);   // mirrored views reuse the drawing
    art.setPlacement(100, 100, 1, deg(2)); art.setPlacement(101, 100, 1, deg(4)); const n = gfx[0].ops.length; art.setPlacement(102, 100, 1, deg(6)); expect(gfx[0].ops.length).toBe(n);   // same view: no redraw
  });
  it('mirrored views flip all three layers; the energy bar never mirrors', () => {
    const { scene, gfx } = fakeScene(); const art = buildTruck(scene); art.setPlacement(300, 400, 1, deg(180));
    for (const g of gfx.slice(0, 3)) expect(g.sx).toBe(-1); expect(gfx[3].sx).toBe(1);
    art.setPlacement(300, 400, 1, deg(90)); for (const g of gfx.slice(0, 3)) expect(g.sx).toBe(1);
    art.setPlacement(300, 400, -1); expect(art.view()).toBe(4);                              // old callers that only know "facing left" still get the west view
  });
  it('wheels turn with the speed, backwards when reversing, and stand still at speed 0', () => {
    expect(stepWheelBySpeed(1, 0.5, 0)).toBe(1); expect(stepWheelBySpeed(0, 0.5, 150)).toBeGreaterThan(0); { const r = stepWheelBySpeed(0.1, 0.5, -150); expect(r).toBeCloseTo(0.1 - 3.5 + Math.PI * 2, 9); expect(r).toBeGreaterThanOrEqual(0); }   // turns backwards, wrapped, never negative
    expect(stepWheelBySpeed(0, 0.5, 75)).toBeCloseTo(stepWheelBySpeed(0, 0.5, 150) / 2, 9);
    const { scene, gfx } = fakeScene(); const art = buildTruck(scene);
    art.update(0, { driving: true, speed: 150, lamp: 0 }); art.update(100, { driving: true, speed: 150, lamp: 0 }); const a = JSON.stringify(gfx[1].ops);
    art.update(200, { driving: true, speed: 150, lamp: 0 }); expect(JSON.stringify(gfx[1].ops)).not.toBe(a);
    const still = fakeScene(); const art2 = buildTruck(still.scene); art2.update(0, { driving: false, speed: 0, lamp: 0 }); const b = JSON.stringify(still.gfx[1].ops.filter((o: Rec) => o.k !== 'fillRect' || o.a[3] !== 4));
    art2.update(150, { driving: false, speed: 0, lamp: 0 }); expect(JSON.stringify(still.gfx[1].ops.filter((o: Rec) => o.k !== 'fillRect' || o.a[3] !== 4))).toBe(b);
  });
  it('dust trails opposite the heading (screen space) and nothing when parked', () => {
    const east = truckPose(500, true, false, 0).puffs, west = truckPose(500, true, false, Math.PI).puffs, south = truckPose(500, true, false, Math.PI / 2).puffs, north = truckPose(500, true, false, -Math.PI / 2).puffs;
    expect(east[0].x).toBeLessThan(0); expect(west[0].x).toBeGreaterThan(0);
    expect(Math.abs(south[0].x)).toBeLessThan(1e-9); expect(north[0].y).toBeGreaterThan(south[0].y);  // heading south: trail rises above; heading north: trail falls below
    expect(truckPose(500, false, false, 1).puffs).toEqual([]);
  });
  it('lamps follow the view: headlights in front/side views, only red tail lights when driving away', () => {
    for (const [v, expectHead, expectTail] of [[0, true, true], [2, true, false], [6, false, true], [1, true, false], [7, false, true]] as const) {
      const { scene, gfx } = fakeScene(); const art = buildTruck(scene); art.setPlacement(0, 0, 1, deg(v * 45 > 180 ? v * 45 - 360 : v * 45)); art.update(0, { driving: false, lamp: 1 });
      expect(hasColor(gfx[2], 0xfff3c9), `view ${v} headlight`).toBe(expectHead); expect(hasColor(gfx[2], 0xff5a4a), `view ${v} tail`).toBe(expectTail);
    }
  });
});
