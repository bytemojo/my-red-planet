// Chunk 3b: NATURAL ROCKY HILLS as pure draw data (same idea as ground.ts): hillOps() gives the commands for one hill tile, world.ts replays them into that tile's
// row graphics (depth sorted, then baked). Nothing here is a grid of blocks: every tile grows 1-2 lumpy boulder masses that overlap their neighbours, so the
// band reads as one big weathered rock mass with a ragged skyline, cliff faces on the sides that face open ground, cracks, rubble at the foot and lit upper-left faces.
// Deterministic (per-tile hash, never a shared random stream) so the art never changes when anything else changes.
import { T } from './layout';
import { hash, type Op } from './ground';

/** Is the tile a hill mass for the neighbour test? Out of the map counts as mass (the ring closes). */
export type MassFn = (x: number, y: number) => boolean;

const PAL = { deep: 0x3a1a10, dark: 0x4a2216, shade: 0x5e2d1c, body: 0x7a3c26, mid: 0x8e4a30, lit: 0xa8573a, high: 0xc47a52, rim: 0xd08460 };

/** Colour of the ground under the hills (shows only in the gaps): dark rubble that drifts a little from tile to tile, never a checkerboard. */
export const hillBase = (x: number, y: number): number => [0x4a2216, 0x52271a, 0x5a2a1b, 0x472014][Math.floor(hash(x, y, 400) * 4)];

/** Mix two 0xRRGGBB colours: t = 0 gives a, t = 1 gives b. */
const mix = (a: number, b: number, t: number): number => { const ch = (sh: number) => Math.round(((a >> sh) & 255) * (1 - t) + ((b >> sh) & 255) * t); return (ch(16) << 16) | (ch(8) << 8) | ch(0); };
/** 0 at the edge of the hills, 1 deep inside (how many of the 24 tiles round this one are rock): the far mass fades to a dark silhouette, like distance. */
function depthOf(x: number, y: number, mass: MassFn): number { let n = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (mass(x + dx, y + dy)) n++; return Math.max(0, Math.min(1, (n - 12) / 12)); }

/** A lumpy closed outline (points as x,y pairs): `n` points round a centre, radius wobbling with two slow waves plus per-point noise. */
function blob(x: number, y: number, cx: number, cy: number, rx: number, ry: number, n: number, wob: number, salt: number): number[] {
  const p1 = hash(x, y, salt) * 6.28, p2 = hash(x, y, salt + 1) * 6.28, pts: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, f = 1 + wob * (0.6 * Math.sin(2 * a + p1) + 0.4 * Math.sin(3 * a + p2)) + (hash(x, y, salt + 10 + i) - 0.5) * wob * 0.9;
    pts.push(cx + Math.cos(a) * rx * f, cy + Math.sin(a) * ry * f);
  }
  return pts;
}
/** The lower arc of an outline (the half facing south) turned into a band `h` px tall: the cliff face under a boulder. */
function faceBand(top: number[], h: number): number[] {
  const n = top.length / 2, idx: number[] = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; if (Math.sin(a) > -0.15) idx.push(i); } // the south half and a little round each side
  const up = idx.map(i => [top[i * 2], top[i * 2 + 1]]), down = idx.map(i => [top[i * 2], top[i * 2 + 1] + h]).reverse();
  return [...up, ...down].flat();
}

export interface HillShape { top: number[]; face: number[] | null; cx: number; cy: number; up: number; edge: boolean; openS: boolean; openN: boolean }
/** The boulder masses of one hill tile (shared by the rock art and the snow art so the caps always sit exactly on the rock). */
export function hillShapes(x: number, y: number, mass: MassFn): HillShape[] {
  const open = (dx: number, dy: number) => !mass(x + dx, y + dy);
  const openN = open(0, -1), openS = open(0, 1), openE = open(1, 0), openW = open(-1, 0);
  const edge = openN || openS || openE || openW || open(-1, -1) || open(1, -1) || open(-1, 1) || open(1, 1);
  const shapes: HillShape[] = [], count = edge ? 2 : 1 + (hash(x, y, 402) < 0.4 ? 1 : 0);
  for (let m = 0; m < count; m++) {
    const s = 420 + m * 40, jx = (hash(x, y, s) - 0.5) * 14, jy = (hash(x, y, s + 1) - 0.5) * 8;
    // the mass may rise high only where nobody can stand behind it (a mass tile to the north); at an open north edge it stays low so it never hides the walker
    const up = openN ? 10 + hash(x, y, s + 2) * 6 : 16 + hash(x, y, s + 2) * 26;
    const rx = (openE && openW ? 12 : 19) + hash(x, y, s + 3) * (openE && openW ? 3 : 15), ry = rx * (0.62 + hash(x, y, s + 4) * 0.16); // a one-tile-wide spur gets small rocks
    // an outline that sticks out of an open side by at most a few px, so the silhouette is ragged but never crosses into the walkable tile
    let cx = (x + 0.5) * T + jx, cy = (y + 0.5) * T + jy - up * 0.5;
    if (openE) cx = Math.min(cx, (x + 1) * T - rx * 0.98); if (openW) cx = Math.max(cx, x * T + rx * 0.98);
    const top = blob(x, y, cx, cy, rx, ry, 9, 0.2, s + 5), faceH = openS ? 12 + up * 0.55 : 0;
    shapes.push({ top, face: openS ? faceBand(top, faceH) : null, cx, cy, up, edge, openS, openN });
  }
  return shapes;
}

