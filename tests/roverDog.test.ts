import { describe, expect, it } from 'vitest';
import { EXCITED_R, FOLLOW_GAP, NOTICE_R, T, newDog, stepDog, shakeAngle, type Dog, type DogEnv } from '../src/core/roverDog';
import { dogShapes } from '../src/game/roverDogArt';

const rnd = (() => { let s = 7; return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296; })();
const spots = [{ x: 400, y: 400 }, { x: 520, y: 430 }, { x: 380, y: 520 }];
const open = (): DogEnv => ({ player: { x: 2000, y: 2000 }, outside: true, blocked: () => false, spots });
const run = (d: Dog, env: DogEnv, secs: number, dt = 1 / 30) => { for (let t = 0; t < secs; t += dt) stepDog(d, env, dt, rnd); return d; };
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe('rover dog', () => {
  it('researches the surface when you are far away: visits spots, never follows', () => {
    const d = newDog(400, 400), env = open(); const seen = new Set<number>(); for (let i = 0; i < 40 * 30; i++) { stepDog(d, env, 1 / 30, rnd); seen.add(d.spot); }
    expect(seen.size).toBeGreaterThan(1); expect(d.bonded).toBe(false); expect(['research', 'trot']).toContain(d.mode);
  });
  it('notices you inside 9 tiles, then dashes and goes excited near you', () => {
    const d = newDog(400, 400), env = open(); env.player = { x: 400 + NOTICE_R - 10, y: 400 };
    run(d, env, 0.3); expect(d.mode).toBe('notice'); run(d, env, 1); expect(d.mode).toBe('dash'); run(d, env, 3); expect(d.mode).toBe('excited');
  });
  it('excited: circles round you at a fixed distance, upper body shakes, yips', () => {
    const d = newDog(400, 400), env = open(); env.player = { x: 440, y: 400 }; run(d, env, 1.3);
    expect(d.mode).toBe('excited'); let yips = 0, minD = 1e9, maxD = 0, maxShake = 0, a0 = d.orbitA;
    for (let i = 0; i < 90; i++) { stepDog(d, env, 1 / 30, rnd); if (d.yipNow) yips++; const q = dist(d, env.player); minD = Math.min(minD, q); maxD = Math.max(maxD, q); maxShake = Math.max(maxShake, Math.abs(shakeAngle(d, false))); }
    expect(minD).toBeGreaterThan(15); expect(maxD).toBeLessThan(EXCITED_R); expect(maxShake).toBeGreaterThan(0.1); expect(yips).toBeGreaterThan(0); expect(Math.abs(d.orbitA - a0)).toBeGreaterThan(1);
  });
  it('reduced motion: no shake angle, and the shapes still draw', () => {
    const d = newDog(400, 400), env = open(); env.player = { x: 440, y: 400 }; run(d, env, 2); expect(shakeAngle(d, true)).toBe(0); expect(dogShapes(d, true).length).toBeGreaterThan(20);
  });
  it('after the excited spell it follows, staying near but never on top of you', () => {
    const d = newDog(400, 400), env = open(); env.player = { x: 440, y: 400 }; run(d, env, 9); expect(['follow', 'sit']).toContain(d.mode); expect(d.bonded).toBe(true);
    let far = 0, close = 1e9; for (let i = 0; i < 600; i++) { env.player = { x: 440 + i * 1.3, y: 400 }; stepDog(d, env, 1 / 30, rnd); if (d.mode !== 'excited') { const q = dist(d, env.player); far = Math.max(far, q); if (i > 100) close = Math.min(close, q); } }
    expect(far).toBeLessThan(FOLLOW_GAP * 3); expect(close).toBeGreaterThan(8);
  });
  it('sits when you stand still, gets up when you move', () => {
    const d = newDog(400, 400), env = open(); env.player = { x: 440, y: 400 }; run(d, env, 9); run(d, env, 6); expect(d.mode).toBe('sit');
    env.player = { x: 600, y: 400 }; run(d, env, 0.5); expect(d.mode).toBe('follow');
  });
  it('you go back inside: it drops the bond and returns to researching', () => {
    const d = newDog(400, 400), env = open(); env.player = { x: 440, y: 400 }; run(d, env, 9); expect(d.bonded).toBe(true);
    env.outside = false; env.player = { x: 100, y: 100 }; run(d, env, 0.2); expect(d.bonded).toBe(false); expect(['research', 'trot']).toContain(d.mode); run(d, env, 20); expect(['research', 'trot']).toContain(d.mode);
  });
  it('respects walls: never ends inside a blocked tile while orbiting a player beside a rock', () => {
    const rock = (x: number, y: number) => x > 456 && x < 520 && y > 360 && y < 440; const d = newDog(400, 400), env: DogEnv = { ...open(), blocked: rock, player: { x: 440, y: 400 } };
    for (let i = 0; i < 20 * 30; i++) { stepDog(d, env, 1 / 30, rnd); expect(rock(d.x, d.y)).toBe(false); }
  });
  it('is never slower than a walking player would lose it (trail catch-up speed)', () => {
    const d = newDog(400, 400), env = open(); env.player = { x: 440, y: 400 }; run(d, env, 9); for (let i = 0; i < 900; i++) { env.player = { x: 440 + i * 86 / 30, y: 400 }; stepDog(d, env, 1 / 30, rnd); }
    expect(dist(d, env.player)).toBeLessThan(T * 4);
  });
});

