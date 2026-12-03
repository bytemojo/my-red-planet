// Snow that stacks up in the corners of the menu screen, like snow against a window. PURE height-map (no DOM) so the stacking and the "it slides off
// when it gets too tall" rule can be tested. src/ui/snow.ts draws it and turns the removed snow into falling lumps.

export interface Slide { col: number; mass: number }

export class SnowPile {
  /** Height in px of the snow in each column. */
  readonly h: Float32Array;
  constructor(readonly cols: number, private readonly cap: (col: number) => number, private readonly maxStep = 2.6) {
    this.h = new Float32Array(cols);
  }
  capAt(col: number): number { return this.cap(Math.max(0, Math.min(this.cols - 1, col))); }
  heightAt(col: number): number { return this.h[Math.max(0, Math.min(this.cols - 1, col))]; }
  add(col: number, mass: number): void {
    const c = Math.max(0, Math.min(this.cols - 1, Math.round(col)));
    this.h[c] += Math.max(0, mass);
  }
  /** Snow cannot stand steeper than `maxStep` px per column: the extra slides to the lower neighbour. Total snow is kept. */
  relax(passes = 2): void {
    const h = this.h;
    for (let p = 0; p < passes; p++) for (let c = 0; c < this.cols - 1; c++) {
      const d = h[c] - h[c + 1];
      if (d > this.maxStep) { const m = (d - this.maxStep) / 2; h[c] -= m; h[c + 1] += m; }
      else if (-d > this.maxStep) { const m = (-d - this.maxStep) / 2; h[c] += m; h[c + 1] -= m; }
    }
  }
  /** The column that is most over its limit, or -1 when every column is within its limit. `slack` scales the limit (1.15 = 15% taller before it counts). */
  overfull(slack = 1): number {
    let worst = -1, by = 0;
    for (let c = 0; c < this.cols; c++) { const over = this.h[c] - this.cap(c) * slack; if (over > by) { by = over; worst = c; } }
    return worst;
  }
  /** The heap around `col` breaks away: each column in the span keeps `keep` (0..1) of its snow. Returns what fell, per column. */
  collapse(col: number, span = 8, keep = 0.4): Slide[] {
    const out: Slide[] = [];
    for (let c = Math.max(0, col - span); c <= Math.min(this.cols - 1, col + span); c++) {
      const cut = this.h[c] * (1 - keep);
      if (cut > 0.5) { out.push({ col: c, mass: cut }); this.h[c] -= cut; }
    }
    return out;
  }
  /**
   * Fill the pile the way it looks after some snowfall: a thin, uneven sill along the whole bottom edge and a heap in each corner that is part-way
   * to its limit (`fill` 0..1 of the corner height). `rnd` returns 0..1. Total snow is kept by relaxing afterwards.
   */
  seed(rnd: () => number, sill: number, fill = 0.6): void {
    const a = rnd() * 6.28, b = rnd() * 6.28, c2 = rnd() * 6.28;
    for (let c = 0; c < this.cols; c++) {
      const bumps = 0.5 + 0.28 * Math.sin(c * 0.11 + a) + 0.22 * Math.sin(c * 0.37 + b);          // slow rolling drifts
      const base = sill * (0.5 + 0.45 * bumps);
      const corner = Math.max(0, this.cap(c) - sill) * fill * (0.82 + 0.3 * Math.sin(c * 0.23 + c2));
      this.h[c] = base + corner;
    }
    this.relax(60);
    for (let c = 0; c < this.cols; c++) this.h[c] = Math.min(this.h[c], this.cap(c) * 0.97); // never start over the limit
  }
  total(): number { let s = 0; for (let c = 0; c < this.cols; c++) s += this.h[c]; return s; }
}

/** A limit that is tall in the two bottom corners (`maxH`) and only a thin sill (`baseH`) along the rest of the bottom edge. */
export function cornerCap(cols: number, maxH: number, baseH: number, zoneCols: number): (col: number) => number {
  return (c: number) => baseH + (maxH - baseH) * Math.max(Math.exp(-c / zoneCols), Math.exp(-(cols - 1 - c) / zoneCols));
}

/**
 * A slide in progress. Real snow does not drop all at once: a crack opens where the heap is weakest, the slab slips, and the slip spreads outward
 * while the top of the heap moves most. `start` takes a snapshot of the heap around `col`; `step(dt)` then removes snow a little at a time
 * (smoothly eased, and later the further a column is from the crack) and returns what slid this step, per column. Each column ends with `keep` of its snow.
 */
export class Avalanche {
  private t = 0;
  private readonly cols: { col: number; h0: number; delay: number; cut: number }[] = [];
  constructor(private readonly pile: SnowPile, readonly col: number, span = 9, readonly keep = 0.4, readonly duration = 1.1) {
    for (let c = Math.max(0, col - span); c <= Math.min(pile.cols - 1, col + span); c++) {
      const d = Math.abs(c - col) / span;
      this.cols.push({ col: c, h0: pile.h[c], delay: d * 0.35 * duration, cut: 0 });
    }
  }
  get done(): boolean { return this.t >= this.duration * 1.35; }
  step(dt: number): Slide[] {
    this.t += dt;
    const out: Slide[] = [];
    for (const k of this.cols) {
      const p = Math.max(0, Math.min(1, (this.t - k.delay) / (this.duration * 0.65)));
      const e = p * p * (3 - 2 * p);                       // smoothstep: eases in, then eases out
      const want = k.h0 * (1 - this.keep) * e, more = want - k.cut;
      if (more > 0.05) { const m = Math.min(more, this.pile.h[k.col]); k.cut += m; this.pile.h[k.col] -= m; out.push({ col: k.col, mass: m }); }
    }
    return out;
  }
}
