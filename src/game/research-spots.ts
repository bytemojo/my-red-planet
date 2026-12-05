// Chunk 4: WHERE the research glints are. Pure and deterministic (same map, same spots, forever): picked from the outdoor layout so every spot is walkable open ground
// with a free tile all round it, clear of the base, the landmarks and the truck bay, spread out (never two within SEP tiles), with every kind in the mix.
// Near spots are a short walk from the airlock; far spots are out where the truck is needed (and pay FAR_BONUS more XP).
import type { ResearchSpot, SpotKind } from '../core/research';
import { FAR_BONUS, KIND_XP, factIdFor } from '../core/research';
import { H, LANDMARKS, PLAYER_START, W, ALL_CRATERS, type buildLayout } from './layout';
import { hash } from './ground';

export const SPOT_COUNT = 30, SEP = 9, FAR_TILES = 40;
type Layout = ReturnType<typeof buildLayout>;
const KINDS: SpotKind[] = ['ice', 'crater', 'rock', 'dune', 'dust'];
export const distFromStart = (x: number, y: number): number => Math.hypot(x - PLAYER_START.x, y - PLAYER_START.y);

export function buildResearchSpots(L: Layout): ResearchSpot[] {
  const free = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && !L.blocked[y][x] && !L.inside[y][x];
  const roomy = (x: number, y: number) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!free(x + dx, y + dy)) return false; return true; };
  const nearLandmark = (x: number, y: number) => LANDMARKS.some(l => x >= l.x0 - 2 && x <= l.x1 + 2 && y >= l.y0 - 2 && y <= l.y1 + 2) || (x >= 38 && x <= 43 && y >= 7 && y <= 28);
  const kindAt = (x: number, y: number): SpotKind | null => {
    const t = L.terrain[y][x];
    if (t === 'pad' || t === 'hill' || t === 'rim') return null;
    if (t === 'crater') return ALL_CRATERS.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) <= Math.max(1.2, r * 0.45)) ? 'ice' : 'crater';
    if (t === 'dune') return 'dune';
    if (t === 'rockfield') return 'rock';
    return hash(x, y, 910) < 0.5 ? 'dust' : 'rock';
  };
  const pool = new Map<SpotKind, [number, number][]>(KINDS.map(k => [k, []]));
  for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) {
    if (!free(x, y) || !roomy(x, y) || nearLandmark(x, y) || distFromStart(x, y) < 8) continue;
    const k = kindAt(x, y); if (k) pool.get(k)!.push([x, y]);
  }
  for (const [k, list] of pool) list.sort((a, b) => hash(a[0], a[1], 920 + KINDS.indexOf(k)) - hash(b[0], b[1], 920 + KINDS.indexOf(k)));
  const chosen: ResearchSpot[] = []; let guard = 0;
  const ok = (x: number, y: number) => chosen.every(c => Math.hypot(c.x - x, c.y - y) >= SEP);
  const cursor = new Map<SpotKind, number>(KINDS.map(k => [k, 0]));
  while (chosen.length < SPOT_COUNT && guard++ < 400) {              // round-robin over the kinds so the mix stays even
    const k = KINDS[chosen.length % KINDS.length], list = pool.get(k)!; let i = cursor.get(k)!; let placed = false;
    while (i < list.length) { const [x, y] = list[i++]; if (ok(x, y)) { chosen.push({ id: `rs-${x}-${y}`, x, y, kind: k, xp: KIND_XP[k] + (distFromStart(x, y) > FAR_TILES ? FAR_BONUS : 0), factId: factIdFor(k, x, y) }); placed = true; break; } }
    cursor.set(k, i); if (!placed && KINDS.every(kk => cursor.get(kk)! >= pool.get(kk)!.length)) break;
  }
  return chosen;
}