import { LOSE_R, cheerDog, ACCEL } from '../src/core/roverDog';
describe('rover dog: natural motion', () => {
  it('speeds up and brakes instead of jumping to full speed', () => {
    const d = newDog(400, 400), env = open(); env.player = { x: 400 + NOTICE_R - 10, y: 400 }; const seen: number[] = [];
    for (let i = 0; i < 6 * 60; i++) { stepDog(d, env, 1 / 60, rnd); if (d.mode === 'dash') seen.push(d.spd); }
    expect(seen.length).toBeGreaterThan(10); expect(seen[1]).toBeLessThan(seen[seen.length - 1]); expect(seen[1] - seen[0]).toBeLessThan(ACCEL / 60 + 0.01);
  });
  it('never exceeds its top speed and the wheels roll as far as it travels', () => {
    const d = newDog(400, 400), env = open(); env.player = { x: 400 + NOTICE_R - 10, y: 400 }; let top = 0; const x0 = d.x;
    for (let i = 0; i < 5 * 60; i++) { stepDog(d, env, 1 / 60, rnd); top = Math.max(top, d.spd); } expect(top < 170).toBe(true); expect(d.travelled > 0).toBe(true); expect(Math.abs(d.x - x0) <= d.travelled + 1).toBe(true);
  });
  it('turns round smoothly: the facing eases through the middle, it never snaps', () => {
    const d = newDog(400, 400), env = open(); run(d, env, 0.5); d.face = -1; const seen: number[] = []; for (let i = 0; i < 40; i++) { stepDog(d, env, 1 / 60, rnd); seen.push(d.turn); }
    expect(seen[0] > 0.5).toBe(true); expect(seen[seen.length - 1] < -0.5).toBe(true); expect(seen.some(v => Math.abs(v) < 0.3)).toBe(true);
    for (let i = 1; i < seen.length; i++) expect(Math.abs(seen[i] - seen[i - 1]) < 0.35).toBe(true);
  });
  it('stops following when you go very far away, and goes back to research', () => {
    const d = newDog(400, 400), env = open(); env.player = { x: 440, y: 400 }; run(d, env, 9); expect(d.bonded).toBe(true);
    env.player = { x: 400 + LOSE_R + 60, y: 400 }; run(d, env, 0.2); expect(d.bonded).toBe(false); expect(['trot', 'research', 'notice']).toContain(d.mode);
  });
  it('cheer() makes it excited on demand', () => { const d = newDog(400, 400), env = open(); env.player = { x: 440, y: 400 }; run(d, env, 9); cheerDog(d); expect(d.mode).toBe('excited'); });
});
