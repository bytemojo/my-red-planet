// Which background track should be playing? Pure and unit-tested (no DOM, no audio).
// December: the holiday song plays everywhere (menu AND gameplay, indoors and outside). It is independent of the visual
// Holiday Mode switch (snow, lights, outfits), which only changes how things look.
// Any other month: the menu and the indoor base use the indoor song, outside uses the outdoor song.
export type Track = 'indoor' | 'outdoor' | 'holiday';
export type MusicMode = 'menu' | 'game' | null;
export type MusicLocation = 'indoor' | 'outdoor';

export function pickTrack(mode: MusicMode, location: MusicLocation, december: boolean): Track | null {
  if (!mode) return null;
  if (december) return 'holiday';
  return mode === 'menu' ? 'indoor' : location;
}

/** Seconds for a track change. Long enough to feel like a blend, short enough that walking through a door still feels responsive. */
export const FADE_SECONDS = 2;

/** Equal-power fade curve from `from` to `to` (0..1 gain). Two of these (one up, one down) keep the loudness steady mid-fade. */
export function fadeCurve(from: number, to: number, steps = 48): Float32Array {
  const out = new Float32Array(steps);
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1), w = to > from ? Math.sin(t * Math.PI / 2) : 1 - Math.cos(t * Math.PI / 2);
    out[i] = from + (to - from) * w;
  }
  return out;
}
