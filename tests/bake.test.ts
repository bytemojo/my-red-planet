import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { commandBoxes, graphicsBounds, tileBlocks } from '../src/game/bake';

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

// Chunk 3a: the map is 3584 x 2560 px, wider than one texture, so the map-wide drawings are baked as a grid of blocks.
describe('tiled baking (drawings wider than one texture)', () => {
  const rect = (x: number, y: number, w: number, h: number) => [7, 0xffffff, 1, 3, x, y, w, h];
  it('commandBoxes gives one box per command and agrees with graphicsBounds', () => {
    const buf = [...rect(0, 0, 10, 10), ...rect(3000, 40, 20, 20)];
    expect(commandBoxes(buf)).toEqual([{ x0: 0, y0: 0, x1: 10, y1: 10 }, { x0: 3000, y0: 40, x1: 3020, y1: 60 }]);
    expect(graphicsBounds(buf)).toEqual({ x0: 0, y0: 0, x1: 3020, y1: 60 });
    expect(commandBoxes([16, 1, 1])).toBeNull(); expect(commandBoxes([])).toBeNull();
  });
  it('blocks are at most maxSide wide, cover every command, and skip empty stretches', () => {
    const buf = [...rect(0, 0, 10, 10), ...rect(3500, 0, 20, 20)]; const boxes = commandBoxes(buf)!, b = graphicsBounds(buf)!;
    const blocks = tileBlocks(b, boxes, 1024);
    expect(blocks.length).toBe(2);                                                            // the left and the right end only: the empty middle costs no memory
    for (const k of blocks) { expect(k.w).toBeLessThanOrEqual(1024); expect(k.h).toBeLessThanOrEqual(1024); }
    for (const bx of boxes) expect(blocks.some(k => bx.x0 >= k.x && bx.x1 <= k.x + k.w && bx.y0 >= k.y && bx.y1 <= k.y + k.h)).toBe(true);
  });
  it('a map-sized full drawing is covered by a grid of blocks with no gaps', () => {
    const buf = rect(0, 0, 3584, 2560); const blocks = tileBlocks(graphicsBounds(buf)!, commandBoxes(buf)!, 1024);
    expect(blocks.length).toBe(4 * 3);
    let area = 0; for (const k of blocks) area += k.w * k.h; expect(area).toBeGreaterThanOrEqual(3584 * 2560);
  });
});
