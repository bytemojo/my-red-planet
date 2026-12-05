// Chunk 4: RESEARCH GLINTS + XP. PURE (no Phaser, no DOM). Glints are sparkles that mark research spots on the ground outside. Walk up (or drive up, then climb out), press the
// action button, kneel, collect a sample: you earn XP, the spot goes quiet until the next Sol, and the FIRST time you meet each fact it is written into your journal.
// Rules (owner + AGENTS.md): every action costs energy; no streaks and no punishment; XP can only be farmed as fast as there are spots, Sols and energy; science facts are
// earned (one journal note per fact); the facts below are general, well-known science and are marked NOT real data (realData: false), never a NASA observation.
import type { GameState, JournalEntry } from './types';

export type SpotKind = 'rock' | 'dust' | 'dune' | 'crater' | 'ice';
export interface ResearchSpot { id: string; /** tile coordinates of the spot (the centre of the tile) */ x: number; y: number; kind: SpotKind; /** XP for one collection (far spots pay more) */ xp: number; factId: string }
export interface Fact { id: string; title: string; text: string }

/** Energy for one collection (charged at the animation beat by ACTION_DEFS.collect_sample, never before). */
export const RESEARCH_ENERGY = 2;
export const XP_FLAG = 'xp';
const DONE_PREFIX = 'tmp_rs_';          // tmp_ flags are cleared by endSol: that is the "spots refresh every Sol" rule

/** XP values per kind, and the extra for a far spot (the truck is needed to reach those). */
export const KIND_XP: Record<SpotKind, number> = { dust: 2, rock: 3, dune: 3, crater: 4, ice: 5 };
export const FAR_BONUS = 2;
export const KIND_NAME: Record<SpotKind, string> = { dust: 'dust', rock: 'rock', dune: 'sand', crater: 'crater-rim rock', ice: 'ice' };

/** Ranks use the same five names as the Astronaut Quiz tiers (src/minigames/astronaut-quiz/config.ts). `at` = XP needed. */
export const RANKS = [
  { id: 'recruit', name: 'Space Recruit', at: 0 },
  { id: 'explorer', name: 'Space Explorer', at: 25 },
  { id: 'commander', name: 'Space Commander', at: 80 },
  { id: 'scientist', name: 'Solar Scientist', at: 160 },
  { id: 'galaxy', name: 'Galaxy Brain', at: 280 },
] as const;
export type Rank = (typeof RANKS)[number];
export const rankIndex = (xp: number): number => { let i = 0; RANKS.forEach((r, k) => { if (xp >= r.at) i = k; }); return i; };
export const rankFor = (xp: number): Rank => RANKS[rankIndex(xp)];
/** The next rank and how much XP is still needed (null at the top). */
export const nextRank = (xp: number): { rank: Rank; need: number } | null => { const n = RANKS[rankIndex(xp) + 1]; return n ? { rank: n, need: n.at - xp } : null; };

