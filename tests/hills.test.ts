import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { CRATERS, DUNE2, H, LANDMARKS, MAP_EDGE, NEW_CRATERS, NEW_ROCK_FIELDS, OLD_H, OLD_W, PLAYER_START, T, W, buildLayout, duneY2, hillEastX, hillNorthY, hillSouthY, isHill, isLegacy, isNewOutdoor } from '../src/game/layout';
import { pathToClosestReachable } from '../src/game/pathfinding';
import { TRUCK, TRUCK_SPEED } from '../src/core/truck';

const layout = buildLayout();
const fx = JSON.parse(readFileSync(new URL('./fixtures/legacy-outdoor.json', import.meta.url), 'utf8')) as { W: number; H: number; blocked: string[]; terrain: string[]; inside: string[]; rocks: number[][] };
const CODE: Record<string, string> = { open: 'o', rockfield: 'f', dune: 'd', crater: 'c', rim: 'r', pad: 'p' };

describe('Chunk 3a: the bigger map', () => {
  it('is 112 x 80 tiles and the old 64 x 44 map keeps its place at the top-left', () => {
    expect([W, H, OLD_W, OLD_H]).toEqual([112, 80, 64, 44]); expect(fx.W).toBe(OLD_W); expect(fx.H).toBe(OLD_H);
    expect(layout.blocked.length).toBe(H); expect(layout.blocked[0].length).toBe(W);
  });
  it('nothing in the old map moved: every old tile (blocked or free, every terrain type, inside or outside) and every old rock is exactly as before', () => {
    let blockedDiff = 0, terrainDiff = 0, insideDiff = 0;
    for (let y = 0; y < OLD_H - MAP_EDGE; y++) for (let x = 0; x < OLD_W - MAP_EDGE; x++) {
      if ((layout.blocked[y][x] ? '#' : '.') !== fx.blocked[y][x]) blockedDiff++;
      if (CODE[layout.terrain[y][x]] !== fx.terrain[y][x]) terrainDiff++;
      if ((layout.inside[y][x] ? '1' : '0') !== fx.inside[y][x]) insideDiff++;
    }
    expect([blockedDiff, terrainDiff, insideDiff]).toEqual([0, 0, 0]);
    expect(layout.rocks.length).toBeGreaterThan(fx.rocks.length);
    fx.rocks.forEach((r, i) => expect(layout.rocks[i]).toEqual(r));      // the old rocks are the first entries of the list, with the same shape seed
  });
  it('a saved position from the old map is still on walkable ground (old saves load)', () => {
    // the player start, the truck bay and the rover/cave stands were all walkable before; they still are
    expect(layout.blocked[PLAYER_START.y][PLAYER_START.x]).toBe(false);
    for (const l of LANDMARKS) expect(layout.blocked[Math.floor(l.stand[1])][Math.floor(l.stand[0])], l.id).toBe(false);
  });
});

describe('Chunk 3a: the rocky hills ring', () => {
  it('hill bands are 6-9 tiles thick on the east and south, and 5-8 rows on the north over new ground', () => {
    for (let y = 0; y < H; y++) { const t = W - hillEastX(y); expect(t, `east row ${y}`).toBeGreaterThanOrEqual(6); expect(t).toBeLessThanOrEqual(9); }
    for (let x = 0; x < W; x++) { const t = H - hillSouthY(x); expect(t, `south col ${x}`).toBeGreaterThanOrEqual(6); expect(t).toBeLessThanOrEqual(9); }
    for (let x = OLD_W; x < W; x++) { expect(hillNorthY(x)).toBeGreaterThanOrEqual(5); expect(hillNorthY(x)).toBeLessThanOrEqual(8); }
  });
  it('every hill tile blocks the walker AND the truck, is drawn like the ridge, and none is inside the old map', () => {
    let hills = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (isHill(x, y) && !isLegacy(x, y)) { hills++; expect(layout.blocked[y][x], `${x},${y}`).toBe(true); expect(layout.terrain[y][x]).toBe('hill'); expect(layout.kind[y][x]).toBe('ridge'); }
      if (layout.terrain[y][x] === 'hill') expect(isLegacy(x, y)).toBe(false);
    }
    expect(hills).toBeGreaterThan(900);
  });
  it('the ring is closed: the whole outer edge and the whole hill band cannot be walked, so nothing can leave the map', () => {
    for (let x = 0; x < W; x++) for (const y of [0, 1, H - 2, H - 1]) expect(layout.blocked[y][x]).toBe(true);
    for (let y = 0; y < H; y++) for (const x of [0, 1, W - 2, W - 1]) expect(layout.blocked[y][x]).toBe(true);
    // flood from the start over free tiles: it must never touch a hill tile or the map edge
    const seen = new Set<string>(); const q: [number, number][] = [[PLAYER_START.x, PLAYER_START.y]]; seen.add(`${PLAYER_START.x},${PLAYER_START.y}`);
    while (q.length) { const [x, y] = q.pop()!; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, k = `${nx},${ny}`; if (seen.has(k) || layout.blocked[ny][nx]) continue; expect(nx >= 0 && ny >= 0 && nx < W && ny < H).toBe(true); seen.add(k); q.push([nx, ny]); } }
    for (const k of seen) { const [x, y] = k.split(',').map(Number); expect(layout.terrain[y][x]).not.toBe('hill'); expect(x >= MAP_EDGE && y >= MAP_EDGE && x < W - MAP_EDGE && y < H - MAP_EDGE).toBe(true); }
  });
  it('the farthest walkable ground is well inside the hills (no walkable tile touches a hill band thinner than 6 tiles)', () => {
    for (let y = 0; y < H; y++) for (let x = OLD_W; x < W; x++) if (!layout.blocked[y][x]) { expect(x).toBeLessThan(hillEastX(y)); expect(y).toBeLessThan(hillSouthY(x)); expect(y).toBeGreaterThanOrEqual(hillNorthY(x)); }
  });
});

