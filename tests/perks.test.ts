import { describe, expect, it } from 'vitest';
import { PERKS, nextPerk, perkForRank, perksUnlocked, taskTime, taskTimeFor, xpProgress } from '../src/core/perks';
import { RANKS } from '../src/core/research';
import { ACTION_DEFS, ActionRunner, SPEEDABLE, buildTimeline, stepMs } from '../src/core/actions';

describe('XP perks', () => {
  it('unlocks only at the declared ranks and never stacks task-time bonuses', () => {
    expect(perksUnlocked(0)).toEqual([]);
    expect(perksUnlocked(24)).toEqual([]);
    expect(perksUnlocked(25).map(p => p.rank)).toEqual(['explorer']);
    expect(perksUnlocked(80).map(p => p.rank)).toEqual(['explorer', 'commander']);
    expect(taskTime(0)).toBe(1);
    expect(taskTime(25)).toBe(0.8);
    expect(taskTime(80)).toBe(0.65);
    expect(taskTime(160)).toBe(0.5);
    expect(taskTime(10000)).toBe(0.5);
    expect(taskTimeFor({ flags: { xp: 80 } })).toBe(0.65);
    expect(taskTimeFor({ flags: {} })).toBe(1);
    expect(perkForRank('commander')?.name).toBe('Steady Hands');
    expect(perkForRank('recruit')).toBeNull();
    expect(perkForRank('galaxy')).toBeNull();
  });

  it('reports the next task perk and its threshold', () => {
    expect(nextPerk(0)).toEqual({ perk: PERKS[0], need: 25 });
    expect(nextPerk(30)?.perk.rank).toBe('commander');
    expect(nextPerk(30)?.need).toBe(50);
    expect(nextPerk(160)).toBeNull();
    expect(RANKS.map(r => r.at)).toEqual([0, 25, 80, 160, 280]);
  });

  it('keeps task timing readable and speeds only whitelisted actions', () => {
    expect(stepMs(200, false)).toBe(200);
    expect(stepMs(200, false, 0.5)).toBe(100);
    expect(stepMs(100, false, 0.1)).toBe(60);
    const sample = ACTION_DEFS.collect_sample;
    expect(buildTimeline(sample, false, 0.5).total).toBeLessThan(buildTimeline(sample).total * 0.6);
    for (const id of ['repair_pump', 'repair_dish', 'repair_machine', 'pod_sleep', 'suit_up', 'suit_off', 'clean_panels', 'panel_lever', 'ice_chip'] as const) {
      expect(SPEEDABLE.has(id)).toBe(false);
      expect(buildTimeline(ACTION_DEFS[id], false, 0.5).total).toBe(buildTimeline(ACTION_DEFS[id]).total);
    }
    for (const id of SPEEDABLE) expect(buildTimeline(ACTION_DEFS[id], false, 0.5).total).toBeLessThan(buildTimeline(ACTION_DEFS[id]).total);
  });

  it('keeps the action beat and energy cost intact at faster task timing', () => {
    const runner = new ActionRunner(); runner.speed = 0.5;
    let beats = 0;
    runner.start(ACTION_DEFS.collect_sample, { onBeat: () => beats++ });
    runner.arrive();
    expect(beats).toBe(0);
    runner.finish();
    expect(beats).toBe(1);
    expect(ACTION_DEFS.collect_sample.energy).toBeGreaterThan(0);
  });

  it('calculates finite rank progress at thresholds and top rank', () => {
    expect(xpProgress(0)).toMatchObject({ rankNo: 1, rankName: 'Space Recruit', into: 0, span: 25, pct: 0, max: false });
    expect(xpProgress(40)).toMatchObject({ rankNo: 2, into: 15, span: 55, pct: 27 });
    expect(xpProgress(25).pct).toBe(0);
    expect(xpProgress(280)).toMatchObject({ rankNo: 5, pct: 100, max: true, span: 0 });
    expect(xpProgress(-5).xp).toBe(0);
    expect(xpProgress(12.9).xp).toBe(12);
  });
});
