import { describe, expect, it } from 'vitest';
import { HOLIDAY_MONTH, isHolidaySeason } from '../src/core/holiday';
import { GUST_PERIOD, gustStreak, makeFlake, stepFlake, windAt } from '../src/game/snowmath';
import { Avalanche, SnowPile, cornerCap } from '../src/game/snowpile';
import { SNOW, iceCraterOps, snowTileOps } from '../src/game/snowground';
import { H, T, W, buildLayout, CRATERS } from '../src/game/layout';

const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

describe('Holiday Mode: December only', () => {
  it('is on offer in December and at no other time of the year', () => {
    expect(HOLIDAY_MONTH).toBe(11);
    for (let m = 0; m < 12; m++) expect(isHolidaySeason(new Date(2026, m, 15, 12))).toBe(m === 11);
    expect(isHolidaySeason(new Date(2026, 11, 1, 0, 0, 1))).toBe(true);   // first second of December
    expect(isHolidaySeason(new Date(2026, 11, 31, 23, 59, 59))).toBe(true); // last second of December
    expect(isHolidaySeason(new Date(2027, 0, 1, 0, 0, 0))).toBe(false);
  });
});

describe('Holiday Mode: snow and wind maths (pure)', () => {
  it('wind is deterministic, bounded, and gusts both ways over time', () => {
    expect(windAt(12.3)).toBe(windAt(12.3));
    let min = 9, max = -9;
    for (let t = 0; t < GUST_PERIOD * 40; t += 0.05) { const w = windAt(t); expect(Math.abs(w)).toBeLessThanOrEqual(1.6); min = Math.min(min, w); max = Math.max(max, w); }
    expect(max).toBeGreaterThan(0.9); expect(min).toBeLessThan(-0.9);
  });
  it('flakes fall down, drift with the wind and wobble, and gusts only streak them when strong', () => {
    const f = makeFlake(seeded(1), 800, 600, 0.8, false);
    const y0 = f.y, x0 = f.x; for (let i = 0; i < 60; i++) stepFlake(f, 1 / 60, 1.2, 1);
    expect(f.y).toBeGreaterThan(y0); expect(f.x).toBeGreaterThan(x0 - 5);
    const near = makeFlake(seeded(2), 100, 100, 1), far = makeFlake(seeded(2), 100, 100, 0);
    expect(near.vy).toBeGreaterThan(far.vy);
    expect(gustStreak(0.2, 1)).toBe(0); expect(gustStreak(1.5, 1)).toBeGreaterThan(gustStreak(1.5, 0)); expect(gustStreak(1.5, 1)).toBeGreaterThan(0);
  });
});

describe('Holiday Mode: corner snow piles', () => {
  const cols = 200, cap = cornerCap(cols, 70, 5, 12);
  it('the limit is tall in both corners and only a thin sill in the middle', () => {
    expect(cap(0)).toBeCloseTo(70, 0); expect(cap(cols - 1)).toBeCloseTo(70, 0); expect(cap(cols / 2)).toBeLessThan(6);
  });
  it('snow cannot stand steeper than the repose step and relaxing keeps all the snow', () => {
    const p = new SnowPile(cols, cap, 2.6); p.add(100, 200);
    const before = p.total(); for (let i = 0; i < 400; i++) p.relax(2);
    expect(p.total()).toBeCloseTo(before, 3);
    for (let c = 0; c < cols - 1; c++) expect(Math.abs(p.h[c] - p.h[c + 1])).toBeLessThan(3.2);
  });
  it('a heap that grows past its limit is reported and then breaks away, shrinking the pile', () => {
    const p = new SnowPile(cols, cap); expect(p.overfull()).toBe(-1);
    for (let i = 0; i < 400; i++) { p.add(2, 7); p.relax(2); }
    const col = p.overfull(); expect(col).toBeGreaterThanOrEqual(0);
    const before = p.total(), slid = p.collapse(col, 8, 0.4);
    expect(slid.length).toBeGreaterThan(0); expect(slid.reduce((a, s) => a + s.mass, 0)).toBeGreaterThan(20);
    expect(p.total()).toBeLessThan(before);
  });
});