describe('Chunk 3a: everything walkable is reachable, and the new ground has things to find', () => {
  const reach = (t: { x: number; y: number }) => pathToClosestReachable(W, H, PLAYER_START, t, (x, y) => layout.blocked[y][x]).reached;
  it('no walkable pocket is cut off in the outdoor ground: every free new-ground tile can be walked to from the start (same promise as before; one old tile inside the base area, 5,22, was already cut off and is left alone)', () => {
    const seen = new Set<string>(); const q: [number, number][] = [[PLAYER_START.x, PLAYER_START.y]]; seen.add(`${PLAYER_START.x},${PLAYER_START.y}`);
    while (q.length) { const [x, y] = q.pop()!; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, k = `${nx},${ny}`; if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen.has(k) || layout.blocked[ny][nx]) continue; seen.add(k); q.push([nx, ny]); } }
    const lost: string[] = [];
    for (let y = MAP_EDGE; y < H - MAP_EDGE; y++) for (let x = MAP_EDGE; x < W - MAP_EDGE; x++) if (isNewOutdoor(x, y) && !layout.blocked[y][x] && !layout.inside[y][x] && !seen.has(`${x},${y}`)) lost.push(`${x},${y}`);
    expect(lost).toEqual([]);
  });
  it('every new crater and rock field sits fully in explorable ground, and each is reachable on foot', () => {
    for (const [cx, cy, r] of NEW_CRATERS) {
      for (const [dx, dy] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) { const x = cx + dx, y = cy + dy; expect(isHill(x, y), `crater ${cx},${cy}`).toBe(false); expect(x >= MAP_EDGE && y >= MAP_EDGE && x < W - MAP_EDGE && y < H - MAP_EDGE).toBe(true); }
      const bowl = { x: cx, y: cy }; expect(layout.terrain[cy][cx], `crater centre ${cx},${cy}`).toBe('crater'); expect(reach(bowl), `crater ${cx},${cy} reachable`).toBe(true);
    }
    for (const f of NEW_ROCK_FIELDS) { expect(isHill(f.x1, f.y1)).toBe(false); expect(isHill(f.x0, f.y0)).toBe(false); expect(f.x1).toBeLessThan(W - 9); expect(f.y1).toBeLessThan(H - 9); }
    for (const [cx, cy] of CRATERS) expect(layout.terrain[cy][cx]).toBe('crater'); // the old ones are still there
    for (let x = DUNE2.x0; x <= DUNE2.x1; x += 7) expect(isHill(x, duneY2(x))).toBe(false);
  });
  it('the corners of the explorable area can be walked to: the far east, the far south and the far south-east', () => {
    for (const t of [{ x: 100, y: 20 }, { x: 98, y: 66 }, { x: 60, y: 68 }, { x: 10, y: 66 }, { x: 90, y: 40 }]) { let spot = t; while (layout.blocked[spot.y][spot.x]) spot = { x: spot.x - 1, y: spot.y }; expect(reach(spot), JSON.stringify(spot)).toBe(true); }
  });
  it('about four battery outings explore the whole map (60 s of driving at 150 px/s, out and back, a 15-tile-wide view)', () => {
    const tilesPerCharge = (TRUCK.DRIVE_SECONDS * TRUCK_SPEED) / T;            // path length of one full battery
    const outAndBack = tilesPerCharge / 2;                                      // half of it is the trip home
    const swath = 15;                                                           // tiles of ground a driver sees to either side while driving through
    let open = 0; for (let y = MAP_EDGE; y < H - MAP_EDGE; y++) for (let x = MAP_EDGE; x < W - MAP_EDGE; x++) if (!layout.blocked[y][x] && !layout.inside[y][x]) open++;
    const outings = open / (outAndBack * swath);
    expect(tilesPerCharge).toBeGreaterThan(270); expect(tilesPerCharge).toBeLessThan(290);
    expect(outings).toBeGreaterThan(2.5); expect(outings).toBeLessThan(6);       // "roughly four": tune truck speed against the map size if this ever drifts
  });
});
