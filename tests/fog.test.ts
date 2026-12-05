import { describe, expect, it } from 'vitest';
import { FOG_MAX, FOG_START, fogAlpha, hillDistance } from '../src/game/fog';
import { H, W, buildLayout, isEdgeOrHill } from '../src/game/layout';

describe('Chunk 3c: unexplored haze', () => {
  it('fogAlpha is zero near open ground, rises smoothly, never exceeds the cap and never reaches fully opaque', () => {
    expect(fogAlpha(0)).toBe(0); expect(fogAlpha(FOG_START)).toBe(0);
    let prev = 0; for (let d = 0; d <= 14; d += 0.25) { const a = fogAlpha(d); expect(a).toBeGreaterThanOrEqual(prev); expect(a).toBeLessThanOrEqual(FOG_MAX); prev = a; }
    expect(FOG_MAX).toBeLessThan(0.7); expect(fogAlpha(14)).toBe(FOG_MAX);
  });
  it('hillDistance counts tiles to open ground (0 on open ground, grows inward, map edge is not open)', () => {
    const rock = (x: number) => x >= 5; const d = hillDistance((x, y) => rock(x) && y >= 0, 10, 3);
    expect(d[1][4]).toBe(0); expect(d[1][5]).toBe(1); expect(d[1][6]).toBe(2); expect(d[1][9]).toBe(5);
  });
  it('on the real map the haze never touches a walkable tile and starts only deep inside the hills', () => {
    const lay = buildLayout(), d = hillDistance((x, y) => lay.kind[y][x] === 'ridge', W, H);
    let bad = 0, fogged = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = fogAlpha(d[y][x]); if (a > 0) { fogged++; if (!lay.blocked[y][x]) bad++; } if (!lay.blocked[y][x]) expect(d[y][x]).toBe(0); }
    expect(bad).toBe(0); expect(fogged).toBeGreaterThan(500);
    expect(isEdgeOrHill(0, 0)).toBe(true);
  });
});
