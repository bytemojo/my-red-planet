// Holiday Mode, Parts 2a + 3a: the Christmas tree + presents sit on free floor and change nothing about walking, and the Christmas outfits render in every pose.
import { describe, expect, it } from 'vitest';
import { MARKERS, ROOM_RECTS, ZONES, buildLayout } from '../src/game/layout';
import { REC } from '../src/game/recroom';
import { PRESENTS, TIERS, TREE_BOX, TREE_TILE, WALL_FACE_PX, baublePoints, decorTiles, lightPoints } from '../src/game/holiday-decor-data';
import { XMAS_COLORS, holidayOutfit } from '../src/game/holiday-outfit';
import { ACTION_FRAME_COUNT, AH, AW, actionFrame, carryFrame, character, type CharSpec, type Dir, type Pose } from '../src/game/pixelart';
import { CREW_LOOKS, PLAYER_LOOK } from '../src/game/sprites';

const L = buildLayout();
const inZone = (x: number, y: number) => Object.values(ZONES).some(z => x >= z.x0 && x <= z.x1 && y >= z.y0 && y <= z.y1);

describe('Christmas tree and presents (Rec Room corner)', () => {
  it('every tile it covers is open floor inside the Rec Room', () => {
    for (const [x, y] of decorTiles()) {
      expect(x >= REC.x0 && x <= REC.x1 && y >= REC.y0 && y <= REC.y1, `(${x},${y}) is inside the rec room`).toBe(true);
      expect(L.inside[y][x], `(${x},${y}) is indoors`).toBe(true);
      expect(L.kind[y][x], `(${x},${y}) is floor`).toBe('floor');
      expect(L.blocked[y][x], `(${x},${y}) is not already furniture`).toBe(false);
    }
  });
  it('covers no interaction zone and no walk/tap marker tile', () => {
    for (const [x, y] of decorTiles()) {
      expect(inZone(x, y), `(${x},${y}) is in no zone`).toBe(false);
      for (const [k, m] of Object.entries(MARKERS)) expect(Math.floor(m[0]) === x && Math.floor(m[1]) === y, `marker ${k} is not on (${x},${y})`).toBe(false);
    }
  });
  it('is 1 x 2 tiles and does not touch the room outline (no base expansion)', () => {
    expect(TREE_TILE.w * TREE_TILE.h).toBe(2);
    expect(decorTiles()).toHaveLength(2);
    const room = ROOM_RECTS.find(r => r[0] === 'rec')!;
    for (const [x, y] of decorTiles()) expect(x >= room[1] && x <= room[3] && y >= room[2] && y <= room[4]).toBe(true);
  });
  it('everything is drawn inside the tile footprint', () => {
    const inBox = (x: number, y: number, w: number, h: number) => x >= 0 && y >= 0 && x + w <= TREE_BOX.w && y + h <= TREE_BOX.h;
    expect(TREE_BOX.w).toBe(TREE_TILE.w * 32); expect(TREE_BOX.h).toBeLessThanOrEqual(TREE_TILE.h * 32);
    for (const p of PRESENTS) expect(inBox(p.x, p.y - 2, p.w, p.h + 2), 'present with its bow').toBe(true);
    for (const [x, y] of baublePoints()) expect(inBox(x, y, 2, 2)).toBe(true);
    for (const [x, y] of lightPoints()) expect(inBox(x, y, 2, 2)).toBe(true);
    for (const t of TIERS) { const last = t.half + t.rows - 1; expect(inBox(16 - last, t.top, last * 2, t.rows * 2 + 1)).toBe(true); }
  });
  it('stays above the south wall, whose front face hides the last 14 px of the floor (pot and presents were clipped before)', () => {
    const southWallY = (REC.y1 + 1) * 32, visibleFloorEnd = southWallY - WALL_FACE_PX;
    expect(L.kind[REC.y1 + 1][TREE_TILE.x], 'the row below the room is the south wall').toBe('wall');
    expect(TREE_TILE.y * 32 + TREE_BOX.h).toBeLessThanOrEqual(visibleFloorEnd);
    for (const p of PRESENTS) expect(TREE_TILE.y * 32 + p.y + p.h).toBeLessThanOrEqual(visibleFloorEnd);
  });
  it('has 4 to 6 differently coloured presents and plenty of lights', () => {
    expect(PRESENTS.length).toBeGreaterThanOrEqual(4); expect(PRESENTS.length).toBeLessThanOrEqual(6);
    expect(new Set(PRESENTS.map(p => p.box)).size).toBe(PRESENTS.length);
    expect(lightPoints().length).toBeGreaterThan(10);
  });
  it('lights and baubles sit on the branches, not in the air', () => {
    const half = (y: number) => { for (const t of TIERS) if (y >= t.top && y < t.top + t.rows * 2) return t.half + Math.floor((y - t.top) / 2); return -1; };
    for (const [x, y] of lightPoints()) { const h = half(y); expect(h, `light (${x},${y}) is on a tier`).toBeGreaterThan(0); expect(x >= 16 - h && x + 2 <= 16 + h, `light (${x},${y}) is within the branch`).toBe(true); }
    for (const [x, y] of baublePoints()) { const h = half(y); expect(h, `bauble (${x},${y}) is on a tier`).toBeGreaterThan(0); expect(x >= 16 - h && x + 2 <= 16 + h, `bauble (${x},${y}) is within the branch`).toBe(true); }
  });
});

