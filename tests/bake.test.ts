import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { graphicsBounds } from '../src/game/bake';

// bake.ts copies Phaser's Graphics command ids so it can be imported in plain Node. These tests keep the copy honest.
describe('bakeStatic helper (performance: static Graphics become one texture)', () => {
  it('uses the same command ids as the installed Phaser', () => {
    const src = readFileSync('node_modules/phaser/src/gameobjects/graphics/Commands.js', 'utf8');
    const id = (n: string) => Number(new RegExp(`\\b${n}:\\s*(\\d+)`).exec(src)?.[1]);
    const want: Record<string, number> = { ARC: 0, BEGIN_PATH: 1, CLOSE_PATH: 2, FILL_RECT: 3, LINE_TO: 4, MOVE_TO: 5, LINE_STYLE: 6, FILL_STYLE: 7, FILL_PATH: 8, STROKE_PATH: 9, FILL_TRIANGLE: 10, STROKE_TRIANGLE: 11, TRANSLATE: 16 };
    for (const [n, v] of Object.entries(want)) expect(id(n), n).toBe(v);
  });
  it('measures filled rectangles', () => {
    // FILL_STYLE color alpha, FILL_RECT x y w h
    expect(graphicsBounds([7, 0xffffff, 1, 3, 10, 20, 30, 5])).toEqual({ x0: 10, y0: 20, x1: 40, y1: 25 });
  });
  it('pads strokes by the line width and covers arcs by radius', () => {
    // LINE_STYLE w c a, BEGIN_PATH, MOVE_TO, LINE_TO, STROKE_PATH
    const b = graphicsBounds([6, 3, 0, 1, 1, 5, 0, 0, 4, 10, 0, 9])!;
    expect(b.x0).toBe(-3); expect(b.x1).toBe(13);
    // ARC x y r start end anticlockwise overshoot
    const a = graphicsBounds([0, 50, 50, 10, 0, 6.28, 0, 0])!;
    expect(a.x0).toBeLessThan(40); expect(a.x1).toBeGreaterThan(60);
  });
  it('refuses to bake anything with transforms or unknown commands, and empty drawings', () => {
    expect(graphicsBounds([16, 5, 5, 7, 0, 1, 3, 0, 0, 4, 4])).toBeNull(); // TRANSLATE
    expect(graphicsBounds([])).toBeNull();
    expect(graphicsBounds([7, 0, 1])).toBeNull();
  });
});
