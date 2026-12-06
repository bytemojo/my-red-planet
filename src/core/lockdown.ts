export const LOCKDOWN_HINTS = [
  'While you wait, check out the microscope in the lab.',
  'While you wait, try exercising in the gym.',
  'While you wait, water your plants.',
  'While you wait, try the Astronaut Quiz.',
] as const;

export function nearLockedAirlock(tileX: number, tileY: number): boolean {
  return tileX >= 14.5 && tileX <= 17 && tileY >= 15 && tileY <= 20;
}

export function lockdownHint(index: number): string {
  const i = ((Math.floor(index) % LOCKDOWN_HINTS.length) + LOCKDOWN_HINTS.length) % LOCKDOWN_HINTS.length;
  return LOCKDOWN_HINTS[i];
}
