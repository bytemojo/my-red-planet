// The engineer's rover talk (after the storm). Same shape as the botanist's topics (story/aoki.ts): pure story + rules, no Phaser, no DOM.
// RAPPORT = David's hearts (CrewState.friendship), the same hearts the intercom already shows. There is no second system.
// Each topic is finished once (two replies, tone matters: curious or playful both work, nothing is wrong). The first new topic each Sol earns a heart.
// When all three are done David has talked you through the repair, and the rover can be fixed (core/roverfix.ts). Hearts also make the repair easier there.
// All science here is general (Mars rover wheels, rocker-bogie, thin air). No real mission data is quoted.
import { MAX_HEARTS, heartsOf } from '../core/crewlife';
import type { GameState } from '../core/types';

export interface DavidTopic { id: string; title: string; prompt: string; choices: [string, string]; replies: [string, string]; fact: string }

export const DAVID_TOPICS: readonly DavidTopic[] = [
  { id: 'rover_hurt', title: 'What happened to the rover?',
    prompt: 'The storm threw rocks at the rover. See the middle wheel on the near side? What do you think happened to it?',
    choices: ['It cracked?', 'It came right off?'],
    replies: ['Yes, cracked, and lucky for us it is still on. A cracked wheel still turns, but one big rock could snap it. Good eye, intern.', 'Close, but it is still attached. It cracked and sits a bit low. Wheels take a beating out there, which is why a rover has six.'],
    fact: 'Mars rovers have six wheels, so one damaged wheel does not stop the whole rover.' },
  { id: 'rover_wheel', title: 'How does a rover climb rocks?',
    prompt: 'The wheels hang on a see-saw frame called a rocker-bogie. Why do you think a rover uses that instead of a plain axle?',
    choices: ['To climb over rocks?', 'Because it looks cool?'],
    replies: ['Exactly! The frame lets one wheel climb a rock while the others stay on the ground, so the body stays fairly level. Nobody likes a tipsy rover.', 'It does look cool, I will give you that. But the real reason is climbing: each side can tilt, so all the wheels keep touching the ground over rocks.'],
    fact: 'NASA\'s Mars rovers use a rocker-bogie suspension so the wheels can climb over rocks and keep touching the ground.' },
  { id: 'rover_plan', title: 'Ready to repair it?',
    prompt: 'Here is the plan: take a spare part from storage, suit up, go outside, kneel by the rover and swap it in. What matters most before you go out?',
    choices: ['Put on my suit?', 'Bring the spare part?'],
    replies: ['Suit first, always. The air out there is far too thin to breathe and it is freezing. Then the spare part, then the rover. I will be on the intercom.', 'The part, yes! And the suit, of course. Suit, part, rover, in that order. I believe in you.'],
    fact: 'The air on Mars is very thin and mostly carbon dioxide, so people need a suit outside.' },
];

export const DAVID_ENERGY_NOTE = 'A rover talk costs 3 energy.';
const doneKey = (id: string) => `david_topic_${id}`;
const HEART_TODAY = 'tmp_david_heart';   // tmp_: cleared every Sol (one heart-earning topic per Sol)
export const davidTopic = (id: string): DavidTopic | undefined => DAVID_TOPICS.find(t => t.id === id);
/** The choice (0/1) the player made in a finished topic, or null. */
export function davidChoice(s: Pick<GameState, 'flags'>, id: string): 0 | 1 | null { const v = Number(s.flags[doneKey(id)] || 0); return v === 1 ? 0 : v === 2 ? 1 : null; }
export const davidTopicsDone = (s: Pick<GameState, 'flags'>): number => DAVID_TOPICS.filter(t => davidChoice(s, t.id) !== null).length;
/** David has talked you through the whole repair. */
export const davidBriefed = (s: Pick<GameState, 'flags'>): boolean => davidTopicsDone(s) >= DAVID_TOPICS.length;
export const davidHeartEarnedToday = (s: Pick<GameState, 'flags'>): boolean => !!s.flags[HEART_TODAY];

export interface DavidResult { ok: boolean; msg: string; heart: boolean }
/** Finish one topic. Heart only the first time AND only for the first heart-earning topic of the Sol. Energy is charged by the caller (act 'david_talk' in sim.ts). */
export function davidTalk(s: GameState, topicId: string, choice: 0 | 1): DavidResult {
  const t = davidTopic(topicId);
  if (!t) return { ok: false, msg: 'Pick one of the topics.', heart: false };
  if (davidChoice(s, topicId) !== null) return { ok: false, msg: 'You already talked about this one. Read it again any time.', heart: false };
  s.flags[doneKey(topicId)] = choice + 1;
  const c = s.crew.david; c.met = true;
  const heart = !s.flags[HEART_TODAY] && heartsOf(s, 'david') < MAX_HEARTS;
  if (heart) { c.friendship += 1; s.flags[HEART_TODAY] = true; }
  return { ok: true, msg: t.replies[choice], heart };
}
