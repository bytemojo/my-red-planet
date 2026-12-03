import { describe, expect, it } from 'vitest';
import { fadeCurve, pickTrack } from '../src/core/music';
describe('music track choice', () => {
  it('December plays the holiday song everywhere, menu and gameplay, indoors and out', () => {
    for (const mode of ['menu', 'game'] as const) for (const loc of ['indoor', 'outdoor'] as const) expect(pickTrack(mode, loc, true)).toBe('holiday');
  });
  it('other months: menu and indoors use the indoor song, outside uses the outdoor song', () => {
    expect(pickTrack('menu', 'outdoor', false)).toBe('indoor');
    expect(pickTrack('game', 'indoor', false)).toBe('indoor');
    expect(pickTrack('game', 'outdoor', false)).toBe('outdoor');
  });
  it('no music when no mode is set', () => { expect(pickTrack(null, 'indoor', true)).toBeNull(); });
});
describe('fade curve', () => {
  it('runs from start to end without overshoot', () => {
    const up = fadeCurve(0, 1), down = fadeCurve(1, 0), part = fadeCurve(0.4, 1);
    expect(up[0]).toBe(0); expect(up[up.length - 1]).toBeCloseTo(1); expect(down[0]).toBe(1); expect(down[down.length - 1]).toBeCloseTo(0);
    expect(part[0]).toBeCloseTo(0.4); expect(Math.max(...part)).toBeLessThanOrEqual(1.0001);
  });
  it('equal power: up and down gains keep constant power mid-fade', () => {
    const up = fadeCurve(0, 1), down = fadeCurve(1, 0);
    for (let i = 0; i < up.length; i++) expect(up[i] ** 2 + down[i] ** 2).toBeCloseTo(1, 5);
  });
});
