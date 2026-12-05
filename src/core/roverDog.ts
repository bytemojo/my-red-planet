// ROVER DOG BEHAVIOUR. PURE (no Phaser, no DOM). The rover acts like a happy ute dog once David has fixed it (flags.rover_fixed).
// Outside + you nearby: it notices you, dashes over, runs excited circles round you (upper body shaking), then trots after you and sits when you stop.
// You go back inside: it trots to a research spot and goes back to sniffing and scanning the surface. No energy cost, nothing to manage, no punishment.
// Movement is plain steering with collision through env.blocked (the scene's blockedAt). Long trips home can use pathToClosestReachable (see HANDOFF).
export const T = 32;
export interface Vec { x: number; y: number }
export type DogMode = 'research' | 'trot' | 'notice' | 'dash' | 'excited' | 'follow' | 'sit';
export const LOSE_R = 14 * T; // you went far away: it stops following and goes back to its research
export const NOTICE_R = 9 * T, EXCITED_R = 3.5 * T, FOLLOW_GAP = 2.4 * T, ORBIT_R = 38, EXCITED_SECS = 7, TROT = 48, DASH = 100, FOLLOW_MAX = 112;
export const ACCEL = 260, BRAKE = 420; // px/s^2: a wheeled rover eases up to speed and brakes, it does not teleport between speeds
export const EXC_MAX = 150, EXC_ACC = 600; // the circling chase: top speed and how fast it gets there
export const RESEARCH_SECS = { sniff: 1.8, scan: 4.2, look: 5.2 } as const; // cumulative end times of each research phase

export interface DogPose { ears: number; tilt: number; wag: number; tongue: number; shake: number; sit: number; scan: number; lift: number; look: Vec; blink: number }
export interface Dog {
  x: number; y: number; mode: DogMode; t: number; clock: number; face: 1 | -1;
  spot: number; target: Vec | null; bonded: boolean; orbitA: number; orbitDir: 1 | -1; excitedFor: number; burstT: number;
  trail: Vec[]; trailT: number; stillT: number; lastP: Vec; yipT: number; yipNow: boolean; blinkT: number; travelled: number; p: DogPose;
  /** Natural motion state: ground speed px/s (eased, so it speeds up and brakes), heading in radians (eased), turn -1..1 (eased face: the body narrows as it swings round, no instant flip), pitch rad (nose lifts on a start, dips on a stop). */
  spd: number; heading: number; turn: number; pitch: number;
}
export interface DogEnv { player: Vec; outside: boolean; blocked: (x: number, y: number) => boolean; spots: readonly Vec[] }
export type Rnd = () => number;

export const newDog = (x: number, y: number): Dog => ({ x, y, mode: 'research', t: 0, clock: 0, face: 1, spot: 0, target: null, bonded: false, orbitA: 0, orbitDir: 1, excitedFor: 0, burstT: 9,
  trail: [], trailT: 0, stillT: 0, lastP: { x, y }, yipT: 1, yipNow: false, blinkT: 2, travelled: 0, spd: 0, heading: 0, turn: 1, pitch: 0,
  p: { ears: 0.4, tilt: 0, wag: 0.2, tongue: 0, shake: 0, sit: 0, scan: 0, lift: 0, look: { x: 0, y: 0 }, blink: 0 } });

const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
const approach = (v: number, to: number, rate: number, dt: number) => v + (to - v) * Math.min(1, rate * dt);
const bodyHit = (env: DogEnv, x: number, y: number) => env.blocked(x - 8, y) || env.blocked(x + 8, y) || env.blocked(x, y - 3);

