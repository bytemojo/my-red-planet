import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.addInitScript(() => {
  const NativeAudio = window.Audio;
  window.__musicTracks = [];
  window.Audio = function (src) {
    const audio = new NativeAudio(src);
    window.__musicTracks.push(audio);
    return audio;
  };
});
await page.goto(process.env.URL || 'http://127.0.0.1:5183/?holiday');
await page.evaluate(() => { localStorage.removeItem('mrp.holiday'); localStorage.setItem('mrp.settings', JSON.stringify({ sound: true })); });
await page.reload();
await page.waitForTimeout(1000);

const tracks = () => page.evaluate(() => window.__musicTracks.map(a => ({
  file: new URL(a.src).pathname.split('/').pop(),
  paused: a.paused,
})));
const check = (condition, label, state) => {
  console.log(`${condition ? 'ok' : 'FAIL'} ${label}`, JSON.stringify(state));
  if (!condition) process.exitCode = 1;
};
const checkMenuState = async () => {
  const state = await tracks();
  check(state.find(t => t.file === 'holiday-lofi-pop.mp3')?.paused === false, 'December menu Holiday track playing', state);
  check(state.find(t => t.file === 'indoor-lofi-jpop.mp3')?.paused, 'normal menu track paused in December', state);
  check(state.find(t => t.file === 'outdoor-scifi-mystery.mp3')?.paused, 'outdoor track paused in menu', state);
};
await checkMenuState();
await page.click('#holiday-toggle');
await page.waitForTimeout(400);
await checkMenuState();

await page.click('[data-act="play"]');
await page.click('#cf-yes').catch(() => {});
if (await page.$('#cr-in')) {
  await page.fill('#cr-in', 'Ada');
  await page.click('[data-style="long"]');
  await page.click('#cr-go');
}
await page.waitForTimeout(1200);
await page.click('#op-skip').catch(() => {});
await page.click('#op-go').catch(() => {});
await page.waitForTimeout(2500);
const gameHoliday = await tracks();
check(gameHoliday.find(t => t.file === 'holiday-lofi-pop.mp3')?.paused === false, 'Holiday gameplay track playing', gameHoliday);
await page.click('#holiday-toggle');
await page.waitForTimeout(400);
const gameNormal = await tracks();
check(gameNormal.every(t => t.paused), 'gameplay tracks paused when Holiday Mode is off', gameNormal);
await browser.close();
