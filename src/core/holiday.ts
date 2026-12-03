// Holiday Mode (Christmas add-on). It is a purely visual, December-only extra: nothing here touches game state, saves or the simulation.
// Pure and unit-tested (no DOM, no storage). The on/off switch itself lives in src/ui/holiday.ts.

/** JavaScript months are 0-based, so 11 is December. */
export const HOLIDAY_MONTH = 11;

/** True during December in the player's own local time. Outside December Holiday Mode is not offered at all. */
export function isHolidaySeason(date: Date): boolean {
  return date.getMonth() === HOLIDAY_MONTH;
}
