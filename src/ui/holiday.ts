// Holiday Mode switch (Christmas add-on). December only, OFF by default, remembered on this device. Purely visual: it never touches game state or saves.
// Everything that draws holiday things (menu snow, Mars snow, and later the decorations and outfits) asks THIS module and listens for changes.
import { isHolidaySeason } from '../core/holiday';

const KEY = 'mrp.holiday';
export const HOLIDAY_EVENT = 'mrp:holiday-change';

/** Dev-only preview outside December: open the game with ?holiday in the address. Never active in a production build. */
const devPreview = (): boolean => {
  try { return !!import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).has('holiday'); } catch { return false; }
};

/** Is Holiday Mode offered right now? Only in December (the snow button and the pause-menu button are hidden otherwise). */
export const holidayAvailable = (): boolean => isHolidaySeason(new Date()) || devPreview();

let memory: boolean | null = null; // what this session chose (also covers browsers that block storage)
const current = (): boolean => { if (memory !== null) return memory; try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };

/** Is Holiday Mode switched on? Always false outside December, even if it was left on last year. */
export const holidayOn = (): boolean => holidayAvailable() && current();

export function setHoliday(on: boolean): void {
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* private mode: stays off after a reload, still works this session */ }
  memory = on;
  window.dispatchEvent(new CustomEvent(HOLIDAY_EVENT, { detail: { on: holidayOn() } }));
}
export const toggleHoliday = (): boolean => { setHoliday(!holidayOn()); return holidayOn(); };

/** Run `cb` whenever Holiday Mode is switched on or off. Returns an unsubscribe function. */
export function onHolidayChange(cb: (on: boolean) => void): () => void {
  const h = () => cb(holidayOn());
  window.addEventListener(HOLIDAY_EVENT, h);
  return () => window.removeEventListener(HOLIDAY_EVENT, h);
}

/** Six-armed snowflake used on the top-bar button and the pause-menu button. */
const ARM = 'M12 2.5v19M9.4 5.2 12 7.8l2.6-2.6M9.4 18.8 12 16.2l2.6 2.6';
export const SNOWFLAKE_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${ARM}"/><path d="${ARM}" transform="rotate(60 12 12)"/><path d="${ARM}" transform="rotate(120 12 12)"/></g></svg>`;
