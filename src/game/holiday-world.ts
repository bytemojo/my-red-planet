// @ts-nocheck
// Holiday Mode on MARS (Part 1): snow falls outside (with wind gusts), the red sand turns to snow and blue ice, rocks and cliffs wear snow caps with icicles,
// and the player leaves real footprints and kicks up snow clumps. Everything is drawn on top of the normal world and simply hidden when Holiday Mode is off,
// so turning it off puts the normal red Mars straight back and gameplay never stops. Nothing here reads or changes game state (it only LOOKS at it).
// Part 2 (decorations) and Part 3 (outfits) subscribe to the same switch: onHolidayChange() in ui/holiday.ts, and `world.holiday.on` here.
import { CRATERS, T, W, H } from './layout';
import { hash } from './ground';
import { ICE_BLUE, ICE_DEEP, iceCraterOps, snowTileOps } from './snowground';
import { gustStreak, makeFlake, stepFlake, windAt } from './snowmath';
import { holidayOn, onHolidayChange } from '../ui/holiday';
import { bakeStatic } from './bake';

const FOOT_LIFE = 16;        // seconds a footprint stays visible before the snow blows back over it
const MAX_PRINTS = 56, STEP_PX = 15;

export function buildHolidayWorld(scene, world, ctx, data) {
  const { inside, kind, terrain, rocks } = data;
  const reduceMo = () => typeof document !== 'undefined' && (document.documentElement.dataset.reduce === '1' || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches));
  // ----- which tiles are open snowy ground (same rule the red ground uses: not inside the base, not a cliff). The airlock pad stays bare metal. -----
  const airlockPad = (x, y) => x >= 14 && x <= 17 && y >= 18 && y <= 20;
  const solarPad = (x, y) => x >= 9 && x <= 29 && y >= 21 && y <= 27;
  const snowy = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !inside[y][x] && kind[y][x] !== 'ridge' && !airlockPad(x, y);
  const inRoofed = (px, py) => { const x = Math.floor(px / T), y = Math.floor(py / T); return x < 0 || y < 0 || x >= W || y >= H || inside[y][x] || kind[y][x] === 'wall' || kind[y][x] === 'glass'; };

  const layers = []; // everything that must hide when Holiday Mode is off
  let built = false, groundG = null;
  const capRows = new Map();
  const capAt = (y) => { let g = capRows.get(y); if (!g) { g = scene.add.graphics().setDepth((y + 1) * T + 1); capRows.set(y, g); } return g; };
  const replay = (g, ops) => ops.forEach(o => { if (o.a <= 0) return; if (o.k === 'rect') { g.fillStyle(o.c, o.a); g.fillRect(o.x, o.y, o.w, o.h); } else if (o.k === 'ell') { g.fillStyle(o.c, o.a); g.fillEllipse(o.x, o.y, o.w, o.h); } else { g.lineStyle(o.lw, o.c, o.a); g.lineBetween(o.x1, o.y1, o.x2, o.y2); } });
  const offset = (ops, ox, oy) => ops.map(o => o.k === 'line' ? { ...o, x1: o.x1 + ox, y1: o.y1 + oy, x2: o.x2 + ox, y2: o.y2 + oy } : { ...o, x: o.x + ox, y: o.y + oy });

  function build() { // drawn once, the first time Holiday Mode is switched on (so other months pay nothing)
    built = true;
    groundG = scene.add.graphics().setDepth(1);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (snowy(x, y)) replay(groundG, offset(snowTileOps(x, y, terrain[y][x], solarPad(x, y)), x * T, y * T));
    CRATERS.forEach(([cx, cy, r]) => replay(groundG, iceCraterOps(cx, cy, r)));
    layers.push(groundG = bakeStatic(scene, groundG)); // finished: one texture instead of thousands of redrawn tiles
    // cliffs: snow on the top face, a bright lip on the front face, and a few icicles hanging down
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (kind[y][x] === 'ridge') {
      const g = capAt(y), px = x * T, py = y * T, r = (s) => hash(x, y, 300 + s);
      g.fillStyle(0xf4f9ff, 1); g.fillRect(px, py - 18, T, 32); g.fillStyle(0xdbe8f6, 1); g.fillRect(px, py + 2, T, 12);
      g.fillStyle(0xffffff, 0.9); g.fillRect(px + 3 + r(1) * 8, py - 14 + r(2) * 6, 10 + r(3) * 8, 3);
      g.fillStyle(0xffffff, 1); g.fillRect(px, py + 14, T, 5); g.fillStyle(ICE_BLUE, 0.9); g.fillRect(px, py + 18, T, 1);
      for (let i = 0; i < 3; i++) if (r(10 + i) < 0.7) { const ix = px + 3 + i * 10 + r(20 + i) * 4, len = 4 + r(30 + i) * 7; g.fillStyle(0xdff1ff, 0.95); g.fillTriangle(ix, py + 19, ix + 3, py + 19, ix + 1.5, py + 19 + len); }
    }
    // rocks: a rounded snow cap on top and a little drift against the foot
    rocks.forEach(([x, y, w]) => { const g = capAt(y), px = x * T, py = y * T, pw = w * T;
      g.fillStyle(0xdbe8f6, 1); g.fillRoundedRect(px + 3, py - 8, pw - 6, 22, 6); g.fillStyle(0xffffff, 1); g.fillRoundedRect(px + 4, py - 9, pw - 8, 15, 6);
      g.fillStyle(ICE_DEEP, 0.3); g.fillEllipse(px + pw / 2 + 4, py + T - 3, pw - 2, 7); g.fillStyle(0xffffff, 0.9); g.fillEllipse(px + pw / 2, py + T - 5, pw - 6, 6); });
    capRows.forEach((g, y) => { layers.push(bakeStatic(scene, g)); capRows.set(y, null); }); // snow caps are finished too
  }

  // ----- falling snow: world-space flakes inside the camera view; flakes over the roofed base are skipped (it snows outside only) -----
  const fg = scene.add.graphics().setDepth(9400); layers.push(fg);
  let flakes = [], clock = 0;
  const cam = scene.cameras.main;
  const wantFlakes = (vw, vh) => Math.max(70, Math.min(380, Math.round((vw * vh) / 5600)));
  function drawSnow(dt, t) {
    const v = cam.worldView, mx = 48, x0 = v.x - mx, y0 = v.y - mx, vw = v.width + mx * 2, vh = v.height + mx * 2, want = wantFlakes(v.width, v.height);
    while (flakes.length < want) { const f = makeFlake(Math.random, vw, vh, Math.random(), true); f.x += x0; f.y += y0; flakes.push(f); }
    if (flakes.length > want) flakes.length = want;
    const wind = windAt(clock);
    fg.clear();
    const classes = [[0.55, 1], [0.8, 2], [0.95, 3]]; // pixel-art flakes: 1, 2 and 3 px squares, far to near
    for (let k = 0; k < 3; k++) {
      fg.fillStyle(0xffffff, classes[k][0]);
      for (const f of flakes) {
        const c = f.depth < 0.34 ? 0 : f.depth < 0.67 ? 1 : 2; if (c !== k) continue;
        if (!reduceMo()) stepFlake(f, dt, wind, 1); // reduced motion: the flakes hang still
        if (f.y > y0 + vh) { f.y = y0 - 4; f.x = x0 + Math.random() * vw; } else if (f.y < y0 - 8) f.y = y0 + vh;
        if (f.x > x0 + vw) f.x -= vw; else if (f.x < x0) f.x += vw;
        if (inRoofed(f.x, f.y)) continue;
        const s = classes[k][1], st = Math.round(gustStreak(wind, f.depth, 5));
        fg.fillRect(Math.round(f.x), Math.round(f.y), s + (wind > 0 ? st : 0), s);
        if (wind < 0 && st) fg.fillRect(Math.round(f.x) - st, Math.round(f.y), st, s);
      }
    }
    // frost glints: a few snow crystals twinkle on the ground
    if (!reduceMo()) {
      const tx0 = Math.max(0, Math.floor(v.x / T)), tx1 = Math.min(W - 1, Math.ceil((v.x + v.width) / T)), ty0 = Math.max(0, Math.floor(v.y / T)), ty1 = Math.min(H - 1, Math.ceil((v.y + v.height) / T));
      for (let y = ty0; y <= ty1; y++) for (let x = tx0; x <= tx1; x++) { if (hash(x, y, 500) > 0.05 || !snowy(x, y)) continue;
        const a = Math.max(0, Math.sin(t / 340 + hash(x, y, 501) * 6.28)) ** 6; if (a < 0.15) continue;
        const gx = x * T + hash(x, y, 502) * 28, gy = y * T + hash(x, y, 503) * 28; fg.fillStyle(0xffffff, a); fg.fillRect(gx - 1, gy, 3, 1); fg.fillRect(gx, gy - 1, 1, 3); }
    }
  }

  // ----- footprints and kicked-up snow while walking outside -----
  const pg = scene.add.graphics().setDepth(2.5); layers.push(pg);
  const cg = scene.add.graphics().setDepth(9300); layers.push(cg);
  let prints = [], bits = [], lastX = null, lastY = null, dist = 0, side = 1;
  const clearTrail = () => { prints = []; bits = []; pg.clear(); cg.clear(); lastX = lastY = null; };
  function walkTrail(dt) {
    const p = world.player, st = ctx.state(); if (!p) return;
    const onFoot = st && st.outside && p.visible && !scene.inTruck;
    if (onFoot && lastX !== null) {
      const dx = p.x - lastX, dy = p.y - lastY, d = Math.hypot(dx, dy);
      if (d > 0.05 && d < 40) { dist += d;
        const tx = Math.floor(p.x / T), ty = Math.floor((p.y - 2) / T);
        while (dist >= STEP_PX) { dist -= STEP_PX; side = -side;
          if (!snowy(tx, ty)) continue;
          const a = Math.atan2(dy, dx), nx = -Math.sin(a), ny = Math.cos(a);
          prints.push({ x: p.x + nx * 3 * side - Math.cos(a) * 2, y: p.y - 2 + ny * 2.2 * side, a, age: 0 }); if (prints.length > MAX_PRINTS) prints.shift();
          for (let i = 0; i < 3; i++) bits.push({ x: p.x + (Math.random() * 6 - 3), y: p.y - 1, z: 0, vx: (Math.random() - 0.5) * 36 - Math.cos(a) * 14, vz: 34 + Math.random() * 34, life: 0.5 + Math.random() * 0.25, age: 0, puff: i === 0 });
        }
      }
    }
    lastX = p.x; lastY = p.y;
    // draw prints: dark blue dent + bright rim, fading to nothing as the snow drifts back
    pg.clear();
    for (let i = prints.length - 1; i >= 0; i--) { const q = prints[i]; q.age += dt; const k = 1 - q.age / FOOT_LIFE; if (k <= 0) { prints.splice(i, 1); continue; }
      pg.save(); pg.translateCanvas(q.x, q.y); pg.rotateCanvas(q.a);
      pg.fillStyle(0xffffff, 0.5 * k); pg.fillEllipse(-0.7, -0.8, 6, 3.4);
      pg.fillStyle(0x7f9cc2, 0.75 * k); pg.fillEllipse(0, 0.4, 5.5, 3.2);
      pg.fillStyle(0x5b7aa3, 0.5 * k); pg.fillEllipse(0.6, 0.6, 3.4, 1.8); pg.restore(); }
    cg.clear();
    for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.age += dt; if (b.age >= b.life) { bits.splice(i, 1); continue; }
      b.vz -= 230 * dt; b.z = Math.max(0, b.z + b.vz * dt); b.x += b.vx * dt; const k = 1 - b.age / b.life;
      if (b.puff) { cg.fillStyle(0xffffff, 0.45 * k); cg.fillCircle(b.x, b.y - b.z - 2, 2 + (1 - k) * 4); }
      else { cg.fillStyle(i % 2 ? 0xffffff : 0xcfe0f4, 0.95 * k); cg.fillRect(Math.round(b.x), Math.round(b.y - b.z), 2, 2); } }
  }

  // ----- the switch -----
  const holiday = world.holiday = { on: false };
  function apply() {
    const on = holidayOn(); holiday.on = on; world.holidayOn = on;
    if (on && !built) build();
    layers.forEach(g => g.setVisible(on));
    if (!on) { clearTrail(); fg.clear(); }
  }
  if (world.holidayOff) world.holidayOff(); // the world is built again for a fresh session: drop the old listener
  world.holidayOff = onHolidayChange(apply);
  apply();
  world.dyn.push(t => { if (!holiday.on) return; const dt = Math.min(0.05, (scene.game.loop.delta || 16) / 1000); clock += dt; drawSnow(dt, t); walkTrail(dt); });
  return holiday;
}
