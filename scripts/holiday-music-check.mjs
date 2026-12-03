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
const gameIndoor = await tracks();
check(gameIndoor.find(t => t.file === 'indoor-lofi-jpop.mp3')?.paused === false, 'indoor gameplay track resumes when Holiday Mode is off indoors', gameIndoor);
check(gameIndoor.find(t => t.file === 'outdoor-scifi-mystery.mp3')?.paused, 'outdoor track stays paused indoors', gameIndoor);
await page.evaluate(() => {
  const scene = window.__game.scene.getScene('World');
  const player = scene.children.list.find(child => child.texture && child.texture.key === 'player');
  player.x = 16 * 32;
  player.y = 21.5 * 32;
});
await page.waitForTimeout(1200);
const gameOutdoor = await tracks();
check(gameOutdoor.find(t => t.file === 'outdoor-scifi-mystery.mp3')?.paused === false, 'outdoor gameplay track plays outside', gameOutdoor);
check(gameOutdoor.find(t => t.file === 'indoor-lofi-jpop.mp3')?.paused, 'indoor track pauses outside', gameOutdoor);
check(gameOutdoor.find(t => t.file === 'holiday-lofi-pop.mp3')?.paused, 'Holiday track stays paused when Holiday Mode is off', gameOutdoor);
await browser.close();
