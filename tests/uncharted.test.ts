import { describe, expect, it } from 'vitest';
import { H, MAP_EDGE, PLAYER_START, T, W, buildLayout, isEdgeOrHill, isHill } from '../src/game/layout';
import { UNCHARTED_REACH, UNCHARTED_TEXT, UNCHARTED_TITLE, nearRock, newOuting, stepOuting } from '../src/core/uncharted';
import { TRUCK_SPEED } from '../src/core/truck';

describe('Chunk 3c: "Uncharted, turn back" (pure rules)', () => {
  const wall = (tx: number) => tx >= 10;                                     // rock from column 10 eastward
  it('nearRock is false in the open and true as soon as the feet are within reach of rock', () => {
    expect(nearRock((x) => wall(x), 5 * T, 5 * T, UNCHARTED_REACH.walk)).toBe(false);
    expect(nearRock((x) => wall(x), 10 * T - 20, 5 * T, UNCHARTED_REACH.walk)).toBe(false);    // 20 px away: not yet
    expect(nearRock((x) => wall(x), 10 * T - 10, 5 * T, UNCHARTED_REACH.walk)).toBe(true);     // 10 px away: touching
    expect(nearRock((x) => wall(x), 10 * T - 25, 5 * T, UNCHARTED_REACH.truck)).toBe(true);    // the truck is bigger, so it warns earlier
  });
  it('the message fires once per outing, on the first touch, and not again while out', () => {
    let st = newOuting(); const fires: boolean[] = [];
    for (const touching of [false, false, true, true, false, true]) { const r = stepOuting(st, true, touching); st = r.state; fires.push(r.fire); }
    expect(fires).toEqual([false, false, true, false, false, false]);
  });
  it('going back inside starts a new outing, so the next trip can warn once more', () => {
    let st = newOuting(); st = stepOuting(st, true, true).state; expect(st.warned).toBe(true);
    st = stepOuting(st, false, false).state; expect(st.warned).toBe(false);
    expect(stepOuting(st, true, true).fire).toBe(true);
  });
  it('never fires while inside the base, even next to the hills', () => { expect(stepOuting(newOuting(), false, true).fire).toBe(false); });
  it('the wording is short, calm and says to turn back', () => {
    expect(UNCHARTED_TITLE).toMatch(/turn back/i); expect(UNCHARTED_TEXT.length).toBeLessThan(100); expect(UNCHARTED_TEXT).not.toMatch(/danger|die|dead|kill/i);
  });
});

describe('Chunk 3c: which tiles count as "the edge"', () => {
  const layout = buildLayout();
  it('isEdgeOrHill is exactly the tiles drawn as ridge (the old border plus every hill)', () => {
    let bad = 0, ridge = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const r = layout.kind[y][x] === 'ridge'; if (r) ridge++; if (r !== isEdgeOrHill(x, y)) bad++; }
    expect(bad).toBe(0); expect(ridge).toBeGreaterThan(1000);
  });
  it('off the map counts as rock, and the start is nowhere near it', () => {
    expect(isEdgeOrHill(-1, 5)).toBe(true); expect(isEdgeOrHill(W, 5)).toBe(true); expect(isEdgeOrHill(5, H)).toBe(true);
    expect(isEdgeOrHill(PLAYER_START.x, PLAYER_START.y)).toBe(false);
    expect(nearRock(isEdgeOrHill, PLAYER_START.x * T, PLAYER_START.y * T, UNCHARTED_REACH.truck)).toBe(false);
  });
  it('a truck driving east along any row reaches the hills before the map edge (the message can always show)', () => {
    for (const y of [10, 30, 50, 70]) { let x = 20 * T, hit = false; while (x < W * T) { if (nearRock(isEdgeOrHill, x, y * T, UNCHARTED_REACH.truck)) { hit = true; break; } x += 4; } expect(hit).toBe(true); expect(isHill(Math.floor(x / T) + 1, y) || isEdgeOrHill(Math.floor(x / T) + 1, y)).toBe(true); }
    expect(TRUCK_SPEED).toBeGreaterThan(0);
  });
});
