import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true });
const page = await context.newPage();
await page.goto(process.env.URL || 'http://127.0.0.1:5179/?holiday');
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.click('[data-act="play"]');
await page.click('#cf-yes').catch(() => {});
if (await page.$('#cr-in')) {
  await page.fill('#cr-in', 'Ada');
  await page.click('[data-style="long"]');
  await page.click('#cr-go');
}
await page.waitForTimeout(1500);
await page.click('#op-skip').catch(() => {});
await page.waitForTimeout(2500);
const result = await page.evaluate(() => {
  const scene = window.__game?.scene?.getScene('World');
  return {
    coarse: matchMedia('(pointer: coarse)').matches,
    zoom: scene?.cameras?.main?.zoom ?? null,
    width: document.documentElement.clientWidth,
    height: document.documentElement.clientHeight,
  };
});
await page.screenshot({ path: 'docs/playtest/tablet-game.png' });
console.log(JSON.stringify(result));
await browser.close();

if (!result.coarse || result.zoom !== 0.75) process.exit(1);