export function hillOps(x: number, y: number, mass: MassFn): Op[] {
  const ops: Op[] = [], r = (salt: number) => hash(x, y, salt);
  const poly = (pts: number[], c: number, a = 1) => ops.push({ k: 'poly', pts, c, a });
  const ell = (cx: number, cy: number, w: number, h: number, c: number, a: number) => ops.push({ k: 'ell', x: cx, y: cy, w, h, c, a });
  const line = (x1: number, y1: number, x2: number, y2: number, c: number, a: number, lw = 1) => ops.push({ k: 'line', x1, y1, x2, y2, c, a, lw });
  const shapes = hillShapes(x, y, mass), px = x * T, py = y * T, dep = depthOf(x, y, mass), tn = (c: number) => mix(c, PAL.deep, dep * 0.7); // deep inside, everything fades darker
  const openS = !mass(x, y + 1), openE = !mass(x + 1, y), openW = !mass(x - 1, y), openN = !mass(x, y - 1);
  if (openS) ell((x + 0.5) * T + 5, py + T + 1, T + 14, 11, 0x000000, 0.3);                       // contact shadow where the cliff meets the open ground
  const shift = (pts: number[], dx: number, dy: number, k = 1, cx = 0, cy = 0) => pts.map((v, i) => (i % 2 ? cy + (v - cy) * k + dy : cx + (v - cx) * k + dx));
  shapes.forEach((s, mi) => {
    if (s.face) { poly(s.face, PAL.dark); poly(shift(s.face, 0, -3, 0.97, s.cx, s.cy), PAL.shade, 0.85);                 // shaded cliff face with a lighter band above its foot
      const fx0 = Math.min(...s.face.filter((_, i) => i % 2 === 0)), fx1 = Math.max(...s.face.filter((_, i) => i % 2 === 0));
      for (let k = 0; k < 3; k++) { const lx = fx0 + (fx1 - fx0) * (0.2 + 0.3 * k + r(460 + k + mi * 7) * 0.12), ly = s.cy + 4 + r(470 + k) * 6; line(lx, ly, lx + (r(480 + k) - 0.5) * 4, ly + 10 + r(490 + k) * 8, PAL.deep, 0.5, 1); } // vertical striations
    }
    poly(s.top, tn(s.edge ? PAL.body : PAL.shade));                                                   // the top of the mass
    poly(shift(s.top, -2.5, -2, 0.82, s.cx, s.cy), tn(PAL.mid), 0.9);                                   // lit upper-left facet
    if (dep < 0.85) poly(shift(s.top, -4.5, -4, 0.5, s.cx, s.cy), tn(PAL.lit), 0.75);                   // brighter crown (the deep mass keeps only a soft one)
    poly(shift(s.top, 4, 3, 0.55, s.cx, s.cy), PAL.dark, 0.3);                                          // shaded lower-right
    // cracks and chips
    for (let k = 0; k < 2; k++) { const a = r(500 + k + mi * 5) * 6.28, d = 4 + r(510 + k) * 9, x1 = s.cx + Math.cos(a) * d, y1 = s.cy + Math.sin(a) * d * 0.6; line(x1, y1, x1 + (r(520 + k) - 0.5) * 12, y1 + 2 + r(530 + k) * 6, PAL.deep, 0.55, 1); }
    if (dep < 0.6) ops.push({ k: 'rect', x: s.cx - 9 + r(540 + mi) * 10, y: s.cy - 6 + r(550 + mi) * 6, w: 4 + r(560 + mi) * 4, h: 2, c: PAL.high, a: 0.7 });
  });
  // rubble at the foot of every open side: a few loose rocks that stay within a few px of the tile
  const rubble = (n: number, ox: number, oy: number, spanX: number, spanY: number, salt: number) => { for (let k = 0; k < n; k++) { const rx = ox + r(salt + k) * spanX, ry = oy + r(salt + 20 + k) * spanY, w = 3 + r(salt + 40 + k) * 5; ell(rx + 1, ry + 2, w + 3, 3, 0x000000, 0.28); poly([rx, ry, rx + w * 0.6, ry - w * 0.5, rx + w, ry - w * 0.1, rx + w * 0.9, ry + w * 0.5, rx + w * 0.2, ry + w * 0.6], PAL.body); poly([rx, ry, rx + w * 0.6, ry - w * 0.5, rx + w * 0.8, ry - w * 0.2, rx + w * 0.3, ry], PAL.high, 0.8); } };
  if (openS) rubble(3, px + 1, py + T - 2, T - 8, 7, 600);
  if (openN) rubble(2, px + 2, py - 5, T - 8, 6, 640);
  if (openE) rubble(2, px + T - 5, py + 6, 8, T - 14, 680);
  if (openW) rubble(2, px - 3, py + 6, 8, T - 14, 720);
  return ops;
}

