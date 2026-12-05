import { describe, expect, it } from 'vitest';
import { MAX_MARKS, MAX_PUFFS, ROVER_TRACK, TRUCK_TRACK, feed, markFade, newTrail, puffLook, stepTrail } from '../src/core/trail';
const rnd = (() => { let s = 3; return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296; })();
const drive = (tr: ReturnType<typeof newTrail>, id: string, spec: typeof ROVER_TRACK, speed: number, secs: number, reduced = false) => { let x = 100; feed(tr, id, spec, x, 100, 1 / 60, rnd, reduced); for (let t = 0; t < secs; t += 1 / 60) { x += speed / 60; feed(tr, id, spec, x, 100, 1 / 60, rnd, reduced); stepTrail(tr, 1 / 60); } return x; };
describe('trail', () => {
  it('lays marks by distance travelled, two tracks, not per frame', () => {
    const tr = newTrail(); const x = drive(tr, 'a', ROVER_TRACK, 60, 1); const dist = x - 100; const expected = Math.floor(dist / ROVER_TRACK.stepPx) * 2;
    expect(Math.abs(tr.marks.length - expected) <= 2).toBe(true);
  });
  it('standing still lays nothing and puffs nothing', () => { const tr = newTrail(); drive(tr, 'a', ROVER_TRACK, 0, 1); expect(tr.marks.length).toBe(0); expect(tr.puffs.length).toBe(0); });
  it('slow creeping leaves tracks but no dust', () => { const tr = newTrail(); drive(tr, 'a', ROVER_TRACK, 12, 2); expect(tr.marks.length > 0).toBe(true); expect(tr.puffs.length).toBe(0); });
  it('driving fast makes dust; reduced motion makes none but still marks', () => {
    const a = newTrail(); drive(a, 't', TRUCK_TRACK, 150, 1); expect(a.puffs.length > 0).toBe(true);
    const b = newTrail(); drive(b, 't', TRUCK_TRACK, 150, 1, true); expect(b.puffs.length).toBe(0); expect(b.marks.length > 0).toBe(true);
  });
  it('marks and puffs fade away and are removed; puffs vanish much sooner', () => {
    const tr = newTrail(); drive(tr, 'a', ROVER_TRACK, 80, 1); stepTrail(tr, 2); expect(tr.puffs.length).toBe(0); expect(tr.marks.length > 0).toBe(true); stepTrail(tr, 30); expect(tr.marks.length).toBe(0);
  });
  it('is capped so a long drive cannot grow without limit', () => { const tr = newTrail(); drive(tr, 'a', TRUCK_TRACK, 150, 40); expect(tr.marks.length <= MAX_MARKS).toBe(true); expect(tr.puffs.length <= MAX_PUFFS).toBe(true); });
  it('a jump (load or teleport) does not draw a line across the map', () => { const tr = newTrail(); feed(tr, 'a', ROVER_TRACK, 0, 0, 1 / 60, rnd); feed(tr, 'a', ROVER_TRACK, 900, 900, 1 / 60, rnd); expect(tr.marks.length).toBe(0); });
  it('the two vehicles keep their own lines', () => { const tr = newTrail(); feed(tr, 'a', ROVER_TRACK, 0, 0, 1 / 60, rnd); feed(tr, 'b', TRUCK_TRACK, 500, 500, 1 / 60, rnd); feed(tr, 'a', ROVER_TRACK, 20, 0, 1 / 60, rnd); expect(tr.marks.every(m => m.y < 10)).toBe(true); });
  it('fade curves stay in range: mark 0..1, puff grows then fades', () => {
    const m = { x: 0, y: 0, ang: 0, age: 0, life: 10, len: 4, w: 2 }; expect(markFade(m)).toBe(0); m.age = 3; expect(markFade(m)).toBe(1); m.age = 10; expect(markFade(m)).toBe(0);
    const p = { x: 0, y: 0, vx: 0, vy: 0, age: 0.3, life: 0.8, r0: 2, r1: 6, a: 0.4 }; const l1 = puffLook(p); p.age = 0.7; const l2 = puffLook(p); expect(l2.r > l1.r).toBe(true); expect(l2.a < l1.a).toBe(true);
  });
});
