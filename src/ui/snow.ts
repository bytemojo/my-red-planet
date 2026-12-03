// Holiday Mode snow on the MENU screen. Two canvases: one BEHIND the menu buttons (small, slow, dim flakes) and one IN FRONT (big, soft, bright flakes),
// so the snow floats around the buttons like real snow. One shared wind (gusts bend the flakes into short streaks). Front flakes that land near the
// bottom corners stack up into heaps; when a heap gets too tall a lump breaks away and tumbles down, like snow piled against a window.
// The menu never opens bare: a thin drift already lies along the bottom edge and each corner has a heap part-way up. Flakes landing add to it a little at a time,
// and when a heap gets too tall a crack opens and it slides away gradually (Avalanche), shedding lumps and powder, then builds up again.
// Reduced motion: no animation at all, one still frame with the starting piles.
import { holidayOn, onHolidayChange } from './holiday';
import { settings } from './audio';
import { $ } from './ui';
import { makeFlake, stepFlake, windAt, gustStreak, type Flake } from '../game/snowmath';
import { SnowPile, Avalanche, cornerCap } from '../game/snowpile';

const COL_W = 6;              // px per pile column
const PILE_FLAKE_MASS = 9;    // px of snow one front flake adds to a pile (tuned so a corner heap reaches its limit in about a minute)
const SILL_H = 8;             // the thin layer along the rest of the bottom edge

interface Lump { x: number; y: number; vx: number; vy: number; r: number }
interface Spark { x: number; y: number; vx: number; vy: number; life: number }

let sprite: HTMLCanvasElement | null = null;
/** A soft white dot, drawn once and stamped for every flake (cheap, and it gives the front flakes their glow). */
function flakeSprite(): HTMLCanvasElement {
  if (sprite) return sprite;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.35, 'rgba(240,250,255,.85)'); grad.addColorStop(1, 'rgba(235,247,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return (sprite = c);
}

let back: HTMLCanvasElement, front: HTMLCanvasElement, bx: CanvasRenderingContext2D, fx: CanvasRenderingContext2D;
let w = 0, h = 0, dpr = 1, raf = 0, last = 0, clock = 0, running = false, inited = false;
let backFlakes: Flake[] = [], frontFlakes: Flake[] = [], pile: SnowPile, lumps: Lump[] = [], sparks: Spark[] = [], slides: Avalanche[] = [], trigger = 1.1, slideGap = 0;

const reduced = () => settings.reduce || document.documentElement.dataset.reduce === '1';
const zonePx = () => Math.max(70, Math.min(190, w * 0.14));
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  w = front.clientWidth; h = front.clientHeight;
  if (!w || !h) return;
  for (const [c, x] of [[back, bx], [front, fx]] as const) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); x.setTransform(dpr, 0, 0, dpr, 0, 0); }
  const area = w * h, rnd = Math.random;
  backFlakes = Array.from({ length: Math.round(clamp(area / 9000, 50, 170)) }, () => makeFlake(rnd, w, h, 0.05 + rnd() * 0.4));
  frontFlakes = Array.from({ length: Math.round(clamp(area / 20000, 26, 74)) }, () => spawnFront(true));
  const cols = Math.ceil(w / COL_W), maxH = clamp(h * 0.125, 54, 112);
  pile = new SnowPile(cols, cornerCap(cols, maxH, SILL_H, zonePx() / COL_W / 2.2));
  lumps = []; sparks = []; slides = []; trigger = 1.05 + rnd() * 0.2; slideGap = 0;
  pile.seed(rnd, SILL_H, reduced() ? 0.65 : 0.6 + rnd() * 0.2); // already snowed on when the menu opens
}

/** A new front flake. Over half of them are born near the two side edges, so the corner heaps grow in a sensible time. */
function spawnFront(scatter: boolean): Flake {
  const f = makeFlake(Math.random, w, h, 0.55 + Math.random() * 0.45, scatter);
  if (Math.random() < 0.55) { const d = Math.random() ** 2 * zonePx() * 1.3; f.x = Math.random() < 0.5 ? d : w - d; }
  return f;
}