/** Drive toward (tx,ty) with a speed LIMIT of `speed` px/s: accelerates, slows down on arrival, slides along walls (x then y, like the player). Returns the distance moved. */
export function moveToward(d: Dog, env: DogEnv, tx: number, ty: number, speed: number, dt: number): number {
  const dx = tx - d.x, dy = ty - d.y, len = Math.hypot(dx, dy);
  const want = len < 1 ? 0 : Math.min(speed, len * 5), a = (want > d.spd ? ACCEL : BRAKE) * dt;
  d.spd += Math.max(-a, Math.min(a, want - d.spd));
  if (len < 0.5 || d.spd < 0.5) return 0;
  const step = Math.min(len, d.spd * dt), sx = dx / len * step, sy = dy / len * step; let moved = 0;
  if (!bodyHit(env, d.x + sx, d.y)) { d.x += sx; moved += Math.abs(sx); }
  if (!bodyHit(env, d.x, d.y + sy)) { d.y += sy; moved += Math.abs(sy); }
  if (Math.abs(sx) > 0.05) d.face = sx > 0 ? 1 : -1;
  if (moved === 0) d.spd *= 0.5; // bumped a wall: lose speed
  d.travelled += moved; return moved;
}

const nearestSpot = (d: Dog, spots: readonly Vec[]): number => { let b = 0, bd = Infinity; spots.forEach((s, i) => { const q = dist(s, d); if (q < bd) { bd = q; b = i; } }); return b; };
const setMode = (d: Dog, m: DogMode) => { d.mode = m; d.t = 0; };

