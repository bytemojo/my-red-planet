// Chunk 3c: the "Uncharted, turn back" message. PURE (no Phaser, no DOM). The scene asks `nearRock` whether the walker or the truck is touching the
// hills (or the old edge ridge) and feeds the answer to `stepOuting`, which says when to show the message: once per outing, never again until the
// explorer has been back inside the base. Wording is kid-safe and calm: nothing is damaged, the way back is simply the other direction.
export const UNCHARTED_TITLE = 'Uncharted. Turn back!';
export const UNCHARTED_TEXT = 'Huge rocky hills block the way. Nobody has mapped what is beyond them yet.';
/** How far (px) from the feet the hills count as "touched": a little more than the collision box, so the message shows as the way ends. The truck is bigger. */
export const UNCHARTED_REACH = { walk: 14, truck: 30 } as const;
const TILE = 32;

/** True when any tile within `reach` px of the feet (x, y) is hill or edge ridge. `isRock(tx, ty)` is the map's own test (true off the map). Pure. */
export function nearRock(isRock: (tx: number, ty: number) => boolean, x: number, y: number, reach: number): boolean {
  const x0 = Math.floor((x - reach) / TILE), x1 = Math.floor((x + reach) / TILE), y0 = Math.floor((y - reach) / TILE), y1 = Math.floor((y + reach) / TILE);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (isRock(tx, ty)) return true;
  return false;
}

/** The only memory: has the message been shown on this outing? (Never saved: a reloaded game simply allows it once more.) */
export interface OutingState { warned: boolean }
export const newOuting = (): OutingState => ({ warned: false });

/** One frame. `away` = outside the base or driving the truck; `touching` = the hills are within reach. fire = show the message now. */
export function stepOuting(st: OutingState, away: boolean, touching: boolean): { state: OutingState; fire: boolean } {
  if (!away) return { state: st.warned ? newOuting() : st, fire: false };   // back inside: the next outing may warn again
  if (touching && !st.warned) return { state: { warned: true }, fire: true };
  return { state: st, fire: false };
}