describe('Holiday Mode: menu snow looks natural', () => {
  const cols = 200, cap = cornerCap(cols, 70, 6, 12);
  it('the menu opens already snowed on: a thin sill everywhere and a part-grown heap in each corner, none over its limit', () => {
    const p = new SnowPile(cols, cap); p.seed(seeded(7), 6, 0.6);
    for (let c = 0; c < cols; c++) expect(p.h[c]).toBeGreaterThan(1);
    expect(p.h[2]).toBeGreaterThan(20); expect(p.h[cols - 3]).toBeGreaterThan(20);
    expect(p.h[cols / 2]).toBeLessThan(12);
    expect(p.overfull()).toBe(-1);
  });
  it('a slide is gradual: it spreads over many steps, ends with the kept share, and the crack column moves first', () => {
    const p = new SnowPile(cols, cap); p.seed(seeded(3), 6, 0.6); for (let i = 0; i < 300; i++) { p.add(2, 7); p.relax(2); }
    const before = p.total(), a = new Avalanche(p, 2, 9, 0.4, 1);
    const first = a.step(1 / 60); expect(first.reduce((x, s) => x + s.mass, 0)).toBeLessThan(before * 0.1);
    let steps = 1, moved = first.reduce((x, s) => x + s.mass, 0);
    while (!a.done && steps < 500) { for (const s of a.step(1 / 60)) moved += s.mass; steps++; }
    expect(steps).toBeGreaterThan(40); expect(moved).toBeGreaterThan(20); expect(p.total()).toBeCloseTo(before - moved, 2);
    expect(p.h[2]).toBeGreaterThan(5); // a heap is left behind, never a bare floor
    for (let c = 0; c < cols; c++) expect(p.h[c]).toBeGreaterThanOrEqual(0);
  });
  it('wind pushes a flake gradually: the first moment of a gust moves it less than a moment later', () => {
    const f = makeFlake(seeded(5), 400, 400, 1, false); stepFlake(f, 1 / 60, 0, 1);
    stepFlake(f, 1 / 60, 1.5, 1); const early = f.vx!;
    for (let i = 0; i < 40; i++) stepFlake(f, 1 / 60, 1.5, 1);
    expect(f.vx!).toBeGreaterThan(early + 20);
  });
});

describe('Holiday Mode: snowy ground art (pure)', () => {
  const L = buildLayout();
  const isCold = (c: number) => { const r = (c >> 16) & 255, b = c & 255; return b >= r - 6; }; // never a red/orange sand colour
  it('is deterministic and every outdoor tile draws finite, in-tile, cold-coloured commands', () => {
    expect(snowTileOps(50, 20, 'open')).toEqual(snowTileOps(50, 20, 'open'));
    let tiles = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (L.inside[y][x] || L.kind[y][x] === 'ridge') continue; tiles++;
      const ops = snowTileOps(x, y, L.terrain[y][x]); expect(ops.length).toBeLessThan(24);
      for (const o of ops) { expect(Number.isFinite(o.a)).toBe(true); expect(o.a).toBeGreaterThanOrEqual(0); expect(o.a).toBeLessThanOrEqual(1); expect(isCold(o.c)).toBe(true);
        if (o.k === 'rect') { expect(o.x).toBeGreaterThanOrEqual(0); expect(o.x + o.w).toBeLessThanOrEqual(T + 0.001); } }
    }
    expect(tiles).toBeGreaterThan(500);
  });
  it('the first op of a tile is a full-tile snow blanket (thin on the pads)', () => {
    const o = snowTileOps(3, 3, 'open')[0]; expect(o).toMatchObject({ k: 'rect', w: T, h: T, a: 1 }); expect(SNOW).toContain(o.c);
    expect(snowTileOps(3, 3, 'pad')[0].a).toBeLessThan(1);
  });
  it('craters become ice bowls: no red left, shadows stay', () => {
    for (const [cx, cy, r] of CRATERS) for (const o of iceCraterOps(cx, cy, r)) expect(o.c === 0x000000 || isCold(o.c)).toBe(true);
  });
});