export function stepDog(d: Dog, env: DogEnv, dt: number, rnd: Rnd): Dog {
  const x0 = d.x, y0 = d.y, spd0 = d.spd;
  d.clock += dt; d.t += dt; d.yipNow = false; d.blinkT -= dt;
  if (d.blinkT < 0) { d.blinkT = 2 + rnd() * 3; d.p.blink = 1; } d.p.blink = approach(d.p.blink, 0, 14, dt);
  // the player's trail (position 0.8 s ago is where the dog heads when following)
  d.trailT += dt; if (d.trailT >= 0.1) { d.trailT = 0; d.trail.push({ x: env.player.x, y: env.player.y }); if (d.trail.length > 9) d.trail.shift(); }
  const pd = dist(env.player, d.lastP); d.lastP = { x: env.player.x, y: env.player.y }; d.stillT = pd < 0.4 ? d.stillT + dt : 0;
  const dd = dist(env.player, d);
  const yip = () => { d.yipNow = true; d.yipT = 1.3 + rnd() * 1.2; };

  if (!env.outside) { // you are in the base: back to the research job
    if (d.bonded || d.mode === 'follow' || d.mode === 'sit' || d.mode === 'excited' || d.mode === 'dash' || d.mode === 'notice') { d.bonded = false; d.spot = nearestSpot(d, env.spots); setMode(d, 'trot'); }
  } else if ((d.mode === 'research' || d.mode === 'trot') && dd < NOTICE_R) { setMode(d, 'notice'); }

  let want: Partial<DogPose> = {}, lift = 0;
  const lookAt = (): Vec => ({ x: Math.max(-1, Math.min(1, (env.player.x - d.x) / 80)), y: Math.max(-1, Math.min(1, (env.player.y - d.y) / 80)) });
  switch (d.mode) {
    case 'research': {
      const s = RESEARCH_SECS, ph = d.t < s.sniff ? 'sniff' : d.t < s.scan ? 'scan' : 'look';
      if (ph === 'sniff') { want = { tilt: 0.55, ears: 0.3, wag: 0.15, scan: 0 }; lift = Math.abs(Math.sin(d.clock * 9)) * 0.8; }
      else if (ph === 'scan') want = { tilt: 0.6, ears: 0.35, wag: 0.1, scan: 1, shake: 0.18 };
      else want = { tilt: -0.2, ears: 0.9, wag: 0.3, scan: 0 };
      if (d.t >= s.look) { d.spot = (d.spot + 1 + Math.floor(rnd() * Math.max(1, env.spots.length - 1))) % Math.max(1, env.spots.length); setMode(d, 'trot'); }
      d.p.look = { x: d.face * 0.4, y: 0.5 }; break;
    }
    case 'trot': {
      const s = env.spots[d.spot] ?? { x: d.x, y: d.y }; const m = moveToward(d, env, s.x, s.y, TROT, dt);
      want = { tilt: 0.05, ears: 0.45, wag: 0.4, scan: 0 }; lift = m > 0 ? Math.abs(Math.sin(d.clock * 10)) * 1.2 : 0;
      if (dist(d, s) < 3 || (m < 0.01 && d.t > 1)) setMode(d, 'research'); d.p.look = { x: d.face * 0.5, y: 0.2 }; break;
    }
    case 'notice': { // head up, ears up, a curious little head-tilt, facing you
      d.face = env.player.x >= d.x ? 1 : -1; want = { ears: 1, tilt: -0.18 + Math.sin(d.clock * 6) * 0.1, wag: 0.5, scan: 0 };
      if (d.t > 0.9) setMode(d, dd > EXCITED_R ? 'dash' : 'excited'); if ((d.mode as DogMode) === 'excited') { d.orbitA = Math.atan2(d.y - env.player.y, d.x - env.player.x); d.excitedFor = 0; yip(); }
      d.p.look = lookAt(); break;
    }
    case 'dash': {
      moveToward(d, env, env.player.x, env.player.y, DASH, dt); want = { ears: 0.15, tilt: 0.1, wag: 1, tongue: 1, scan: 0 }; lift = Math.abs(Math.sin(d.clock * 12)) * 2;
      if (dist(d, env.player) < EXCITED_R * 0.9) { d.orbitA = Math.atan2(d.y - env.player.y, d.x - env.player.x); d.excitedFor = 0; d.orbitDir = rnd() < 0.5 ? 1 : -1; setMode(d, 'excited'); yip(); }
      d.p.look = lookAt(); break;
    }
    case 'excited': { // zoomies: circles round you, upper body shaking, little hops and yips
      d.excitedFor += dt; if (Math.floor(d.t / 3.5) !== Math.floor((d.t - dt) / 3.5)) d.orbitDir = d.orbitDir === 1 ? -1 : 1;
      d.orbitA += d.orbitDir * 3.4 * dt; const tx = env.player.x + Math.cos(d.orbitA) * ORBIT_R, ty = env.player.y + Math.sin(d.orbitA) * ORBIT_R * 0.65;
      // chase the orbit point with the same speed limits as everything else: it swings into the circle, it does not lurch onto it
      const ex = tx - d.x, ey = ty - d.y, el = Math.hypot(ex, ey), wantS = Math.min(EXC_MAX, el * 9), aE = (wantS > d.spd ? EXC_ACC : BRAKE) * dt;
      d.spd += Math.max(-aE, Math.min(aE, wantS - d.spd)); const stepE = el > 0 ? Math.min(el, d.spd * dt) : 0;
      const nx = el > 0 ? d.x + ex / el * stepE : d.x, ny = el > 0 ? d.y + ey / el * stepE : d.y;
      if (bodyHit(env, nx, ny)) d.orbitDir = d.orbitDir === 1 ? -1 : 1; else { d.travelled += Math.hypot(nx - d.x, ny - d.y); if (Math.abs(nx - d.x) > 0.05) d.face = nx > d.x ? 1 : -1; d.x = nx; d.y = ny; }
      want = { ears: 0.8, tilt: 0.05, wag: 1, tongue: 1, shake: 1, scan: 0 }; lift = Math.abs(Math.sin(d.clock * 9)) * 5;
      d.yipT -= dt; if (d.yipT <= 0) yip(); d.p.look = lookAt();
      if (d.excitedFor > EXCITED_SECS) { d.bonded = true; setMode(d, 'follow'); } else if (dd > EXCITED_R * 2.4) { d.bonded = true; setMode(d, 'follow'); }
      break;
    }
    case 'follow': {
      if (dd > LOSE_R) { d.bonded = false; d.spot = nearestSpot(d, env.spots); setMode(d, 'trot'); break; }
      d.burstT -= dt; const tr = d.trail.length > 7 ? d.trail[Math.max(0, d.trail.length - 8)] : env.player;
      const gap = dd; let m = 0;
      if (gap > FOLLOW_GAP) { const sp = Math.min(FOLLOW_MAX, 40 + (gap - FOLLOW_GAP) * 2.6); m = moveToward(d, env, tr.x, tr.y, sp, dt); }
      want = { ears: 0.55, tilt: 0, wag: 0.7, tongue: gap > FOLLOW_GAP * 1.5 ? 0.8 : 0.25, scan: 0 }; lift = m > 0 ? Math.abs(Math.sin(d.clock * 11)) * 1.6 : 0;
      d.p.look = lookAt(); if (m === 0 && gap <= FOLLOW_GAP) d.face = env.player.x >= d.x ? 1 : -1;
      if (gap <= FOLLOW_GAP * 1.3 && d.stillT > 1.5) setMode(d, 'sit');
      else if (gap <= FOLLOW_GAP * 1.6 && d.burstT <= 0 && pd > 0.4) { d.burstT = 8 + rnd() * 5; d.excitedFor = EXCITED_SECS - 2.5; d.orbitA = Math.atan2(d.y - env.player.y, d.x - env.player.x); setMode(d, 'excited'); yip(); }
      break;
    }
    case 'sit': {
      want = { ears: 0.6, tilt: -0.08, wag: 0.9, tongue: d.t > 0.6 ? 0.7 : 0, scan: 0 }; d.face = env.player.x >= d.x ? 1 : -1; d.p.look = lookAt();
      if (dd > FOLLOW_GAP * 1.8 || d.stillT < 0.2) setMode(d, 'follow'); break;
    }
  }
  // natural motion bookkeeping: real ground speed, heading, the turn-round, and pitch from acceleration
  const moved = Math.hypot(d.x - x0, d.y - y0), meas = dt > 0 ? moved / dt : 0;
  if (d.mode === 'excited') d.spd = approach(d.spd, meas, 12, dt); else if (moved < 0.01) d.spd = approach(d.spd, 0, 12, dt);
  if (moved > 0.05) { const tgt = Math.atan2(d.y - y0, d.x - x0); let df = tgt - d.heading; df = Math.atan2(Math.sin(df), Math.cos(df)); d.heading += df * Math.min(1, dt * 10); }
  d.turn = approach(d.turn, d.face, 9, dt);
  const accel = dt > 0 ? (d.spd - spd0) / dt : 0; d.pitch = approach(d.pitch, -Math.max(-1, Math.min(1, accel / 900)) * 0.07, 8, dt);
  const P = d.p, r = 9;
  P.ears = approach(P.ears, want.ears ?? P.ears, r, dt); P.tilt = approach(P.tilt, want.tilt ?? 0, r, dt); P.wag = approach(P.wag, want.wag ?? 0.2, r, dt);
  P.tongue = approach(P.tongue, want.tongue ?? 0, 8, dt); P.shake = approach(P.shake, want.shake ?? 0, 14, dt); P.scan = approach(P.scan, want.scan ?? 0, 10, dt);
  P.sit = approach(P.sit, d.mode === 'sit' ? 1 : 0, 7, dt); P.lift = lift * (1 - P.sit);
  return d;
}

/** Upper-body shake angle in radians (the visible "wiggle"): zero with reduced motion (steady, still readable by ears, tail and tongue). */
export const shakeAngle = (d: Dog, reduced: boolean) => (reduced ? 0 : Math.sin(d.clock * 38) * 0.17 * d.p.shake);

/** A happy greeting on demand (you pressed E on it): a short burst of excited circles, then it settles back to following. */
export function cheerDog(d: Dog): void { d.mode = 'excited'; d.t = 0; d.excitedFor = EXCITED_SECS - 3; d.orbitDir = d.orbitDir === 1 ? -1 : 1; d.yipT = 0; d.bonded = true; }
