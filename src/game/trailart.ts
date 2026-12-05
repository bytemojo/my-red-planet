// Phaser side of src/core/trail.ts: draws tread marks on the ground and little rust-coloured dust puffs behind anything that drives (the rover pup and the truck).
// Marks sit on the ground under everything that stands on it and are redrawn about 10 times a second (never per frame). Puffs are redrawn each frame but there are few of them (capped).
// Reduced motion is handled in the pure module (no puffs, marks still appear).
import type Phaser from 'phaser';
import { feed, markFade, newTrail, puffLook, stepTrail, type TrackSpec } from '../core/trail';

export interface TrailArt {
  /** Report a vehicle's FEET position every frame (dt in seconds). */ feed(id: string, spec: TrackSpec, x: number, y: number, dt: number, reduced: boolean): void;
  update(dt: number): void;
}
const MARK = 0x5e2f1f, DUST = 0xd9a27a, GROUND_DEPTH = 3;

export function buildTrailArt(scene: Phaser.Scene): TrailArt {
  const tr = newTrail(), marks = scene.add.graphics().setDepth(GROUND_DEPTH), puffs = scene.add.graphics();
  let sinceMarks = 1, puffsShown = false, lastY = 0, markCount = -1;
  return {
    feed(id, spec, x, y, dt, reduced) { lastY = y; feed(tr, id, spec, x, y, dt, Math.random, reduced); },
    update(dt) {
      stepTrail(tr, dt); sinceMarks += dt;
      if (sinceMarks >= 0.1 && (tr.marks.length || markCount > 0)) { // marks: redraw 10x a second, only if there is something to show or to clear
        sinceMarks = 0; markCount = tr.marks.length; marks.clear();
        for (const m of tr.marks) {
          const a = 0.36 * markFade(m); if (a < 0.01) continue;
          const c = Math.cos(m.ang), s = Math.sin(m.ang), hl = m.len / 2, hw = m.w / 2;
          marks.fillStyle(MARK, a); marks.fillPoints([{ x: m.x - c * hl + s * hw, y: m.y - s * hl - c * hw }, { x: m.x + c * hl + s * hw, y: m.y + s * hl - c * hw }, { x: m.x + c * hl - s * hw, y: m.y + s * hl + c * hw }, { x: m.x - c * hl - s * hw, y: m.y - s * hl + c * hw }], true);
        }
      }
      if (tr.puffs.length) { // dust: in front of the ground, level with whatever made it (drawn just above the vehicle's feet line)
        puffs.setDepth(lastY + 2); puffs.clear(); puffsShown = true;
        for (const p of tr.puffs) { const l = puffLook(p); puffs.fillStyle(DUST, l.a); puffs.fillCircle(p.x, p.y, l.r); }
      } else if (puffsShown) { puffs.clear(); puffsShown = false; }
    },
  };
}
