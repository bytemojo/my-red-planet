// Holiday Mode snow maths. PURE (no Phaser, no DOM) so the menu canvas and the Mars world share one wind and one flake model, and tests can import it.

export interface Flake {
  x: number; y: number;
  /** 0 = far away (small, slow, dim), 1 = near (big, fast, bright). */
  depth: number;
  /** Fall speed in px per second at depth-scale 1. */
  vy: number;
  /** Side-to-side wobble amplitude in px per second. */
  sway: number;
  phase: number; freq: number;
  /** Sideways speed from the wind, which lags behind it a little (set by stepFlake): a gust pushes flakes gradually, not all at once. */
  vx?: number;
}

const TAU = Math.PI * 2;
export const GUST_PERIOD = 13;

/**
 * Wind at time `t` (seconds): -1.5 .. +1.5, positive blows to the right. A gentle slow swell plus one short, strong gust every GUST_PERIOD seconds
 * (the gust direction flips pseudo-randomly from one gust to the next). Deterministic, so it is testable and the same wind blows over the menu and over Mars.
 */
export function windAt(t: number): number {
  const swell = 0.32 * Math.sin(t * 0.21) + 0.18 * Math.sin(t * 0.53 + 1.7);
  const cycle = Math.floor(t / GUST_PERIOD), ph = t / GUST_PERIOD - cycle;
  const dir = Math.sin(cycle * 12.9898 + 4.1) >= 0 ? 1 : -1;
  const gust = dir * Math.exp(-(((ph - 0.5) / 0.1) ** 2));
  return swell + gust;
}

/** One new flake in a w x h area. `rnd` returns 0..1 (inject Math.random, or a seeded one in tests). */
export function makeFlake(rnd: () => number, w: number, h: number, depth: number, scatterY = true): Flake {
  const d = Math.max(0, Math.min(1, depth));
  return {
    x: rnd() * w, y: scatterY ? rnd() * h : -rnd() * 24,
    depth: d, vy: 26 + 62 * d + rnd() * 16, sway: 4 + rnd() * 12, phase: rnd() * TAU, freq: 0.6 + rnd() * 1.2,
  };
}

/** Advance one flake by `dt` seconds in the given wind. `speed` scales everything (the Mars world is zoomed, the menu is not). */
export function stepFlake(f: Flake, dt: number, wind: number, speed = 1): void {
  f.phase += f.freq * dt;
  // Flutter: a flake does not fall at a perfectly steady pace, it speeds up and slows as it rocks.
  f.y += f.vy * speed * (1 + 0.14 * Math.sin(f.phase * 1.7 + f.sway)) * dt;
  // Wind: the flake is pushed toward the wind speed with a little inertia, so gusts build up and die away smoothly.
  const target = wind * 58 * (0.35 + f.depth * 0.65) * speed;
  const vx = f.vx ?? target;
  f.vx = vx + (target - vx) * Math.min(1, dt * 2.2);
  // Wobble: two rocking motions at different rates, so the path is a drifting curl and not a clean sine wave.
  f.x += (f.vx + (Math.cos(f.phase) * 0.5 + Math.cos(f.phase * 2.3 + 1.1) * 0.22) * f.sway) * dt;
}

/** How long a wind gust streak should be drawn: 0 in calm air, up to `max` px in a strong gust (flakes stretch into short streaks). */
export function gustStreak(wind: number, depth: number, max = 6): number {
  const a = Math.max(0, Math.abs(wind) - 0.8) / 0.7; // 0 below 0.8, 1 at the strongest gusts
  return Math.min(1, a) * max * (0.4 + 0.6 * depth);
}
