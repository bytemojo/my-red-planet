// Holiday Mode ground: snow and blue ice instead of red sand. PURE draw commands (same Op format as ground.ts), deterministic per tile (hash, never a shared
// random stream), so the snowy ground never shimmers or changes when other drawing changes. Original art. world drawing replays these in holiday-world.ts.
import { craterOps, hash, patch, type Op } from './ground';
import { T, type Terrain } from './layout';

/** Snow from bright to slightly shaded, and the blue-grey of shadows and old ice. */
export const SNOW = [0xf6faff, 0xedf4fc, 0xe3eefa, 0xd8e7f6];
export const ICE_BLUE = 0xbcd8f2, ICE_DEEP = 0x9db8d8, SNOW_SHADE = 0xa9c3e0, PEBBLE = 0x7f95b5;

/** Alpha of the snow blanket: full on open ground, thin on the pads so their markings still show through. */
export const snowAlpha = (terrain: Terrain): number => (terrain === 'pad' ? 0.62 : 1);

/** Draw commands for the snow on ONE outdoor tile (x, y in tiles). Colours are always cold: never red. */
export function snowTileOps(x: number, y: number, terrain: Terrain, onSolarPad = false): Op[] {
  const ops: Op[] = [], r = (s: number) => hash(x, y, s);
  const rect = (rx: number, ry: number, w: number, h: number, c: number, a = 1) => ops.push({ k: 'rect', x: rx, y: ry, w, h, c, a });
  const ell = (ex: number, ey: number, w: number, h: number, c: number, a = 1) => ops.push({ k: 'ell', x: ex, y: ey, w, h, c, a });
  const line = (x1: number, y1: number, x2: number, y2: number, c: number, a = 1, lw = 1) => ops.push({ k: 'line', x1, y1, x2, y2, c, a, lw });
  const alpha = onSolarPad ? 0.55 : snowAlpha(terrain);
  // base: big soft patches drift between brighter and slightly shaded snow
  const v = 0.35 * patch(x, y) + 0.65 * r(1);
  rect(0, 0, T, T, SNOW[Math.min(SNOW.length - 1, Math.floor(v * SNOW.length))], alpha);
  rect(0, 0, T, T, ICE_DEEP, 0.04 + r(2) * 0.05); // grain: each tile a hair different
  // wind-packed drifts: a soft shadow underneath, a bright rounded top
  if (r(3) < 0.24) { const dx = 6 + r(4) * 14, dy = 8 + r(5) * 14, w = 18 + r(6) * 12; ell(dx + 2, dy + 4, w, 9, SNOW_SHADE, 0.34); ell(dx, dy, w, 8, 0xffffff, 0.85); }
  // blue ice: smooth glassy patches where the snow has blown away
  if (patch(x + 40, y + 17) > 0.66 && r(7) < 0.8) { const ix = 14 + r(8) * 6, iy = 14 + r(9) * 6; ell(ix, iy, 26, 15, ICE_BLUE, 0.6); ell(ix - 2, iy - 3, 16, 6, 0xffffff, 0.45); line(ix - 9, iy + 2, ix + 4, iy - 1, 0xffffff, 0.5); }
  // frost crystals and the odd pebble poking through
  const specks = 2 + Math.floor(r(10) * 3);
  for (let i = 0; i < specks; i++) rect(r(20 + i) * 28, r(30 + i) * 28, 2, 1, i % 2 ? 0xffffff : ICE_BLUE, 0.85);
  if (r(11) < 0.07) { const sx = 3 + r(12) * 22, sy = 4 + r(13) * 20; ell(sx + 1, sy + 3, 6, 3, ICE_DEEP, 0.35); rect(sx, sy, 4, 3, PEBBLE, 1); rect(sx, sy, 4, 1, 0xffffff, 0.9); }
  // a few faint wind ripples on open ground
  if (terrain === 'open' && r(14) < 0.1) { const rx = 4 + r(15) * 14, ry = 6 + r(16) * 16; ell(rx, ry, 18, 5, SNOW_SHADE, 0.22); ell(rx - 1, ry - 2, 16, 4, 0xffffff, 0.6); }
  // snow dunes keep their shape: bright windward face, shaded lee face, crest line
  if (terrain === 'dune') {
    rect(0, 2, T, 9, 0xffffff, 0.5); line(0, 11, T, 10 + r(17) * 3, 0xffffff, 0.9, 1); rect(0, 12, T, 11, SNOW_SHADE, 0.3); rect(0, 23, T, 4, ICE_DEEP, 0.12);
  }
  if (terrain === 'rockfield') rect(0, 0, T, T, ICE_DEEP, 0.07);
  return ops;
}

/** The same bowl shapes as ground.ts craterOps, recoloured to ice: a bright rim, a blue bowl. Real shadows stay black. */
export function iceCraterOps(cx: number, cy: number, r: number): Op[] {
  const map: Record<number, number> = { 0xd9885a: 0xf4f9ff, 0x7a3320: 0xa9c3e0, 0x4a1d10: 0x86a1c4, 0x6e2f1d: 0x9db8d8, 0xf0a878: 0xffffff };
  return craterOps(cx, cy, r).map(o => (o.c in map ? { ...o, c: map[o.c] } : o));
}
