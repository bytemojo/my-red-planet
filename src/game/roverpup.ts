// The fixed rover: a friendly rover pup (behaviour in core/roverDog.ts, shapes in game/roverDogArt.ts). Phaser glue only.
// It redraws one Graphics object each frame while it is on screen, steps its behaviour in small fixed slices (steady even on a slow frame),
// and feeds src/core/trail.ts so it leaves tracks and a little dust like the truck.
import type Phaser from 'phaser';
import { cheerDog, newDog, stepDog, type Dog, type DogEnv, type Vec } from '../core/roverDog';
import { dogShapes } from './roverDogArt';
import { ROVER } from './rover';
import { ROVER_TRACK } from '../core/trail';
import type { TrailArt } from './trailart';

const T = 32;
export interface PupEnv { player: Vec; outside: boolean; blocked: (x: number, y: number) => boolean }
export interface RoverPup { readonly dog: Dog; update(dtSec: number, env: PupEnv, reduced: boolean): void; setVisible(v: boolean): void; cheer(): void }

/** Research spots round the rover bay (tile offsets). Only the free ones are used; the real research-spot list can replace this. */
const SPOT_OFFSETS: readonly Vec[] = [{ x: -5, y: 0 }, { x: -3, y: -3 }, { x: 5, y: -2 }, { x: 6, y: 1 }, { x: -2, y: 3 }, { x: 3, y: 3 }, { x: 8, y: -1 }, { x: -7, y: 2 }, { x: 1, y: -4 }];

export function buildRoverPup(scene: Phaser.Scene, trails: TrailArt, onYip: () => void): RoverPup {
  const g = scene.add.graphics(); let dog: Dog | null = null, spots: Vec[] = [], shown = true;
  const ox = ROVER.x + 1.5 * T, oy = ROVER.y + 2.7 * T; // just south of the parked rover
  const init = (env: PupEnv) => {
    spots = SPOT_OFFSETS.map(o => ({ x: ox + o.x * T, y: oy + o.y * T })).filter(s => !env.blocked(s.x, s.y));
    const start = [{ x: ox, y: oy }, ...spots].find(s => !env.blocked(s.x, s.y)) ?? { x: ox, y: oy };
    dog = newDog(start.x, start.y); if (!spots.length) spots = [start];
  };
  return {
    get dog() { return dog ?? (dog = newDog(ox, oy)); },
    setVisible(v) { if (v === shown) return; shown = v; g.setVisible(v); if (!v) g.clear(); },
    cheer() { if (dog) cheerDog(dog); },
    update(dtSec, env, reduced) {
      if (!shown) return; if (!dog) init(env);
      const d = dog!, dogEnv: DogEnv = { player: env.player, outside: env.outside, blocked: env.blocked, spots };
      let left = Math.min(dtSec, 0.1);
      while (left > 1e-6) { const step = Math.min(left, 1 / 60); stepDog(d, dogEnv, step, Math.random); left -= step; if (d.yipNow && !reduced) onYip(); }
      trails.feed('pup', ROVER_TRACK, d.x, d.y, dtSec, reduced);
      const cam = scene.cameras.main.worldView;
      if (d.x < cam.x - 60 || d.x > cam.right + 60 || d.y < cam.y - 80 || d.y > cam.bottom + 60) { g.clear(); return; } // off screen: keep behaving, skip drawing
      g.clear(); g.setDepth(d.y + 0.5);
      for (const sh of dogShapes(d, reduced)) { g.fillStyle(sh.c, sh.a); const pts: { x: number; y: number }[] = []; for (let i = 0; i < sh.pts.length; i += 2) pts.push({ x: sh.pts[i], y: sh.pts[i + 1] }); g.fillPoints(pts, true); }
    },
  };
}
