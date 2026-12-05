// THE ROVER REPAIR (pure: no Phaser, no DOM). After the storm the parked rover can be fixed with a spare part, once David has talked you through it (story/david.ts).
// Same rules as the dish repair: outside, a spare part in hand, one part and some energy spent at the beat. Rapport matters: with 2+ hearts David guides your hands, so it costs less energy.
// When fixed, flags.rover_fixed is set and the rover becomes the friendly follower pup (core/roverDog.ts). The flag lives in GameState.flags, so no save-version change.
import { ACTION_ENERGY } from './constants';
import { MAX_HEARTS, heartsOf } from './crewlife';
import { davidBriefed } from '../story/david';
import type { GameState } from './types';

export const ROVER_FIXED_FLAG = 'rover_fixed';
export const ROVER_GUIDED_HEARTS = 2, ROVER_GUIDED_ENERGY = 8;
export const roverFixed = (s: Pick<GameState, 'flags'>): boolean => !!s.flags[ROVER_FIXED_FLAG];
/** The storm is over: Episode 1 has reached the "after" phase or later. */
export const stormOver = (s: Pick<GameState, 'ep'>): boolean => !!s.ep && (s.ep.phase === 'after' || s.ep.phase === 'ice' || s.ep.phase === 'done');
export const roverGuided = (s: Pick<GameState, 'crew'>): boolean => heartsOf(s, 'david') >= ROVER_GUIDED_HEARTS;
/** Energy the repair costs right now (act() checks the full price first, then spends this). */
export const roverRepairCost = (s: Pick<GameState, 'crew'>): number => roverGuided(s) ? Math.min(ROVER_GUIDED_ENERGY, ACTION_ENERGY.repair_rover) : ACTION_ENERGY.repair_rover;

/** Why the rover cannot be repaired right now (null = can). Pure. */
export function roverProblem(s: Pick<GameState, 'flags' | 'outside' | 'energy' | 'ep' | 'crew'>, partInHand: boolean, parts: number): string | null {
  if (!stormOver(s)) return 'The rover can only be fixed after the storm has passed.';
  if (roverFixed(s)) return 'The rover already works.';
  if (!davidBriefed(s)) return 'Ask David about the rover first. Use the intercom: he will talk you through the repair.';
  if (!s.outside) return 'The rover is outside.';
  if (!partInHand) return 'Hold a spare part first. Take one from the storage room.';
  if (parts < 1) return 'There are no spare parts left.';
  if (s.energy < roverRepairCost(s)) return 'You are too tired to repair it. Sleep to get your energy back.';
  return null;
}

/** The repair is done: the rover works and David is pleased (one heart, never above the maximum). */
export function fixRover(s: GameState): void {
  s.flags[ROVER_FIXED_FLAG] = 1;
  if (heartsOf(s, 'david') < MAX_HEARTS) s.crew.david.friendship += 1;
  s.journal.push({ id: 'rover_fixed', sol: s.sol, title: 'The rover is fixed', happened: 'You swapped the cracked wheel part and the rover rolled again.', decision: 'You talked it through with David, then did the repair yourself.', why: 'A rover with six wheels can lose one and still be fixed, if the crew works together.', science: 'Mars rovers have six wheels on a rocker-bogie frame, so the wheels climb rocks and keep touching the ground.', realData: false, kind: 'event' });
}

/** What the parked-rover card says right now. */
export function roverStateText(s: Pick<GameState, 'flags' | 'ep'>, lockedText: string): string {
  if (!stormOver(s)) return lockedText;
  if (roverFixed(s)) return 'The rover is fixed and happy. It follows you around outside, and goes back to studying the Martian surface when you go in.';
  if (!davidBriefed(s)) return 'The storm cracked the middle wheel. Call David on the intercom: he is an engineer and will talk you through the repair.';
  return 'David has talked you through it. Suit up, hold a spare part from storage, and press E at the rover to kneel and swap the wheel part.';
}