/** Snow for the same masses (Holiday Mode): a cap hugging each top outline, a blue-white shade side, a bright lip, and a few icicles under the cliff face. */
export function hillSnowOps(x: number, y: number, mass: MassFn): Op[] {
  const ops: Op[] = [], r = (salt: number) => hash(x, y, salt);
  const poly = (pts: number[], c: number, a = 1) => ops.push({ k: 'poly', pts, c, a });
  const shift = (pts: number[], dx: number, dy: number, k: number, cx: number, cy: number) => pts.map((v, i) => (i % 2 ? cy + (v - cy) * k + dy : cx + (v - cx) * k + dx));
  hillShapes(x, y, mass).forEach((s, mi) => {
    poly(shift(s.top, 1, 2, 0.98, s.cx, s.cy), 0xdbe8f6);                                  // cold shaded edge
    poly(shift(s.top, -1.5, -2, 0.9, s.cx, s.cy), 0xf4f9ff);                               // the cap
    poly(shift(s.top, -3.5, -3.5, 0.55, s.cx, s.cy), 0xffffff, 0.95);                      // sparkle crown
    if (s.face) for (let k = 0; k < 3; k++) { const ix = s.cx - 12 + k * 11 + r(300 + k + mi * 3) * 5, iy = s.cy + 8 + s.up * 0.3, len = 4 + r(320 + k) * 8; if (r(330 + k) < 0.75) poly([ix, iy, ix + 3, iy, ix + 1.5, iy + len], 0xdff1ff, 0.95); }
  });
  return ops;
}

/** A natural boulder for a blocked rock tile (w = 1 or 2 tiles wide), replacing the old plain blocks: lumpy outline, a dark face under it, a lit upper-left facet, a crack. Row graphics, world px. */
export function rockOps(x: number, y: number, w: number, seed: number): Op[] {
  const ops: Op[] = [], r = (salt: number) => hash(x, y, 800 + salt) , poly = (pts: number[], c: number, a = 1) => ops.push({ k: 'poly', pts, c, a });
  const cx = (x + w / 2) * T + (r(1) - 0.5) * 3, cy = y * T + 9, rx = w * T * 0.5 - 2, ry = rx * (w === 1 ? 0.78 : 0.5);
  const top = blob(x, y, cx, cy, rx, ry, 12, 0.14, 810), face = faceBand(top, 13 + r(2) * 3);
  poly(face, PAL.dark); poly(face.map((v, i) => (i % 2 ? v - 3 : v)), PAL.shade, 0.8);
  poly(top, PAL.body);
  const sh = (pts: number[], dx: number, dy: number, k: number) => pts.map((v, i) => (i % 2 ? cy + (v - cy) * k + dy : cx + (v - cx) * k + dx));
  poly(sh(top, -2, -1.5, 0.8), PAL.mid, 0.9); poly(sh(top, -4, -3, 0.46), PAL.lit, 0.7 + seed * 0.2); poly(sh(top, 3, 2.5, 0.55), PAL.dark, 0.28);
  const a = r(3) * 6.28; ops.push({ k: 'line', x1: cx + Math.cos(a) * 3, y1: cy + Math.sin(a) * 2, x2: cx + Math.cos(a) * 3 + (r(4) - 0.5) * 9, y2: cy + Math.sin(a) * 2 + 3 + r(5) * 5, c: PAL.deep, a: 0.5, lw: 1 });
  return ops;
}
