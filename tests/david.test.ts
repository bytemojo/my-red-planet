import { describe, expect, it } from 'vitest';
import { act, newGame } from '../src/core/sim';
import { DAVID_TOPICS, davidBriefed, davidChoice, davidTopicsDone } from '../src/story/david';
import { heartsOf } from '../src/core/crewlife';

/** A story beat can set s.pending after a talk; the game resolves it before the next action. Tests clear it. Intercom chats are limited per Sol (EP.CHATS_PER_SOL), so a new Sol resets the counters. */
const talk = (s: ReturnType<typeof newGame>, topic: string, choice: string) => { s.pending = null; return act(s, 'david_talk', { topic, choice }); };
const newSol = (s: ReturnType<typeof newGame>) => { delete s.flags.tmp_david_heart; delete s.flags.tmp_chats; s.pending = null; };
const afterStorm = () => { const s = newGame(1, { mode: 'storm', quick: true }); s.ep!.phase = 'after'; s.energy = 100; return s; };
describe('David: the rover talk', () => {
  it('is only available after the storm', () => {
    const s = newGame(1, { mode: 'storm', quick: true }); s.ep!.phase = 'storm'; const r = act(s, 'david_talk', { topic: 'rover_hurt', choice: '0' });
    expect(r.ok).toBe(false); expect(davidTopicsDone(s)).toBe(0);
  });
  it('a topic costs 3 energy, shows the reply, earns a heart, and counts once', () => {
    const s = afterStorm(), h0 = heartsOf(s, 'david'); const r = act(s, 'david_talk', { topic: 'rover_hurt', choice: '0' });
    expect(r.ok).toBe(true); expect(s.energy).toBe(97); expect(heartsOf(s, 'david')).toBe(h0 + 1); expect(davidChoice(s, 'rover_hurt')).toBe(0);
    s.pending = null; const again = act(s, 'david_talk', { topic: 'rover_hurt', choice: '1' }); expect(again.ok).toBe(false); expect(s.energy).toBe(97);
  });
  it('only the first new topic each Sol earns a heart; a new Sol earns another (rapport only goes up)', () => {
    const s = afterStorm(); talk(s, 'rover_hurt', '1'); const h1 = heartsOf(s, 'david');
    talk(s, 'rover_wheel', '0'); expect(heartsOf(s, 'david')).toBe(h1);
    newSol(s); talk(s, 'rover_plan', '0'); expect(heartsOf(s, 'david')).toBe(h1 + 1);
  });
  it('after all three, David has talked you through it (briefed)', () => {
    const s = afterStorm(); expect(davidBriefed(s)).toBe(false); DAVID_TOPICS.forEach((t, i) => { if (i === 2) newSol(s); talk(s, t.id, '0'); }); expect(davidBriefed(s)).toBe(true); // 2 chats a Sol, so the talk takes two Sols
  });
  it('a hungry David refuses, with no energy used', () => {
    const s = afterStorm(); s.crew.david.hunger = 100; const r = act(s, 'david_talk', { topic: 'rover_hurt', choice: '0' }); expect(r.ok).toBe(false); expect(s.energy).toBe(100);
  });
  it('needs a valid reply choice and a real topic', () => {
    const s = afterStorm(); expect(act(s, 'david_talk', { topic: 'rover_hurt', choice: '2' }).ok).toBe(false); expect(act(s, 'david_talk', { topic: 'nope', choice: '0' }).ok).toBe(false); expect(s.energy).toBe(100);
  });
  it('uses up one of the daily intercom chats', () => { const s = afterStorm(); act(s, 'david_talk', { topic: 'rover_hurt', choice: '0' }); expect(Number(s.flags.tmp_chats)).toBe(1); });
});

describe('David: the daily chat limit', () => {
  it('a third talk on the same Sol is refused with no energy used', () => {
    const s = afterStorm(); talk(s, 'rover_hurt', '0'); talk(s, 'rover_wheel', '0'); const e = s.energy; const r = talk(s, 'rover_plan', '0');
    expect(r.ok).toBe(false); expect(s.energy).toBe(e); expect(Number(s.flags.david_topic_rover_plan || 0)).toBe(0);
  });
});