/** Short, true, kid-level facts. Several per kind; a spot always shows the same one (chosen by position). General science, NOT a NASA observation. */
export const FACTS: Record<SpotKind, Fact[]> = {
  rock: [
    { id: 'rock-rust', title: 'Why Mars is red', text: 'Mars rocks and dust contain iron that has rusted, a bit like a rusty nail. That rust makes the planet look red.' },
    { id: 'rock-basalt', title: 'Rocks made from lava', text: 'Many rocks on Mars are basalt, a dark rock that forms when lava cools. Hawaii and Iceland on Earth have it too.' },
    { id: 'rock-layers', title: 'Rocks keep a diary', text: 'Layers in rock show what happened first and what came later. Scientists read them like pages of a book.' },
  ],
  dust: [
    { id: 'dust-fine', title: 'Super-fine dust', text: 'Martian dust is finer than flour. It sticks to suits, wheels and solar panels, so crews brush and clean it away.' },
    { id: 'dust-devils', title: 'Dust devils', text: 'On Mars, small whirlwinds called dust devils spin across the ground and sometimes clean dust off solar panels.' },
  ],
  dune: [
    { id: 'dune-wind', title: 'Sand shaped by wind', text: 'Wind piles sand into dunes on Mars, just like in deserts on Earth. The thin air is still strong enough to move sand.' },
    { id: 'dune-ripples', title: 'Ripples in the sand', text: 'Small ripples on a dune show which way the wind blew. Scientists use them to learn about Mars weather.' },
  ],
  crater: [
    { id: 'crater-impact', title: 'How craters form', text: 'A crater is a bowl dug out when a space rock hits the ground. A bigger rock digs a wider, deeper bowl.' },
    { id: 'crater-many', title: 'A planet full of craters', text: 'Mars has a huge number of craters. The more craters an area has, the older its ground usually is.' },
  ],
  ice: [
    { id: 'ice-buried', title: 'Buried water ice', text: 'Scientists have found water ice under the ground on Mars, mostly near the poles. A spot like this is only a candidate until it is checked.' },
    { id: 'ice-water', title: 'Ice is future water', text: 'Water ice could be melted for drinking water and plants, so explorers look for it before they plan a base.' },
  ],
};
const ALL_FACTS: Fact[] = (Object.keys(FACTS) as SpotKind[]).flatMap(k => FACTS[k]);
export const factById = (id: string): Fact | undefined => ALL_FACTS.find(f => f.id === id);
/** Which fact a spot at (x, y) shows: stable, spread over the kind's facts. */
export const factIdFor = (kind: SpotKind, x: number, y: number): string => FACTS[kind][Math.abs(x * 31 + y * 17) % FACTS[kind].length].id;

export const getXp = (s: Pick<GameState, 'flags'>): number => { const v = s.flags[XP_FLAG]; return typeof v === 'number' && v > 0 ? Math.floor(v) : 0; };
/** Has this spot already been collected today? (A new Sol clears it.) */
export const spotDone = (s: Pick<GameState, 'flags'>, id: string): boolean => s.flags[DONE_PREFIX + id] === true;
/** Can the player collect now? Reasons are kid-friendly. */
export function canCollect(s: Pick<GameState, 'flags' | 'energy'>, spot: ResearchSpot): { ok: boolean; msg: string } {
  if (spotDone(s, spot.id)) return { ok: false, msg: 'You already collected here today. It sparkles again tomorrow.' };
  if (s.energy < RESEARCH_ENERGY) return { ok: false, msg: 'Too tired. Sleep to refill your energy.' };
  return { ok: true, msg: '' };
}

export interface CollectResult { ok: boolean; reason?: string; xp: number; total: number; rankUp: Rank | null; fact: Fact | null; /** true when this fact was new to the journal */ newFact: boolean }
/** The core effect, called at the animation beat. Adds XP, marks the spot done for today, writes ONE journal note per new fact. Energy is charged by the action runner, not here. */
export function collectSpot(s: GameState, spot: ResearchSpot): CollectResult {
  const none: CollectResult = { ok: false, xp: 0, total: getXp(s), rankUp: null, fact: null, newFact: false };
  if (spotDone(s, spot.id)) return { ...none, reason: 'done' };
  const before = getXp(s), total = before + spot.xp;
  s.flags[XP_FLAG] = total; s.flags[DONE_PREFIX + spot.id] = true;
  const fact = factById(spot.factId) ?? null, jid = `research:${spot.factId}`;
  let newFact = false;
  if (fact && !s.journal.some(j => j.id === jid)) {
    const entry: JournalEntry = { id: jid, sol: s.sol, title: `Field note: ${fact.title}`, happened: `I collected a ${KIND_NAME[spot.kind]} sample.`, decision: 'You gathered a sample.', why: 'Samples help scientists understand how Mars formed and where water might be.', science: fact.text, realData: false, kind: 'discovery' };
    s.journal.push(entry); newFact = true;
  }
  const a = rankIndex(before), b = rankIndex(total);
  return { ok: true, xp: spot.xp, total, rankUp: b > a ? RANKS[b] : null, fact, newFact };
}
