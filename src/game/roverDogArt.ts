// ROVER ART (dog character). PURE shape list (no Phaser, no DOM): dogShapes() returns filled polygons, back to front. The scene draws them with Graphics.fillPoints, cleared and redrawn each frame (like the rover glow); the preview page draws the same shapes on a canvas.
// Design: a REAL rover (box chassis, six wheels on a rocker-bogie, solar deck, RTG at the back, mast with a binocular camera head, sampling arm), with a dog's body language:
// camera head = head and eyes (looks at you, blinks, cocks to the side), small foldable antenna flaps = ears, whip antenna = wagging tail, sampling arm = nose and paw (sniffs the ground, waves when happy),
// chassis LED smile = tongue/grin. Excited: the mast, head and arm wiggle while the wheels stay planted. Sit: rear drops, nose up.
import type { Dog } from '../core/roverDog';
import { shakeAngle } from '../core/roverDog';

export interface Shape { pts: number[]; c: number; a: number }
export const COL = { white: 0xf1ebe0, whiteDk: 0xd3cabb, rust: 0xc9633b, rustDk: 0x8e3f27, dark: 0x2a2224, tire: 0x34292b, steel: 0xaab4be, steelDk: 0x6b7681, panel: 0x27386b, cyan: 0x5fe3ff, hi: 0xffffff, shadow: 0x000000 };

type Pt = [number, number];
const ell = (cx: number, cy: number, rx: number, ry: number, n = 18): Pt[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] as Pt; });
const cap = (a: Pt, b: Pt, w: number): Pt[] => { const dir = Math.atan2(b[1] - a[1], b[0] - a[0]), r = w / 2, pts: Pt[] = [];
  for (let i = 0; i <= 8; i++) { const t = dir - Math.PI / 2 + (i / 8) * Math.PI; pts.push([b[0] + Math.cos(t) * r, b[1] + Math.sin(t) * r]); }
  for (let i = 0; i <= 8; i++) { const t = dir + Math.PI / 2 + (i / 8) * Math.PI; pts.push([a[0] + Math.cos(t) * r, a[1] + Math.sin(t) * r]); } return pts; };
const rrect = (x0: number, y0: number, x1: number, y1: number, r: number): Pt[] => { const pts: Pt[] = [], c: [number, number, number][] = [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]];
  for (const [cx, cy, d0] of c) for (let i = 0; i <= 5; i++) { const t = ((d0 + (i / 5) * 90) * Math.PI) / 180; pts.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]); } return pts; };
const rot = (pts: Pt[], px: number, py: number, ang: number): Pt[] => { const c = Math.cos(ang), s = Math.sin(ang); return pts.map(([x, y]) => [px + (x - px) * c - (y - py) * s, py + (x - px) * s + (y - py) * c] as Pt); };