const radius = (f: Flake, front: boolean) => (front ? 1.8 + f.depth * 3.4 : 0.9 + f.depth * 2.2) * (0.8 + ((f.freq - 0.6) / 1.2) * 0.4); // each flake its own size

function drawFlake(x: CanvasRenderingContext2D, f: Flake, wind: number, isFront: boolean) {
  const r = radius(f, isFront), s = flakeSprite(), streak = gustStreak(wind, f.depth);
  const base = isFront ? 0.55 + f.depth * 0.45 : 0.25 + f.depth * 0.55;
  const a = base * Math.min(1, Math.max(0, (f.y + 12) / 40)) * (0.88 + 0.12 * Math.sin(f.phase * 3.1)); // fades in at the top, shimmers a touch
  x.globalAlpha = a;
  if (streak > 0.6) { // gust: stretch the flake along the wind
    x.save(); x.translate(f.x, f.y); x.rotate(Math.atan2(f.vy * 0.04, wind * 3)); x.drawImage(s, -r - streak, -r, (r + streak) * 2, r * 2); x.restore();
  } else x.drawImage(s, f.x - r, f.y - r, r * 2, r * 2);
}

function drawPile(x: CanvasRenderingContext2D) {
  const hs = pile.h, cols = pile.cols;
  const top = (c: number) => h - ((hs[Math.max(0, c - 1)] + hs[c] * 2 + hs[Math.min(cols - 1, c + 1)]) / 4) - Math.sin(c * 1.7) * 0.7;
  const grad = x.createLinearGradient(0, h - clamp(h * 0.125, 54, 112), 0, h);
  grad.addColorStop(0, '#ffffff'); grad.addColorStop(1, '#c9defa');
  x.save(); x.globalAlpha = 1; x.shadowColor = 'rgba(150,205,255,.55)'; x.shadowBlur = 9; x.fillStyle = grad;
  x.beginPath(); x.moveTo(0, h);
  for (let c = 0; c < cols; c++) x.lineTo(c * COL_W, top(c));
  x.lineTo(w, top(cols - 1)); x.lineTo(w, h); x.closePath(); x.fill();
  x.shadowBlur = 0; x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 1.5; x.beginPath();
  for (let c = 0; c < cols; c++) { const px = c * COL_W, py = top(c); c ? x.lineTo(px, py) : x.moveTo(px, py); }
  x.stroke(); x.restore();
}

/** Lumps and powder thrown off by the snow that slid this step. */
function shedFrom(slid: { col: number; mass: number }[], away: number) {
  for (const s of slid) {
    const top = h - pile.heightAt(s.col);
    if (Math.random() < Math.min(0.9, s.mass * 0.4)) lumps.push({ x: s.col * COL_W, y: top - 1, vx: away * (14 + Math.random() * 60), vy: -4 - Math.random() * 30, r: clamp(1.6 + s.mass * 1.1, 1.8, 5.5) });
    if (Math.random() < 0.55) sparks.push({ x: s.col * COL_W + Math.random() * COL_W, y: top, vx: away * Math.random() * 40 + (Math.random() - 0.5) * 24, vy: -8 - Math.random() * 28, life: 0.5 + Math.random() * 0.5 });
  }
}

