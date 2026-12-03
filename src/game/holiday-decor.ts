// @ts-nocheck
// Holiday Mode, Parts 2a + 3a (Phaser side): the Christmas tree with presents in the Rec Room corner, and the switch that gives the player and the whole crew their
// Christmas clothes. Purely visual: nothing here reads or changes game state, collision or saves. Everything is built the first time Holiday Mode is switched on
// and hidden again when it is off (the festive textures are simply no longer asked for), exactly like holiday-world.ts.
// WHERE things go is data in holiday-decor-data.ts (tested against the real map).
import { T } from './layout';
import { LIGHT_COLORS, PRESENTS, TIERS, TREE_BOX, TREE_TILE, XMAS_GREEN, baublePoints, lightPoints } from './holiday-decor-data';
import { ensureHolidaySheets, setXmasSkin } from './sprites';
import { holidayOn, onHolidayChange } from '../ui/holiday';
import { bakeStatic } from './bake';

export function buildHolidayDecor(scene, world) {
  const reduceMo = () => typeof document !== 'undefined' && (document.documentElement.dataset.reduce === '1' || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches));
  const bx = TREE_TILE.x * T, by = TREE_TILE.y * T, base = by + TREE_BOX.h; // the tree's feet: things further south draw in front of it
  const layers = [];
  let built = false, lights = null, bulbs = [], lastPhase = -1;
  const rect = (g, x, y, w, h, c, a = 1) => { g.fillStyle(c, a); g.fillRect(bx + x, by + y, w, h); };

  function build() {
    built = true;
    const tree = scene.add.graphics().setDepth(base - 2);
    const gift = scene.add.graphics().setDepth(base + 3);
    lights = scene.add.graphics().setDepth(base - 1); layers.push(lights);
    // soft warm glow on the floor and the branches (the same glow texture the lamps use)
    if (scene.textures.exists('glow')) { const glow = scene.add.image(bx + 16, by + 28, 'glow').setTint(0xffd9a0).setAlpha(0.22).setScale(0.8).setBlendMode(1).setDepth(base - 3); layers.push(glow); }
    // floor shadow
    rect(tree, 2, 46, 28, 4, 0x0b1428, 0.35);
    // metal pole and brushed-metal pot (a real tree is a fire risk on Mars: this one is an artificial tree with an aluminium frame and LED lights)
    rect(tree, 15, 33, 3, 5, 0x8d99b3);
    rect(tree, 11, 38, 10, 6, 0x6f7f9e); rect(tree, 11, 38, 3, 6, 0xaebbd3); rect(tree, 18, 38, 3, 6, 0x4a5878); rect(tree, 9, 36, 14, 3, 0xc9d4e8); rect(tree, 9, 36, 14, 1, 0xffffff, 0.7);
    // three tiers of branches: light on the left, shadow on the right, a dark lip under each tier
    for (const t of TIERS) {
      for (let i = 0; i < t.rows; i++) {
        const half = t.half + i, y = t.top + i * 2;
        rect(tree, 16 - half, y, half * 2, 2, XMAS_GREEN.mid);
        rect(tree, 16 - half, y, Math.max(2, Math.round(half * 0.6)), 2, XMAS_GREEN.light);
        rect(tree, 16 + half - 3, y, 3, 2, XMAS_GREEN.dark);
      }
      const last = t.half + t.rows - 1;
      rect(tree, 16 - last, t.top + t.rows * 2, last * 2, 1, XMAS_GREEN.dark);
    }
    // gold star on top
    rect(tree, 15, 0, 2, 7, 0xffd84a); rect(tree, 12, 2, 8, 2, 0xffd84a); rect(tree, 14, 1, 4, 4, 0xfff0a0); rect(tree, 15, 2, 2, 2, 0xffffff);
    // baubles
    for (const [x, y, c] of baublePoints()) { rect(tree, x, y, 2, 2, c); rect(tree, x, y, 1, 1, 0xffffff, 0.75); }
    layers.push(bakeStatic(scene, tree)); // tree is finished (the bulbs are the separate live `lights` layer)
    // presents on the floor: coloured boxes with a ribbon cross and a bow
    for (const p of PRESENTS) {
      rect(gift, p.x, p.y, p.w, p.h, p.box); rect(gift, p.x, p.y, p.w, 2, 0xffffff, 0.28); rect(gift, p.x + p.w - 2, p.y, 2, p.h, 0x000000, 0.2); rect(gift, p.x, p.y + p.h - 1, p.w, 1, 0x000000, 0.25);
      const cx = p.x + Math.floor(p.w / 2) - 1;
      rect(gift, cx, p.y, 2, p.h, p.ribbon); rect(gift, p.x, p.y + Math.floor(p.h / 2) - 1, p.w, 2, p.ribbon);
      rect(gift, cx - 1, p.y - 2, 2, 2, p.ribbon); rect(gift, cx + 1, p.y - 2, 2, 2, p.ribbon); // bow
    }
    layers.push(bakeStatic(scene, gift));
    bulbs = lightPoints();
    lastPhase = -1;
  }

  // LED bulbs: every other bulb is bright, and they swap places slowly (a still frame with reduced motion)
  function drawLights(t) {
    const phase = reduceMo() ? 0 : Math.floor(t / 650) % 2;
    if (phase === lastPhase) return; lastPhase = phase;
    lights.clear();
    bulbs.forEach(([x, y], i) => {
      const on = (i + phase) % 2 === 0, c = LIGHT_COLORS[i % LIGHT_COLORS.length];
      if (on) { lights.fillStyle(c, 0.22); lights.fillRect(bx + x - 1, by + y - 1, 4, 4); }
      lights.fillStyle(c, on ? 1 : 0.4); lights.fillRect(bx + x, by + y, 2, 2);
      if (on) { lights.fillStyle(0xffffff, 0.8); lights.fillRect(bx + x, by + y, 1, 1); }
    });
  }

  // ----- the switch: decorations show/hide, and the player and crew change clothes (see skinKey() in sprites.ts) -----
  function apply() {
    const on = holidayOn();
    if (on) { if (!built) build(); ensureHolidaySheets(scene); }
    setXmasSkin(on);
    layers.forEach(l => l.setVisible(on));
    if (on) lastPhase = -1; else if (lights) lights.clear();
  }
  if (world.holidayDecorOff) world.holidayDecorOff(); // the world is built again for a fresh session: drop the old listener
  world.holidayDecorOff = onHolidayChange(apply);
  apply();
  world.dyn.push(t => { if (!holidayOn() || !built) return; drawLights(t); });
}
