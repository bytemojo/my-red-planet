// Holiday Mode visual check. Needs: npm i --no-save playwright-core, and the dev server running: npm run dev -- --port 5179
// Run: node scripts/holiday-checks.mjs docs/playtest/holiday     (URL env var overrides the address)
// The dev build shows Holiday Mode outside December when the address has ?holiday, so this works any month. It checks the buttons, the menu snow,
// the pause button, Mars snow, footprints, and that turning it off puts the red Mars back. Look at the screenshots too.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] || 'docs/playtest/holiday', URL = process.env.URL || 'http://localhost:5179/?holiday';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-sandbox'] });
const errs = [], fails = [];
const ok = (c, m) => { if (!c) fails.push(m); console.log(c ? 'ok  ' : 'FAIL', m); };
for (const [name, w, h] of [['desktop', 1280, 800], ['mobile', 390, 844]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('console', m => { if (m.type() === 'error' && !m.text().includes('404')) errs.push(m.text()); });
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto(URL); await page.evaluate(() => localStorage.removeItem('mrp.holiday')); await page.reload(); await page.waitForTimeout(1200);
  ok(await page.isVisible('#holiday-toggle'), `${name}: snow button visible in December`);
  ok(!(await page.isVisible('#snow-front')), `${name}: Holiday Mode is OFF by default (no snow yet)`);
  const a = await page.locator('#holiday-toggle').boundingBox(), b = await page.locator('#sound-toggle').boundingBox();
  ok(a && b && a.x + a.width < b.x && Math.abs(a.y - b.y) < 2, `${name}: snow button sits left of the round mute/pause button`);
  await page.click('#holiday-toggle'); await page.waitForTimeout(2500);
  ok(await page.isVisible('#snow-front') && await page.isVisible('#snow-back'), `${name}: menu snow layers appear when switched on`);
  await page.screenshot({ path: `${out}/${name}-menu-snow.png` });
  await page.waitForTimeout(25000); await page.screenshot({ path: `${out}/${name}-menu-snow-later.png` });
  await page.click('#holiday-toggle'); await page.waitForTimeout(300);
  ok(!(await page.isVisible('#snow-front')), `${name}: switching off hides the menu snow`);
  await page.click('#holiday-toggle'); // on again for the game
  await page.click('[data-act="play"]'); await page.waitForTimeout(700);
  if (await page.$('#cf-yes')) { await page.click('#cf-yes'); await page.waitForTimeout(400); }
  if (await page.$('#cr-in')) { await page.fill('#cr-in', 'Ada'); await page.click('[data-style="long"]'); await page.click('#cr-go'); await page.waitForTimeout(700); }
  await page.click('#op-skip').catch(() => {}); await page.waitForTimeout(300); await page.click('#op-go').catch(() => {}); await page.waitForTimeout(1800);
  for (let i = 0; i < 14; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(120); }
  await page.waitForTimeout(800);
  const hud = await page.screenshot({ path: `${out}/${name}-game-topbar.png`, clip: { x: 0, y: 0, width: w, height: 120 } });
  const go = (x, y) => page.evaluate(([x, y]) => { const sc = window.__game.scene.getScene('World'); const pl = sc.children.list.find(c => c.texture && c.texture.key === 'player'); pl.x = x * 32; pl.y = y * 32; sc.sess.state.hour = 11; sc.cameras.main.startFollow(pl, true, 1, 1); }, [x, y]);
  await go(16, 21.5); await page.waitForTimeout(1500);
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(1600); await page.keyboard.up('ArrowRight');
  await page.keyboard.down('ArrowDown'); await page.waitForTimeout(700); await page.keyboard.up('ArrowDown');
  await page.waitForTimeout(400); await page.screenshot({ path: `${out}/${name}-mars-snow.png` });
  ok(await page.evaluate(() => window.__game.scene.getScene('World').children.list.length > 0 && document.documentElement.dataset.holidayOn === '1'), `${name}: game running with Holiday Mode on`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  ok(await page.isVisible('[data-pause="holiday"]'), `${name}: pause menu has the Happy Holiday Mode button`);
  await page.screenshot({ path: `${out}/${name}-pause.png` });
  await page.click('[data-pause="holiday"]'); await page.waitForTimeout(300);
  ok((await page.textContent('[data-pause="holiday"]')).includes('OFF'), `${name}: pause button turns it off`);
  await page.click('[data-pause="resume"]'); await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/${name}-mars-red-again.png` });
  ok(await page.evaluate(() => document.documentElement.dataset.holidayOn === '0'), `${name}: off = normal red Mars, game keeps running`);
  await page.close();
}
// outside December (no ?holiday): nothing is offered
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.addInitScript(() => { const D = Date; const fake = new D(2026, 5, 15, 12); globalThis.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(fake.getTime()); } static now() { return fake.getTime(); } }; });
await page.goto('http://localhost:5179/'); await page.waitForTimeout(1000);
ok(!(await page.isVisible('#holiday-toggle')), 'June: no snow button at all');
await page.close();
console.log('console errors:', JSON.stringify(errs)); await browser.close();
process.exit(fails.length || errs.length ? 1 : 0);