/** All shapes for one frame, in WORLD pixels. (d.x,d.y) is the ground point under the middle wheels; the rover faces right in local space and mirrors for face = -1. About 50 px long, 40 px tall with the mast up. */
export function dogShapes(d: Dog, reduced = false): Shape[] {
  const out: Shape[] = [], P = d.p, clock = d.clock;
  // f = eased facing (+1 right .. -1 left). The whole body swings through a narrow side-on squeeze while it turns round, so it never snaps flat from one side to the other.
  const f = Math.abs(d.turn) < 0.3 ? (d.turn < 0 ? -0.3 : 0.3) : d.turn, turnK = 1 - Math.abs(d.turn); // never thinner than 0.3: it reads as a 3/4 turn, not a flipping card
  const push = (pts: Pt[], c: number, a = 1) => { out.push({ pts: pts.flatMap(([x, y]) => [d.x + x * f, d.y + y]), c, a }); };
  const sp = Math.min(1, d.spd / 70), bob = Math.sin(d.travelled * 0.33) * 0.8 * sp + turnK * -0.8; // suspension: the body rides the bumps in step with the wheels, and dips a touch while turning
  const lift = P.lift, sit = P.sit, sitAng = -0.42 * sit + d.pitch + Math.sin(d.travelled * 0.21 + 1) * 0.018 * sp; // sitting rocks the whole rover back about the rear wheel; hopping lifts it
  const body = (pts: Pt[]): Pt[] => rot(pts.map(([x, y]) => [x, y - lift + bob + sit * 1.2] as Pt), -13, 0, sitAng);
  const sa = shakeAngle(d, reduced), mid: Pt = [-8, -10];
  const chassis = (pts: Pt[]) => body(rot(pts, mid[0], mid[1], sa * 0.3));           // the box rolls a little when the front wiggles
  const spin = d.travelled / 4.7; // wheel radius 4.7 px: the wheels roll exactly as far as the rover travels, so nothing slides

  push(ell(0, 1, 22 - lift * 0.8, 4.4 - lift * 0.2), COL.shadow, 0.28);             // shadow stays on the ground

  // far-side wheels (darker), rocker-bogie struts, RTG
  const wheel = (x: number, far: boolean) => { const y = -4.6; push(body(ell(x, y, 4.7, 4.7, 16)), COL.tire, far ? 0.75 : 1);
    push(body(ell(x, y, 2.6, 2.6, 10)), far ? COL.steelDk : COL.steel);
    for (let i = 0; i < 3; i++) { const a = spin + (i * Math.PI * 2) / 3; push(body(cap([x + Math.cos(a) * 1, y + Math.sin(a) * 1], [x + Math.cos(a) * 4.1, y + Math.sin(a) * 4.1], 1.3)), far ? COL.steelDk : COL.dark, far ? 0.7 : 1); }
    push(body(ell(x, y, 1, 1, 6)), COL.dark); };
  [-10, 1, 13].forEach(x => wheel(x, true));
  push(body(cap([-12, -4.6], [-6, -11], 1.8)), COL.steelDk); push(body(cap([0, -4.6], [-6, -11], 1.8)), COL.steelDk); push(body(cap([12, -4.6], [6, -11], 1.8)), COL.steelDk);
  push(chassis(rrect(-23, -19, -16, -11.5, 1.6)), COL.steelDk);                       // RTG (the real rover's power unit), finned
  for (let i = 0; i < 3; i++) push(chassis(rrect(-22.2 + i * 2.2, -19.6, -21.2 + i * 2.2, -10.9, 0.3)), COL.dark, 0.7);

  // whip antenna tail: wags with joy
  const wagA = Math.sin(clock * (8 + P.wag * 10)) * (0.15 + P.wag * 0.6);
  const tb: Pt = [-19.5, -19.5], t1: Pt = [tb[0] - Math.cos(1.15 + wagA) * 8, tb[1] - Math.sin(1.15 + wagA) * 8], t2: Pt = [t1[0] - Math.cos(0.55 + wagA * 1.5) * 6, t1[1] - Math.sin(0.55 + wagA * 1.5) * 6];
  push(chassis(cap(tb, t1, 1.8)), COL.steelDk); push(chassis(cap(t1, t2, 1.4)), COL.steelDk); push(chassis(ell(t2[0], t2[1], 2.1 + P.wag * 0.7, 2.1 + P.wag * 0.7, 10)), COL.cyan);

  // chassis: warm white box, rust accent stripe, panel seams, solar deck on top
  push(chassis(rrect(-17, -21, 15, -9.5, 3)), COL.white);
  push(chassis(rrect(-17, -12, 15, -9.5, 1.2)), COL.rust);                            // rust skirt
  push(chassis(rrect(-14, -19.4, -5, -13.6, 1)), COL.whiteDk);                         // side hatch panel
  push(chassis(rrect(-13, -18.4, -6, -14.6, 0.6)), COL.white);
  push(chassis(rrect(-3, -19.4, 4, -13.6, 1)), COL.whiteDk);
  push(chassis(rrect(-14, -23.6, 2, -21, 1.2)), COL.panel);                            // solar deck
  push(chassis(rrect(-12.6, -23, 0.6, -22.2, 0.3)), COL.cyan, 0.85);
  // front face: dark bumper "snout" plate with an LED smile that widens when happy (the tongue)
  push(chassis(rrect(12, -19, 16.2, -11.6, 1.6)), COL.dark);
  const sm = 0.6 + P.tongue * 0.9; const smile: Pt[] = Array.from({ length: 7 }, (_, i) => { const u = i / 6, x = 13.2 - 0.0 + u * 2.0, y = -15.4 + Math.sin(u * Math.PI) * sm; return [x, y] as Pt; });
  for (let i = 0; i < smile.length - 1; i++) push(chassis(cap(smile[i], smile[i + 1], 0.9)), COL.cyan, 0.65 + 0.35 * P.tongue);

  // sampling arm: the nose and paw. Tucked under the front; reaches the ground to sniff and scan; waves when excited.
  const sh: Pt = [13.5, -10.5], reach = P.scan, wave = Math.sin(clock * 14) * 2.4 * P.shake;
  const tipX = 22 + reach * 6, tipY = -8 + reach * 8.2 + wave + (P.tilt > 0.3 ? 1.5 : 0), el: Pt = [18.5, -7.4 - reach * 0.6 + wave * 0.4];
  push(chassis(cap(sh, el, 2.2)), COL.steel); push(chassis(cap(el, [tipX, tipY], 1.8)), COL.steelDk);
  push(chassis(ell(sh[0], sh[1], 1.9, 1.9, 8)), COL.rust); push(chassis(ell(el[0], el[1], 1.5, 1.5, 8)), COL.rust);
  push(chassis([[tipX - 1.6, tipY - 1.2], [tipX + 2.2, tipY], [tipX - 1.6, tipY + 1.6]]), COL.rust);   // scoop claw

  // near-side wheels over the struts
  push(body(cap([-12, -4.6], [-6, -11], 2)), COL.steel); push(body(cap([0, -4.6], [-6, -11], 2)), COL.steel); push(body(cap([12, -4.6], [6, -11], 2)), COL.steel);
  [-13, -2, 10].forEach(x => wheel(x, false));

  // mast + camera head: the dog's head. Wiggles with shake, lowers to sniff (tilt > 0), cocks back when curious (tilt < 0).
  const nb: Pt = [6, -21], ang = P.tilt * 1.25 + sa + turnK * 0.22, // the head leads into a turn, like a dog looking where it is going next
     mast = (pts: Pt[]) => body(rot(pts, nb[0], nb[1], ang)), neckTop: Pt = [8.2, -33];
  push(mast(cap([6.2, -21], neckTop, 3.4)), COL.steel); push(mast(cap([6.2, -25.5], [7.2, -29], 4.6)), COL.rust, 0.0);
  push(mast(ell(6.6, -25, 2.6, 1.3, 10)), COL.rust); push(mast(ell(7.6, -29.4, 2.3, 1.1, 10)), COL.rust);   // neck rings
  // ears: foldable antenna flaps behind the lenses. Droop back when relaxed, perk up when alert.
  const ear = (bx: number, by: number, s: number, c: number) => { const a = -(1 - P.ears) * 1.7 + P.ears * 0.12 + Math.sin(clock * 7 + bx) * 0.06 * (0.3 + P.shake);
    return { pts: rot([[bx, by], [bx - 3 * s, by - 7 * s], [bx - 1 * s, by - 10 * s], [bx + 2.4 * s, by - 7 * s]] as Pt[], bx, by, a), c }; };
  const e1 = ear(8.6, -38.4, 0.95, COL.rustDk); push(mast(e1.pts), e1.c);
  push(mast(cap([4.8, -35], [13, -35], 9)), COL.white);                                   // head housing (binocular bar)
  push(mast(cap([4.8, -37.6], [13, -37.6], 2.4)), COL.rust);                              // brow cap
  // eyes: two big camera lenses on short tubes; far one smaller and behind. Pupils track the target; blink squashes them.
  const bl = 1 - P.blink * 0.88, lx = P.look.x * f * 0.9, ly = P.look.y * 0.8;
  push(mast(ell(15.4, -35.6, 4.3, 4.3 * bl)), COL.steelDk); push(mast(ell(15.6, -35.6, 3.5, 3.5 * bl)), COL.dark);
  push(mast(ell(16 + lx * 0.5, -35.6 + ly * 0.5, 2, 2 * bl, 10)), COL.cyan, 0.95); push(mast(ell(16.6 + lx * 0.5, -36.6 + ly * 0.5, 0.9, 0.9 * bl, 8)), COL.hi);
  push(mast(ell(10.6, -34.8, 5.2, 5.2 * bl)), COL.steel); push(mast(ell(10.9, -34.8, 4.3, 4.3 * bl)), COL.dark);
  push(mast(ell(11.6 + lx, -34.8 + ly, 2.4, 2.4 * bl, 10)), COL.cyan, 0.95); push(mast(ell(12.5 + lx, -36 + ly, 1.1, 1.1 * bl, 8)), COL.hi);
  const e2 = ear(5.4, -38.6, 1.0, COL.rust); push(mast(e2.pts), e2.c);

  // scan: glow where the claw touches the ground, a faint beam from the nose plate, and rising sparkles
  if (P.scan > 0.05) { const gx = tipX + 0, gy = 0.5; push(chassis([[tipX, tipY], [gx - 5, gy], [gx + 5, gy]]), COL.cyan, 0.35 * P.scan);
    for (let i = 0; i < 4; i++) { const k = (clock * 1.6 + i * 0.25) % 1; out.push({ pts: ell(0, 0, 1, 1, 6).flatMap(([x, y]) => [d.x + (gx + (i - 1.5) * 3.2 + x) * f, d.y - 1 - k * 9 + y]), c: COL.cyan, a: 0.9 * (1 - k) * P.scan }); } }
  return out;
}