describe('Christmas outfits', () => {
  const everyone: [string, CharSpec][] = [['player', PLAYER_LOOK], ...Object.entries(CREW_LOOKS)];
  it('keeps skin, hair, hair style, build and EVA flag, and never changes the original', () => {
    for (const [, s] of everyone) {
      const before = JSON.stringify(s), o = holidayOutfit(s);
      expect(JSON.stringify(s)).toBe(before);
      expect([o.skin, o.hair, o.hairStyle, o.build, o.eva]).toEqual([s.skin, s.hair, s.hairStyle, s.build, s.eva]);
    }
  });
  it('is deterministic and gives the player and every crew member the SAME clothes', () => {
    const outs = everyone.map(([, s]) => holidayOutfit(s));
    expect(holidayOutfit(PLAYER_LOOK)).toEqual(holidayOutfit(PLAYER_LOOK));
    for (const o of outs) expect([o.top, o.bottom, o.shoes, o.accent, o.blanket, o.hat]).toEqual([XMAS_COLORS.top, XMAS_COLORS.bottom, XMAS_COLORS.boots, XMAS_COLORS.trim, XMAS_COLORS.blanket, 'santa']);
  });
  const DIRS: Dir[] = ['down', 'up', 'side'];
  const POSES: Pose[] = ['stand', 'step1', 'step2', 'write1', 'write2', 'read1', 'read2', 'lie1', 'lie2', 'sleep1', 'sleep2', 'tray'];
  const RED = 0xd8353a;
  const hasRed = (px: Int32Array) => px.some(c => c === RED);
  it('every walk, desk, bed and tray frame renders at the right size, with the hat, for everyone', () => {
    for (const [name, s] of everyone) { const o = holidayOutfit(s);
      for (const d of DIRS) for (const p of POSES) {
        const f = character(o, d, p), plain = character(s, d, p);
        expect([f.w, f.h], `${name} ${d} ${p} size`).toEqual([AW, AH]);
        expect(f.px.length).toBe(AW * AH);
        expect(hasRed(f.px), `${name} ${d} ${p} wears the hat`).toBe(true);
        expect(f.px.some((c, i) => c !== plain.px[i]), `${name} ${d} ${p} differs from the normal outfit`).toBe(true);
      }
    }
  });
  it('every action and carry frame (indoor and EVA suit) renders at the right size with the hat', () => {
    for (const [name, s] of everyone) for (const spec of [holidayOutfit(s), holidayOutfit({ ...s, eva: true })]) {
      for (const [pose, n] of Object.entries(ACTION_FRAME_COUNT)) for (let i = 0; i < n; i++) {
        const f = actionFrame(spec, pose as never, i);
        expect([f.px.w, f.px.h], `${name} ${pose} ${i}${spec.eva ? ' eva' : ''}`).toEqual([AW, AH]);
        expect(hasRed(f.px.px), `${name} ${pose} ${i}${spec.eva ? ' eva' : ''} wears the hat`).toBe(true);
      }
      for (const d of DIRS) for (const w of ['stand', 'step1', 'step2'] as const) {
        const f = carryFrame(spec, d, w);
        expect([f.px.w, f.px.h]).toEqual([AW, AH]); expect(hasRed(f.px.px), `${name} carry ${d} ${w}`).toBe(true);
      }
    }
  });
  it('the EVA helmet wears the hat and the visor is still there', () => {
    for (const d of DIRS) { const f = character(holidayOutfit({ ...PLAYER_LOOK, eva: true }), d, 'stand'); expect(hasRed(f.px)).toBe(true); if (d !== 'up') expect(f.px.some(c => c === 0x1d3566 || c === 0x8ff0ff || ((c >> 16) & 255) < 0x40 && (c & 255) > 0x40)).toBe(true); }
  });
  it('without the hat nothing changed (normal textures stay exactly as before)', () => {
    for (const [, s] of everyone) for (const d of DIRS) expect(hasRed(character(s, d, 'stand').px), `${d} normal outfit has no hat`).toBe(false);
  });
});
