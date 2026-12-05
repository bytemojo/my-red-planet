// Chunk 3c (optional part): a faint "unexplored" haze over the deep hills, so the far side of the map reads as unknown land nobody has charted.
// Pure data: `hillDistance` says how many tiles every hill tile is from open ground, `fogAlpha` turns that into a haze strength. world.ts paints and bakes it
// once. It only ever covers tiles nobody can stand on (distance >= 2), so it can never hide the player, the truck or anything walkable.
export const FOG_COLOR = 0x1b1030;           // dusky violet, dark enough to read as "unknown", not black
export const FOG_MAX = 0.5;                  // never fully opaque: the hill shapes stay visible underneath
export const FOG_START = 1.5;                // tiles from open ground where the haze begins
export const FOG_FULL = 6;                   // tiles from open ground where it reaches FOG_MAX

/** Distance (in tiles, Chebyshev, capped at `cap`) from every tile to the nearest NON-rock tile; 0 on open ground. Two-pass chamfer sweep, deterministic. */
export function hillDistance(isRock: (x: number, y: number) => boolean, w: number, h: number, cap = 12): number[][] {
  const d: number[][] = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => (isRock(x, y) ? cap : 0)));
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? cap : d[y][x]);   // outside the map is NOT open ground
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[y][x]) d[y][x] = Math.min(d[y][x], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1, at(x + 1, y - 1) + 1);
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) if (d[y][x]) d[y][x] = Math.min(d[y][x], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1, at(x - 1, y + 1) + 1);
  return d;
}

/** Haze strength 0..FOG_MAX for a (possibly fractional) tile distance: zero near open ground, smooth ramp, flat at the far end. */
export function fogAlpha(dist: number): number {
  const t = Math.max(0, Math.min(1, (dist - FOG_START) / (FOG_FULL - FOG_START)));
  return FOG_MAX * t * t * (3 - 2 * t);
}
