import { describe, expect, it } from 'vitest';
import { act, newGame } from '../src/core/sim';
import { DAVID_TOPICS } from '../src/story/david';
import { heartsOf } from '../src/core/crewlife';
import { ROVER_GUIDED_ENERGY, roverFixed, roverGuided, roverProblem, roverRepairCost, roverStateText, stormOver } from '../src/core/roverfix';
import { stockOf } from '../src/core/inventory';

const ready = () => { const s = newGame(1, { mode: 'storm', quick: true }); s.ep!.phase = 'after'; s.energy = 100; s.outside = true; s.flags.stock_parts = 2; for (const t of DAVID_TOPICS) s.flags[`david_topic_${t.id}`] = 1; return s; };
describe('rover repair', () => {
  it('needs the storm over, David\'s talk, being outside, a part in hand, a part in stock and energy (in that order)', () => {
    const s = ready(); s.ep!.phase = 'storm'; expect(roverProblem(s, true, 2)).toBe('The rover can only be fixed after the storm has passed.');
    s.ep!.phase = 'after'; delete s.flags.david_topic_rover_plan; expect(roverProblem(s, true, 2)!.includes('Ask David')).toBe(true); s.flags.david_topic_rover_plan = 1;
    s.outside = false; expect(roverProblem(s, true, 2)).toBe('The rover is outside.'); s.outside = true;
    expect(roverProblem(s, false, 2)!.includes('Hold a spare part')).toBe(true); expect(roverProblem(s, true, 0)).toBe('There are no spare parts left.');
    s.energy = 3; expect(roverProblem(s, true, 2)!.includes('too tired')).toBe(true); s.energy = 100; expect(roverProblem(s, true, 2)).toBe(null);
  });
  it('the repair spends one part and the energy, sets rover_fixed, logs it, and David is pleased', () => {
    const s = ready(), h0 = heartsOf(s, 'david'); const r = act(s, 'repair_rover', { part: 'spare_part' });
    expect(r.ok).toBe(true); expect(roverFixed(s)).toBe(true); expect(stockOf(s, 'parts')).toBe(1); expect(s.energy).toBe(88); expect(heartsOf(s, 'david')).toBe(h0 + 1); expect(s.journal.some(j => j.id === 'rover_fixed')).toBe(true);
  });
  it('good rapport (2 hearts) makes David guide your hands: the repair costs less energy', () => {
    const lo = ready(); lo.crew.david.friendship = 1; const hi = ready(); hi.crew.david.friendship = 2;
    expect(roverGuided(lo)).toBe(false); expect(roverGuided(hi)).toBe(true); expect(roverRepairCost(lo)).toBe(12); expect(roverRepairCost(hi)).toBe(ROVER_GUIDED_ENERGY);
    act(hi, 'repair_rover', { part: 'spare_part' }); expect(hi.energy).toBe(100 - ROVER_GUIDED_ENERGY);
    const justEnough = ready(); justEnough.crew.david.friendship = 2; justEnough.energy = ROVER_GUIDED_ENERGY;
    expect(act(justEnough, 'repair_rover', { part: 'spare_part' }).ok).toBe(true); expect(justEnough.energy).toBe(0);
    const oneShort = ready(); oneShort.crew.david.friendship = 2; oneShort.energy = ROVER_GUIDED_ENERGY - 1;
    expect(act(oneShort, 'repair_rover', { part: 'spare_part' }).ok).toBe(false); expect(oneShort.energy).toBe(ROVER_GUIDED_ENERGY - 1);
  });
  it('fails safely: no part in hand, repeat repair, wrong phase: nothing is spent', () => {
    const s = ready(); expect(act(s, 'repair_rover', {}).ok).toBe(false); expect(s.energy).toBe(100); expect(stockOf(s, 'parts')).toBe(2);
    act(s, 'repair_rover', { part: 'spare_part' }); const e = s.energy; expect(act(s, 'repair_rover', { part: 'spare_part' }).ok).toBe(false); expect(s.energy).toBe(e); expect(stockOf(s, 'parts')).toBe(1);
    const t = ready(); t.ep!.phase = 'storm'; expect(act(t, 'repair_rover', { part: 'spare_part' }).ok).toBe(false); expect(roverFixed(t)).toBe(false);
  });
  it('stormOver covers after, ice and done only', () => { const s = ready(); for (const p of ['call', 'check', 'prep', 'storm'] as const) { s.ep!.phase = p; expect(stormOver(s)).toBe(false); } for (const p of ['after', 'ice', 'done'] as const) { s.ep!.phase = p; expect(stormOver(s)).toBe(true); } });
  it('the rover card text follows the story', () => {
    const s = ready(); const L = 'locked'; s.ep!.phase = 'storm'; expect(roverStateText(s, L)).toBe(L); s.ep!.phase = 'after'; delete s.flags.david_topic_rover_hurt; expect(roverStateText(s, L).includes('Call David')).toBe(true);
    s.flags.david_topic_rover_hurt = 1; expect(roverStateText(s, L).includes('press E')).toBe(true); act(s, 'repair_rover', { part: 'spare_part' }); expect(roverStateText(s, L).includes('follows you')).toBe(true);
  });
});
