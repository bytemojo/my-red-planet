// Holiday Mode, Part 2a: WHERE the Christmas decorations go. Pure data (no Phaser), so tests/holiday-decor.test.ts can check it against the real map.
// The tree stands in the free south-west corner of the Rec Room (interior x24-28, y13-17): tiles (24,16) and (24,17), 1 x 2 tiles. Those tiles are open floor
// that is in no interaction zone and under no marker, and the decoration adds NO collision (Holiday Mode is purely visual), so no walking route changes.
// The base is NOT expanded. Everything is drawn inside the tile footprint below (pixel coordinates are relative to its top-left corner).

export const TREE_TILE = { x: 24, y: 16, w: 1, h: 2 } as const;
/** Size of the drawing area in pixels. It is 32 wide (one tile) and 50 tall, NOT 64: the south wall's front face is drawn 14 px up over the last floor row
 *  (world.ts: HG = 14), so the visible floor of tile row 17 ends at y = 18*32 - 14 = 562 and anything lower is hidden behind the wall. */
export const WALL_FACE_PX = 14;
export const TREE_BOX = { w: 32, h: 50 } as const;
/** Every tile the decoration covers (the test checks each one is free, inside the Rec Room and clear of zones and markers). */
export const decorTiles = (): [number, number][] => {
  const out: [number, number][] = [];
  for (let j = 0; j < TREE_TILE.h; j++) for (let i = 0; i < TREE_TILE.w; i++) out.push([TREE_TILE.x + i, TREE_TILE.y + j]);
  return out;
};

export const XMAS_GREEN = { dark: 0x1f6b3a, mid: 0x2f8f4a, light: 0x5fcf72 } as const;
/** Three tiers of the (artificial, metal-framed) tree: top y, number of 2px rows, half-width of the first row. Each row grows one pixel per side. */
export const TIERS = [{ top: 5, rows: 4, half: 2 }, { top: 12, rows: 5, half: 4 }, { top: 21, rows: 6, half: 6 }] as const;
/** Presents under the tree: x, y, w, h (box) and the colours of the box and its ribbon. Back to front. */
export const PRESENTS: { x: number; y: number; w: number; h: number; box: number; ribbon: number }[] = [
  { x: 23, y: 37, w: 8, h: 13, box: 0x2fae5a, ribbon: 0xffffff },
  { x: 1, y: 40, w: 9, h: 10, box: 0xd8353a, ribbon: 0xffffff },
  { x: 17, y: 42, w: 8, h: 8, box: 0xf2b630, ribbon: 0xd8353a },
  { x: 9, y: 44, w: 8, h: 6, box: 0x3c7be0, ribbon: 0xffd84a },
  { x: 15, y: 46, w: 7, h: 4, box: 0x8f5fd0, ribbon: 0xffb3c7 },
];
/** Baubles (2 x 2 px): x, y, colour. Computed from the tiers so they always hang on the branches. */
export function baublePoints(): [number, number, number][] {
  const cols = [0xd8353a, 0xffd84a, 0x4aa0ff], pts: [number, number, number][] = [];
  let n = 0;
  for (const t of TIERS) for (let j = 1; j < t.rows; j += 2, n++) {
    const half = t.half + j, reach = Math.max(0, half - 3), x = 15 + (n % 2 ? 1 : -1) * Math.round(reach * ((n % 3) + 1) / 3);
    pts.push([x, t.top + j * 2 + 1, cols[n % cols.length]]);
  }
  return pts;
}
/** Twinkling LED bulbs (never a flame: owner rule). Computed from the tiers so they always sit on the branches. */
export function lightPoints(): [number, number][] {
  const pts: [number, number][] = [];
  for (const t of TIERS) for (const j of [1, Math.floor(t.rows / 2), t.rows - 1]) {
    const half = t.half + j, y = t.top + j * 2;
    pts.push([16 - (half - 2), y], [16 + (half - 3), y]);
    if (j % 2 === 1) pts.push([15, y]);
  }
  return pts;
}
export const LIGHT_COLORS = [0xff4d4d, 0xffd84a, 0x5ad1ff, 0x6bff8a] as const;
