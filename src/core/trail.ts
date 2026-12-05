// DUST + TRACKS for anything that drives on the Martian ground (the rover pup and the truck). PURE: no Phaser, no DOM, deterministic with the rnd you pass.
// feed() each frame with the vehicle's FEET position. It lays tread marks every `stepPx` of real travel (so tracks are as dense as the distance covered, never per frame)
// and puffs a little rust-coloured dust from the rear wheels while it moves fast enough. Marks fade away slowly, puffs rise, spread and fade fast.
// Reduced motion: no puffs (they are motion), tracks still appear (they are static).
export interface Mark { x: number; y: number; ang: number; age: number; life: number; len: number; w: number }
export interface Puff { x: number; y: number; vx: number; vy: number; age: number; life: number; r0: number; r1: number; a: number }
export interface TrackSpec {
  /** one track per entry: sideways offset in px from the centre line */ offsets: readonly number[];
  stepPx: number; len: number; w: number; life: number;
  /** puff every this many px of travel, only above minSpeed (px/s) */ puffEvery: number; minSpeed: number;
  puffR: readonly [number, number]; puffLife: number; puffAlpha: number; rear: number;
}
/** The rover pup: two small tracks close together (six small wheels). */
export const ROVER_TRACK: TrackSpec = { offsets: [-3.2, 3.2], stepPx: 5, len: 4, w: 1.8, life: 22, puffEvery: 13, minSpeed: 22, puffR: [1.6, 4.6], puffLife: 0.7, puffAlpha: 0.46, rear: 12 };
/** The truck: two wide tyre tracks. */
export const TRUCK_TRACK: TrackSpec = { offsets: [-9, 9], stepPx: 7, len: 6, w: 3.2, life: 30, puffEvery: 9, minSpeed: 30, puffR: [2.4, 7.5], puffLife: 0.9, puffAlpha: 0.5, rear: 22 };
export const MAX_MARKS = 220, MAX_PUFFS = 70;
export interface Trail { marks: Mark[]; puffs: Puff[]; last: Record<string, { x: number; y: number; acc: number; pacc: number; hd: number }> }
export const newTrail = (): Trail => ({ marks: [], puffs: [], last: {} });
export type Rnd = () => number;

/** Report the vehicle's feet position after dt seconds. Safe to call every frame; a jump bigger than 80 px (a load or teleport) just restarts the line. */
export function feed(tr: Trail, id: string, spec: TrackSpec, x: number, y: number, dt: number, rnd: Rnd, reduced = false): void {
  const l = tr.last[id]; if (!l) { tr.last[id] = { x, y, acc: 0, pacc: 0, hd: 0 }; return; }
  const dx = x - l.x, dy = y - l.y, d = Math.hypot(dx, dy);
  if (d > 80) { tr.last[id] = { x, y, acc: 0, pacc: 0, hd: l.hd }; return; }
  if (d < 0.01) return;
  const spd = dt > 0 ? d / dt : 0, tgt = Math.atan2(dy, dx); let df = tgt - l.hd; df = Math.atan2(Math.sin(df), Math.cos(df)); l.hd += df * Math.min(1, dt * 12);
  const ux = Math.cos(l.hd), uy = Math.sin(l.hd); l.acc += d; l.pacc += d;
  while (l.acc >= spec.stepPx) { l.acc -= spec.stepPx; const bx = x - ux * l.acc, by = y - uy * l.acc;
    for (const o of spec.offsets) { tr.marks.push({ x: bx - uy * o, y: by + ux * o, ang: l.hd, age: 0, life: spec.life, len: spec.len, w: spec.w }); }
  }
  while (l.pacc >= spec.puffEvery) { l.pacc -= spec.puffEvery; if (reduced || spd < spec.minSpeed) continue;
    const o = spec.offsets[Math.floor(rnd() * spec.offsets.length)] ?? 0;
    tr.puffs.push({ x: x - ux * spec.rear - uy * o, y: y - uy * spec.rear + ux * o - 1, vx: -ux * (4 + rnd() * 8) + (rnd() - 0.5) * 8, vy: -(7 + rnd() * 9), age: 0, life: spec.puffLife * (0.8 + rnd() * 0.5), r0: spec.puffR[0], r1: spec.puffR[1] * (0.8 + rnd() * 0.4), a: spec.puffAlpha * (0.8 + rnd() * 0.4) });
  }
  l.x = x; l.y = y;
  while (tr.marks.length > MAX_MARKS) tr.marks.shift(); while (tr.puffs.length > MAX_PUFFS) tr.puffs.shift();
}
/** Age everything and drop what has faded. */
export function stepTrail(tr: Trail, dt: number): void {
  for (const m of tr.marks) m.age += dt; for (const p of tr.puffs) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - Math.min(1, dt * 1.6); p.vy *= 1 - Math.min(1, dt * 1.2); }
  tr.marks = tr.marks.filter(m => m.age < m.life); tr.puffs = tr.puffs.filter(p => p.age < p.life);
}
/** 0..1: tread marks fade in over their first 0.15 s, hold, then fade out over the last 60% of their life. */
export const markFade = (m: Mark): number => { const u = m.age / m.life; return Math.min(1, m.age / 0.15) * (u < 0.4 ? 1 : Math.max(0, 1 - (u - 0.4) / 0.6)); };
/** Puff radius and alpha at its age: grows, then fades out. */
export const puffLook = (p: Puff): { r: number; a: number } => { const u = Math.min(1, p.age / p.life); return { r: p.r0 + (p.r1 - p.r0) * Math.sqrt(u), a: p.a * (1 - u) * Math.min(1, p.age / 0.06) }; };
