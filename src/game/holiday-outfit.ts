// Holiday Mode, Part 3a: matching Christmas clothes. Pure (no Phaser): it only turns one CharSpec into another, so it is unit-tested.
// The player and every crew member get the SAME colours (red top, white fur trim, dark-green trousers, brown boots, green blanket, Santa hat);
// skin, hair, hair style and build stay theirs, so everyone is still recognisable. The Phaser side (second texture set, swapped by the switch) is in sprites.ts.
import type { CharSpec } from './pixelart';

export const XMAS_COLORS = { top: 0xc8302f, bottom: 0x1f6b3a, trim: 0xffffff, boots: 0x3b2a22, blanket: 0x2f8f4a } as const;

/** The festive version of a character. Never mutates `spec`. Works for the EVA suit too (the helmet wears the hat, the suit gets red trim in pixelart.ts). */
export function holidayOutfit(spec: CharSpec): CharSpec {
  return { ...spec, top: XMAS_COLORS.top, bottom: XMAS_COLORS.bottom, shoes: XMAS_COLORS.boots, accent: XMAS_COLORS.trim, blanket: XMAS_COLORS.blanket, hat: 'santa' };
}
