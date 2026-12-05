import { describe, expect, it } from 'vitest';
import { FACTS, FAR_BONUS, KIND_XP, RANKS, RESEARCH_ENERGY, XP_FLAG, canCollect, collectSpot, factById, getXp, nextRank, rankFor, rankIndex, spotDone, type ResearchSpot } from '../src/core/research';
import { ACTION_DEFS } from '../src/core/actions';
import { TIERS } from '../src/minigames/astronaut-quiz/config';
import { H, LANDMARKS, PLAYER_START, T, W, buildLayout } from '../src/game/layout';
import { FAR_TILES, SEP, SPOT_COUNT, buildResearchSpots, distFromStart } from '../src/game/research-spots';
import { pathToClosestReachable } from '../src/game/pathfinding';
import { newGame } from '../src/core/sim';
import { endSol } from '../src/core/sim';

const spot = (over: Partial<ResearchSpot> = {}): ResearchSpot => ({ id: 'rs-10-10', x: 10, y: 10, kind: 'rock', xp: 3, factId: 'rock-rust', ...over });

describe('Chunk 4: XP and ranks', () => {
  it('ranks match the five Astronaut Quiz tier names and rise with XP', () => {
    expect(RANKS.map(r => r.id)).toEqual(TIERS.map(t => t.id));
    expect(RANKS[0].at).toBe(0); for (let i = 1; i < RANKS.length; i++) expect(RANKS[i].at).toBeGreaterThan(RANKS[i - 1].at);
    expect(rankFor(0).id).toBe('recruit'); expect(rankFor(24).id).toBe('recruit'); expect(rankFor(25).id).toBe('explorer'); expect(rankIndex(10000)).toBe(4);
    expect(nextRank(0)).toEqual({ rank: RANKS[1], need: 25 }); expect(nextRank(10000)).toBeNull();
  });
  it('collecting adds XP once per spot per Sol, marks it done, and a new Sol brings it back', () => {
    const s = newGame(); expect(getXp(s)).toBe(0);
    const r = collectSpot(s, spot()); expect(r.ok).toBe(true); expect(r.xp).toBe(3); expect(getXp(s)).toBe(3); expect(spotDone(s, 'rs-10-10')).toBe(true);
    const again = collectSpot(s, spot()); expect(again.ok).toBe(false); expect(getXp(s)).toBe(3);           // no loop within a Sol
    endSol(s); expect(spotDone(s, 'rs-10-10')).toBe(false); expect(getXp(s)).toBe(3);                    // XP is kept, the spot sparkles again
    expect(collectSpot(s, spot()).ok).toBe(true); expect(getXp(s)).toBe(6);
  });
  it('the rank-up is reported once, on the collection that crosses the line', () => {
    const s = newGame(); s.flags[XP_FLAG] = 23; const r = collectSpot(s, spot({ xp: 3 })); expect(r.rankUp?.id).toBe('explorer');
    expect(collectSpot(s, spot({ id: 'rs-11-11', xp: 3 })).rankUp).toBeNull();
  });
  it('every action costs energy: too tired blocks it, and the action runner charges it at the beat', () => {
    const s = newGame(); s.energy = RESEARCH_ENERGY - 1; expect(canCollect(s, spot()).ok).toBe(false);
    s.energy = RESEARCH_ENERGY; expect(canCollect(s, spot()).ok).toBe(true); expect(ACTION_DEFS.collect_sample.energy).toBe(RESEARCH_ENERGY); expect(RESEARCH_ENERGY).toBeGreaterThan(0);
    collectSpot(s, spot()); expect(canCollect(s, spot()).ok).toBe(false);
  });
  it('a fact is written to the journal once, only as a note (never real data), and the same fact twice adds no second note', () => {
    const s = newGame(), n0 = s.journal.length;
    const r = collectSpot(s, spot()); expect(r.newFact).toBe(true); expect(s.journal.length).toBe(n0 + 1);
    const j = s.journal[s.journal.length - 1]; expect(j.realData).toBe(false); expect(j.sourceId).toBeUndefined(); expect(j.science).toBe(factById('rock-rust')!.text);
    endSol(s); const r2 = collectSpot(s, spot({ id: 'rs-12-12' })); expect(r2.newFact).toBe(false); expect(s.journal.length).toBe(n0 + 1);
  });
  it('the facts are short, kid-safe and say "candidate" for ice (never confirmed)', () => {
    for (const list of Object.values(FACTS)) for (const f of list) { expect(f.text.length).toBeLessThan(170); expect(f.text).not.toMatch(/danger|die|dead|kill|fire/i); }
    expect(FACTS.ice.some(f => /candidate/i.test(f.text))).toBe(true);
    expect(new Set(Object.values(FACTS).flat().map(f => f.id)).size).toBe(Object.values(FACTS).flat().length);
  });
});

