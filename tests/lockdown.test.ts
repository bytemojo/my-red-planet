import { describe, expect, it } from 'vitest';
import { LOCKDOWN_HINTS, lockdownHint, nearLockedAirlock } from '../src/core/lockdown';

describe('storm lockdown guidance', () => {
  it('detects the doorway approach but not rooms away from the airlock', () => {
    expect(nearLockedAirlock(16, 17)).toBe(true);
    expect(nearLockedAirlock(13, 17)).toBe(false);
    expect(nearLockedAirlock(16, 14)).toBe(false);
  });

  it('cycles through the suggested indoor activities', () => {
    expect(LOCKDOWN_HINTS).toHaveLength(4);
    expect(LOCKDOWN_HINTS.map((_, i) => lockdownHint(i))).toEqual([...LOCKDOWN_HINTS]);
    expect(lockdownHint(4)).toBe(LOCKDOWN_HINTS[0]);
  });
});
