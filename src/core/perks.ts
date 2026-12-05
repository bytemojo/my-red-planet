import { RANKS, getXp, rankIndex, type Rank } from './research';
import type { GameState } from './types';

export type RankId = Rank['id'];
export interface Perk {
  rank: RankId;
  name: string;
  text: string;
  taskTime?: number;
}

export const PERKS: readonly Perk[] = [
  { rank: 'explorer', name: 'Quick Hands', text: 'Everyday tasks are 20% faster.', taskTime: 0.8 },
  { rank: 'commander', name: 'Steady Hands', text: 'Everyday tasks are 35% faster.', taskTime: 0.65 },
  { rank: 'scientist', name: 'Lab Speed', text: 'Everyday tasks are 50% faster.', taskTime: 0.5 },
];

const unlockedAt = (xp: number): Perk[] => { const i = rankIndex(xp); return PERKS.filter(p => RANKS.findIndex(r => r.id === p.rank) <= i); };
export const perksUnlocked = (xp: number): Perk[] => unlockedAt(xp);
export const perkForRank = (id: RankId): Perk | null => PERKS.find(p => p.rank === id) ?? null;

export function nextPerk(xp: number): { perk: Perk; need: number } | null {
  const perk = PERKS.find(p => RANKS.find(r => r.id === p.rank)!.at > xp);
  if (!perk) return null;
  return { perk, need: RANKS.find(r => r.id === perk.rank)!.at - xp };
}

export const taskTime = (xp: number): number => Math.max(0.5, unlockedAt(xp).reduce((m, p) => Math.min(m, p.taskTime ?? 1), 1));
export const taskTimeFor = (s: Pick<GameState, 'flags'>): number => taskTime(getXp(s));

export interface XpProgress {
  rankNo: number;
  rankName: string;
  xp: number;
  into: number;
  span: number;
  pct: number;
  label: string;
  max: boolean;
}

export function xpProgress(xp: number): XpProgress {
  const value = Math.max(0, Math.floor(xp)), i = rankIndex(value), rank = RANKS[i], next = RANKS[i + 1];
  if (!next) return { rankNo: i + 1, rankName: rank.name, xp: value, into: value - rank.at, span: 0, pct: 100, label: `${rank.name}, ${value} XP. Top rank.`, max: true };
  const into = value - rank.at, span = next.at - rank.at;
  return { rankNo: i + 1, rankName: rank.name, xp: value, into, span, pct: Math.round(into / span * 100), label: `${rank.name}, ${value} XP. ${next.at - value} XP to ${next.name}.`, max: false };
}