describe('Chunk 4: where the glints are', () => {
  const L = buildLayout(), spots = buildResearchSpots(L);
  it('there are about 30, every id is unique, every kind appears, and every spot has a real fact', () => {
    expect(spots.length).toBeGreaterThanOrEqual(24); expect(spots.length).toBeLessThanOrEqual(SPOT_COUNT);
    expect(new Set(spots.map(s => s.id)).size).toBe(spots.length);
    expect(new Set(spots.map(s => s.kind)).size).toBe(5);
    spots.forEach(sp => { expect(factById(sp.factId)).toBeTruthy(); expect(FACTS[sp.kind].some(f => f.id === sp.factId)).toBe(true); });
  });
  it('same map, same spots (deterministic)', () => { expect(buildResearchSpots(buildLayout())).toEqual(spots); });
  it('every spot is open walkable ground outside the base, reachable on foot from the start, with free tiles all round it', () => {
    const isBlocked = (x: number, y: number) => L.blocked[y][x];
    for (const sp of spots) {
      expect(L.blocked[sp.y][sp.x]).toBe(false); expect(L.inside[sp.y][sp.x]).toBe(false);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) expect(L.blocked[sp.y + dy][sp.x + dx]).toBe(false);
      expect(pathToClosestReachable(W, H, PLAYER_START, { x: sp.x, y: sp.y }, isBlocked).reached).toBe(true);
    }
  });
  it('spots keep clear of landmarks and each other, and far ones (needing the truck) pay a bonus', () => {
    for (const sp of spots) { for (const l of LANDMARKS) expect(sp.x >= l.x0 - 2 && sp.x <= l.x1 + 2 && sp.y >= l.y0 - 2 && sp.y <= l.y1 + 2).toBe(false); expect(sp.x >= 38 && sp.x <= 43 && sp.y >= 7 && sp.y <= 28).toBe(false); }
    for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) expect(Math.hypot(spots[i].x - spots[j].x, spots[i].y - spots[j].y)).toBeGreaterThanOrEqual(SEP);
    spots.forEach(sp => expect(sp.xp).toBe(KIND_XP[sp.kind] + (distFromStart(sp.x, sp.y) > FAR_TILES ? FAR_BONUS : 0)));
    expect(spots.filter(s => distFromStart(s.x, s.y) > FAR_TILES).length).toBeGreaterThanOrEqual(8);   // plenty out where the truck is needed
    expect(spots.filter(s => distFromStart(s.x, s.y) < 25).length).toBeGreaterThanOrEqual(2);          // and a couple within an easy walk
    expect(T).toBe(32);
  });
  it('XP cannot be farmed: collecting every spot twice in one Sol pays each only once, and the daily total is bounded', () => {
    const s = newGame(); let paid = 0; for (const sp of spots) { paid += collectSpot(s, sp).xp; paid += collectSpot(s, sp).xp; }
    expect(getXp(s)).toBe(paid); expect(paid).toBe(spots.reduce((a, b) => a + b.xp, 0)); expect(paid).toBeLessThan(250);
  });
});