function step(dt: number) {
  clock += dt;
  const wind = windAt(clock);
  for (const f of backFlakes) { stepFlake(f, dt, wind, 1); if (f.y > h + 6) { f.y = -6; f.x = Math.random() * w; } if (f.x > w + 20) f.x = -20; else if (f.x < -20) f.x = w + 20; }
  for (let i = 0; i < frontFlakes.length; i++) {
    const f = frontFlakes[i]; stepFlake(f, dt, wind, 1);
    if (f.x > w + 30) f.x = -30; else if (f.x < -30) f.x = w + 30;
    const col = Math.round(f.x / COL_W), ground = h - pile.heightAt(col);
    if (f.y > ground - 1 && col >= 0 && col < pile.cols) {
      const inCorner = pile.capAt(col) > SILL_H * 2;
      if (inCorner || pile.heightAt(col) < SILL_H) { // a landing flake settles over a few columns, so the heap grows as a smooth mound
        const m = inCorner ? PILE_FLAKE_MASS * (0.5 + f.depth * 0.5) : 1.2;
        pile.add(col - 1, m * 0.25); pile.add(col, m * 0.5); pile.add(col + 1, m * 0.25);
      }
      frontFlakes[i] = spawnFront(false);
    } else if (f.y > h + 10) frontFlakes[i] = spawnFront(false);
  }
  pile.relax(2);
  slideGap -= dt;
  const over = pile.overfull(trigger); // each heap lets go at a slightly different height, so it never happens like clockwork
  if (over >= 0 && slideGap <= 0 && slides.length < 2) {
    if (pile.capAt(over) > SILL_H * 2) { slides.push(new Avalanche(pile, over, 9, 0.3 + Math.random() * 0.2, 0.9 + Math.random() * 0.5)); slideGap = 2.5; trigger = 1.05 + Math.random() * 0.2; }
    else pile.collapse(over, 3, 0.6);
  }
  for (let i = slides.length - 1; i >= 0; i--) {
    const a = slides[i]; shedFrom(a.step(dt), a.col < pile.cols / 2 ? 1 : -1); // lumps tumble toward the middle of the screen
    if (a.done) slides.splice(i, 1);
  }
  for (let i = lumps.length - 1; i >= 0; i--) { // falling lumps: gravity, and a small burst where they land on the heap or the floor
    const l = lumps[i]; l.vy += 760 * dt; l.x += l.vx * dt; l.y += l.vy * dt;
    const ground = h - pile.heightAt(Math.round(l.x / COL_W));
    if (l.y + l.r >= ground || l.y > h) {
      for (let k = 0; k < 4; k++) sparks.push({ x: l.x, y: Math.min(l.y, ground), vx: (Math.random() - 0.5) * 90, vy: -15 - Math.random() * 50, life: 0.45 + Math.random() * 0.3 });
      lumps.splice(i, 1);
    }
  }
  for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; s.life -= dt; s.vy += 420 * dt; s.x += s.vx * dt; s.y += s.vy * dt; if (s.life <= 0) sparks.splice(i, 1); }
}

function draw(wind: number) {
  bx.clearRect(0, 0, w, h); fx.clearRect(0, 0, w, h);
  for (const f of backFlakes) drawFlake(bx, f, wind, false);
  bx.globalAlpha = 1;
  drawPile(fx);
  for (const f of frontFlakes) drawFlake(fx, f, wind, true);
  fx.globalAlpha = 1; fx.fillStyle = '#ffffff';
  for (const l of lumps) { fx.beginPath(); fx.arc(l.x, l.y, l.r, 0, Math.PI * 2); fx.fill(); }
  for (const s of sparks) { fx.globalAlpha = Math.max(0, s.life * 2); fx.fillRect(s.x - 1, s.y - 1, 2, 2); }
  fx.globalAlpha = 1;
}

function frame(now: number) {
  if (!running) { raf = 0; return; }
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
  step(dt); draw(windAt(clock));
  raf = requestAnimationFrame(frame);
}

function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }

/** Show or hide the snow depending on: December + switched on + the menu is on screen. Safe to call any time. */
function sync() {
  if (!inited) return;
  const want = holidayOn() && !$('#menu').hidden;
  back.hidden = front.hidden = !want;
  if (!want) { stop(); return; }
  resize();
  if (reduced()) { stop(); clock = 4; draw(0); return; }
  if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
}

export const menuSnow = {
  init() {
    if (inited) return;
    back = $('#snow-back') as HTMLCanvasElement; front = $('#snow-front') as HTMLCanvasElement;
    bx = back.getContext('2d')!; fx = front.getContext('2d')!;
    inited = true;
    onHolidayChange(sync);
    addEventListener('resize', () => { if (!front.hidden) sync(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else sync(); });
    sync();
  },
  sync,
};
