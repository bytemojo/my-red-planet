import { describe, expect, it } from 'vitest';
import { ALL_CRATERS, H, T, W, buildLayout } from '../src/game/layout';
import { craterOps } from '../src/game/ground';
import { hillBase, hillOps, hillShapes, hillSnowOps, rockOps } from '../src/game/hills';
import { iceCraterOps } from '../src/game/snowground';

const layout = buildLayout();
const mass = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H || layout.kind[y][x] === 'ridge';
const hillTiles: [number, number][] = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (layout.kind[y][x] === 'ridge') hillTiles.push([x, y]);
const nums = (o: any): number[] => (o.k === 'poly' ? o.pts : o.k === 'line' ? [o.x1, o.y1, o.x2, o.y2] : [o.x, o.y, o.w, o.h]);

describe('Chunk 3b: natural hills', () => {
  it('every hill tile draws finite, valid commands (polygons have whole x,y pairs and 3+ points, alpha 0..1)', () => {
    for (const [x, y] of hillTiles) for (const o of [...hillOps(x, y, mass), ...hillSnowOps(x, y, mass)]) {
      expect(o.a).toBeGreaterThanOrEqual(0); expect(o.a).toBeLessThanOrEqual(1);
      nums(o).forEach(n => expect(Number.isFinite(n)).toBe(true));
      if (o.k === 'poly') { expect(o.pts.length % 2).toBe(0); expect(o.pts.length).toBeGreaterThanOrEqual(6); }
    }
  });
  it('is deterministic (same tile, same art) and no two neighbouring tiles are identical', () => {
    expect(JSON.stringify(hillOps(100, 40, mass))).toBe(JSON.stringify(hillOps(100, 40, mass)));
    expect(JSON.stringify(hillOps(100, 40, mass))).not.toBe(JSON.stringify(hillOps(101, 40, mass)));
    expect(hillBase(5, 5)).toBe(hillBase(5, 5));
  });
  it('the silhouette stays near its tile: no outline pokes more than 16 px out of a side that faces open ground (so the walker never looks inside the rock)', () => {
    for (const [x, y] of hillTiles) {
      const openE = !mass(x + 1, y), openW = !mass(x - 1, y), openS = !mass(x, y + 1);
      for (const s of hillShapes(x, y, mass)) for (let i = 0; i < s.top.length; i += 2) {
        if (openE) expect(s.top[i]).toBeLessThanOrEqual((x + 1) * T + 16);
        if (openW) expect(s.top[i]).toBeGreaterThanOrEqual(x * T - 16);
        if (openS) expect(s.top[i + 1]).toBeLessThanOrEqual((y + 1) * T + 8);
      }
    }
  });
  it('where a walker can stand just north of a hill the mass stays low (it never hides the player), and it rises only behind other rock', () => {
    for (const [x, y] of hillTiles) for (const s of hillShapes(x, y, mass)) { if (!mass(x, y - 1)) expect(s.up).toBeLessThanOrEqual(16.01); else expect(s.up).toBeLessThanOrEqual(42.01); }
  });
  it('snow caps sit on the same masses (one cap layer per mass) and boulders for the old rocks are valid too', () => {
    const [x, y] = hillTiles.find(([tx, ty]) => !mass(tx, ty + 1))!;
    expect(hillSnowOps(x, y, mass).filter(o => o.k === 'poly' && o.c === 0xf4f9ff).length).toBe(hillShapes(x, y, mass).length);
    for (const [rx, ry, w, r] of layout.rocks as number[][]) for (const o of rockOps(rx, ry, w, r)) nums(o).forEach(n => expect(Number.isFinite(n)).toBe(true));
  });
});

describe('Chunk 3b: natural craters', () => {
  it('every crater (old and new) is a lumpy outline, not an ellipse: the rim radius varies by more than 8% round the bowl', () => {
    for (const [cx, cy, r] of ALL_CRATERS) {
      const rim = craterOps(cx, cy, r)[1] as any; const X = (cx + 0.5) * T, Y = (cy + 0.5) * T; const rad: number[] = [];
      for (let i = 0; i < rim.pts.length; i += 2) rad.push(Math.hypot((rim.pts[i] - X), (rim.pts[i + 1] - Y) / 0.75));
      expect((Math.max(...rad) - Math.min(...rad)) / (r * T), `crater ${cx},${cy}`).toBeGreaterThan(0.08);
    }
  });
  it('two craters of the same size do not look alike, and the art is deterministic', () => {
    expect(JSON.stringify(craterOps(8, 31, 3))).not.toBe(JSON.stringify(craterOps(22, 32, 3)));
    expect(JSON.stringify(craterOps(8, 31, 3))).toBe(JSON.stringify(craterOps(8, 31, 3)));
  });
  it('the ice version still recolours every crater layer to cold colours', () => {
    for (const [cx, cy, r] of ALL_CRATERS) for (const o of iceCraterOps(cx, cy, r)) expect(o.c === 0x000000 || (o.c & 255) >= ((o.c >> 16) & 255) - 6).toBe(true);   // black shadows or a cold colour, never red sand
  });
});
