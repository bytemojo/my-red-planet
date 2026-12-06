import { foodSolsText, rationSolsLeft } from '../core/meals';
import { RATION_SOLS_START } from '../core/constants';
import { ICON } from './icons';
import { sfx, settings } from './audio';
import { $, bindLearning, clamp, learnButton, levelClass } from './ui';
import { rates, solarEfficiency } from '../core/sim';
import { envForSol } from '../core/env';
import { STAGES, CROPS } from '../core/constants';
import type { GameState, TruckState } from '../core/types';
import { TRUCK, truckBarText } from '../core/truck';
import { objective, objectiveTasks } from '../core/episode';
import { tankLevel } from '../core/failure';
import { pumpUsable, waterMeLabel } from '../core/watering';
import { RESEARCH_ENERGY, getXp, nextRank, rankFor } from '../core/research';
import { xpProgress } from '../core/perks';
import { refreshEpHud, ringUpdate } from './episode';
import { objectivesView } from '../story/objectives';
import { ACTION_ENERGY, EP } from '../core/constants';
import { dishChoice, isDishBroken } from '../core/dish';
import { MACHINES } from '../core/gym';
import { RADAR_BOUNDS, type RadarPick } from '../core/radar';
import { MACHINE_NAMES, PROP_NAMES, brokenKitchenMachine, isBroken, readyBeds, type Hands } from '../core/inventory';

export const arrows = (r: number) => { const a = Math.abs(r); if (a < 0.05) return { t: '▬', c: 'flat' }; const n = a > 1.2 ? 3 : a > 0.5 ? 2 : 1; return { t: (r > 0 ? '▲' : '▼').repeat(n), c: r > 0 ? 'up' : 'down' }; };
const METERS = ['o2', 'food', 'water', 'power'] as const;
const NAMES: Record<string, string> = { o2: 'Air', food: 'Food', water: 'Water', power: 'Power' };

export function initHud() {
  document.querySelectorAll('[data-ic]').forEach(e => { (e as HTMLElement).innerHTML = ICON[(e as HTMLElement).dataset.ic!] ?? ''; });
  document.querySelectorAll('.meter').forEach(el => {
    const k = (el as HTMLElement).dataset.m!;
    el.innerHTML = `<div class="m-top"><span class="m-ico">${ICON[k]}</span><span class="m-val">0</span></div><div class="bar"><i></i></div><div class="m-rate"></div>`;
  });
}
export function updateRadar(x: number, y: number, pick: RadarPick | null) {
  const player = $('#radar-player');
  player.style.left = `${clamp((x - RADAR_BOUNDS.minX) / (RADAR_BOUNDS.maxX - RADAR_BOUNDS.minX), 0, 1) * 100}%`;
  player.style.top = `${clamp((y - RADAR_BOUNDS.minY) / (RADAR_BOUNDS.maxY - RADAR_BOUNDS.minY), 0, 1) * 100}%`;
  // Step 24g: one blinking dot on the NEXT nearest objective, plus an arrow at the radar edge when it is far away.
  const dot = $('#radar-target'), edge = $('#radar-edge');
  dot.classList.toggle('on', !!pick);
  edge.classList.toggle('on', !!pick?.far);
  if (!pick) return;
  dot.style.left = `${pick.fx * 100}%`; dot.style.top = `${pick.fy * 100}%`; dot.dataset.zone = pick.zone;
  edge.style.left = `${50 + Math.cos(pick.angle) * 41}%`; edge.style.top = `${50 + Math.sin(pick.angle) * 41}%`;
  edge.style.transform = `translate(-50%,-50%) rotate(${pick.angle}rad)`;
}
// The HUD refreshes 5 times a second, so every write below checks the DOM first and only touches it when the value changed.
const setText = (el: Element, t: string) => { if (el.textContent !== t) el.textContent = t; };
const setBar = (el: Element, v: number, cls: string) => {
  if (el.classList.contains('warn') !== (cls === 'warn') || el.classList.contains('crit') !== (cls === 'crit')) { el.classList.remove('warn', 'crit'); if (cls) el.classList.add(cls); }
  const fill = el.querySelector('.bar i') as HTMLElement, w = clamp(v, 0, 100) + '%'; if (fill.style.width !== w) fill.style.width = w;
};
export function fmtClock(h: number) { const hh = Math.floor(h) % 24, mm = Math.floor((h % 1) * 6) * 10, ap = hh >= 12 ? 'PM' : 'AM'; let d = hh % 12; if (d === 0) d = 12; return `${d}:${String(mm).padStart(2, '0')} ${ap}`; }

// The HUD refreshes 5 times a second. Only touch the DOM when the content changes, otherwise buttons inside
// (like the learn-more ⌕) are replaced between press and release and a player's click is lost.
const lastHtml: Record<string, string> = {};
function setHtml(sel: string, html: string): boolean { if (lastHtml[sel] === html) return false; lastHtml[sel] = html; $(sel).innerHTML = html; return true; }

// ---------- Step 12b: the objective drop-down shows exactly NOW, NEXT, STORM PLAN, BONUS STARS ----------
let lastEp: GameState | null = null;
const bonusExt = () => { try { return { wikiRead: sessionStorage.getItem('ep1_wiki_read') === '1', shared: sessionStorage.getItem('ep1_shared') === '1' }; } catch { return {}; } };
export function renderObjectives(s: GameState): void {
  lastEp = s;
  const v = objectivesView(s, bonusExt()), row = (done: boolean, label: string, star = false, opt = false) => `<div class="obj-task ${star ? 'obj-bonus' : ''} ${done ? 'done' : ''}"><span class="obj-check" aria-hidden="true">${star ? (done ? '★' : '☆') : done ? '✓' : '○'}</span><span>${label}${opt ? ' <small>(optional)</small>' : ''}</span></div>`;
  $('#chips').classList.add('task-list');
  setHtml('#chips', `<div class="obj-sec obj-now"><div class="obj-bonus-title">NOW</div><p>${v.now}</p></div>`
    + `<div class="obj-sec"><div class="obj-bonus-title">NEXT</div><p>${v.next ?? 'Nothing yet. Keep an eye on your meters.'}</p></div>`
    + `<div class="obj-sec"><div class="obj-bonus-title">STORM PLAN</div>${v.plan.map(p => row(p.done, p.label, false, !p.required)).join('')}</div>`
    + `<div class="obj-sec"><div class="obj-bonus-title">BONUS STARS</div>${v.stars.map(t => row(t.done, t.label, true)).join('')}</div>`);
  if (setHtml('#obj-hint', learnButton('donki_live'))) bindLearning($('#obj-hint'));
}
/** Re-draws the drop-down right away (journal note saved, wiki link opened) without waiting for the next refresh. */
export const refreshObjectives = () => { if (lastEp?.ep) renderObjectives(lastEp); };

// ---------- Step 12b: what pressing E does here: name, action, energy cost, why it matters ----------
export interface PromptInfo { name: string; action: string; energy: number | null; why: string }
const P = (name: string, action: string, energy: number | null, why = ''): PromptInfo => ({ name, action, energy, why });
/** Pure. Says only what pressing E really does now. Nothing here hints at the suit (owner rule 3). */
export function promptInfo(s: GameState, zone: string, held: Hands, label: string): PromptInfo {
  const E = ACTION_ENERGY;
  if (zone === 'farm') {
    if (held.item === 'seed_packet' && held.crop) return P('GROW BED', `Plant ${CROPS[held.crop].name}`, E.plant, 'Seeds only grow in an empty bed.');
    if (held.item === 'sprinkler') return P('GROW BED', 'Water the bed', E.water, 'Thirsty plants wilt.');
    if (!held.item && readyBeds(s).length) return P('GROW BED', 'Harvest the ripe crop', E.harvest, 'Ripe crops add to your food.');
    return P('GROW BEDS', 'Check the plants', null, 'See what is growing and what is thirsty.');
  }
  if (zone === 'glint') { const xp = getXp(s), n = nextRank(xp); return P('RESEARCH SPOT', 'Collect a sample', RESEARCH_ENERGY, `Earn XP. ${rankFor(xp).name}, ${xp} XP${n ? `, ${n.need} to ${n.rank.name}` : ''}. Sparkles again each Sol.`); }
  if (zone === 'truck') return s.flags.in_truck ? P('MARS TRUCK', 'Get out of the truck', null, 'Arrows or the joystick drive it. Parked, it recharges in the sun.') : P('MARS TRUCK', 'Climb in and drive', null, 'A full battery drives for 2 minutes.');
  if (zone === 'pod') return P('SLEEP POD', 'Sleep until morning', 0, s.hour < 22 ? 'Full energy. Crops grow overnight.' : 'Late night: less rest.');
  if (zone === 'lever' && s.ep?.phase === 'after') return s.ep.panelsStowed ? P('PANEL LEVER', 'Put the panels out', E.panels, 'Safe from the dust: power comes back.') : P('PANEL LEVER', 'Panels already out', null, 'Go outside and clean them.');
  if (zone === 'lever') return s.ep?.stormCall && s.ep.phase !== 'done' ? P('PANEL LEVER', s.ep.panelsStowed ? 'Put the panels back out' : 'Stow the panels', E.panels, s.ep.panelsStowed ? 'Stowed: safe, but no solar power.' : 'Out: some power, but dust can bury them.') : P('PANEL LEVER', 'Not needed yet', null, 'Used during the storm.');
  if (zone === 'pump' && s.ep && pumpUsable(s)) return P('WATER PUMP', 'Set pump mode', 0, s.wateringMode === 'automatic' ? 'AUTOMATIC. Plants drink by themselves but it uses a lot of power.' : 'MANUAL. Pump off. Water every bed morning and evening.');
  if (zone === 'pump') return P('WATER PUMP', s.ep?.wateringFixed ? 'Working' : 'Repair it', s.ep?.wateringFixed ? null : E.repair_watering, s.ep?.wateringFixed ? '' : held.item === 'spare_part' ? 'Fixing it takes the spare part you hold.' : 'BROKEN. Bring a spare part from storage.');
  if (zone === 'ice') return s.ep?.phase === 'ice' && !s.flags.ice_collected ? P('CANDIDATE ICE SHEET', s.outside ? 'Chip ice into the container' : 'It is outside the base', s.outside ? EP.ICE_ENERGY : null, 'Emergency water for the base.') : P('CANDIDATE ICE SHEET', s.flags.ice_collected ? 'Container is full' : 'Nothing to collect now', null, '');
  if (zone === 'intake' && s.ep?.phase === 'ice') return P('WATER MAKER INTAKE', held.item === 'ice_sample' ? 'Pour the ice in' : 'Needs a container of ice', null, 'The water maker is OFF.');
  if (zone === 'dish') { const fixed = !isDishBroken(s), mine = dishChoice(s) === 'dish'; return P('OUTDOOR DISH', fixed ? 'Working' : mine ? 'Repair it' : 'Damaged', fixed || !mine ? null : EP.DISH_REPAIR_ENERGY, fixed ? '' : !mine ? 'Only one fault can be fixed before the storm.' : held.item === 'spare_part' ? 'Fixing it takes the spare part you hold.' : 'BROKEN. Bring a spare part from storage.'); }
  if (zone.startsWith('rack_')) return P(label.toUpperCase(), held.item ? 'Put it back' : 'Take one', 0, 'You can carry one thing at a time.');
  if (zone.startsWith('bin_')) return P(label.toUpperCase(), held.item === 'harvest' ? 'Store the crop' : 'Open the bin', 0, 'See what is stored.');
  if (zone === 'bands' || zone === 'bike' || zone === 'rower') { const m = MACHINES[zone as 'bands' | 'bike' | 'rower']; return P(m.name.toUpperCase(), 'Work out', m.energy, 'Exercise keeps you healthy.'); }
  if ((zone === 'comms' || zone === 'kitchen') && held.item === 'spare_part') {
    const m = zone === 'comms' ? (isBroken(s, 'comms') ? 'comms' : null) : brokenKitchenMachine(s);
    if (m) return P(MACHINE_NAMES[m].toUpperCase(), 'Repair it', E.repair_machine, 'BROKEN. Fixing it takes the spare part you hold.');
  }
  switch (zone) {
    case 'kitchen': return P('KITCHEN', 'Cook a tray', E.cook_serve, 'Five portions feed the crew and you.');
    case 'hatch': return P('MEAL HATCH', held.item === 'tray' ? 'Hand the tray through' : 'Meal hatch', 0, 'The crew inside is waiting for food.');
    case 'ls': return P('LIFE SUPPORT', 'Check air and water', E.check, 'Air and water keep everyone alive.');
    case 'comms': return P('COMMS', 'Check the link', E.check, 'Your link to Earth.');
    case 'control': return P('CONTROL MODULE', 'Open it', 0, 'Rest here to end the Sol.');
    case 'sick': return P('INTERCOM', 'Talk to the crew', E.talk, 'A chat cheers people up.');
    case 'suit': return P('SUIT RACK', 'Use the rack', E.suit);
    case 'solar': return P('SOLAR PANELS', 'Check the panels', E.check, 'Dust cuts the power.');
    case 'lab': return P('SCIENCE LAB', 'Use the lab', null, '');
    case 'bath': return P('BATHROOM', 'Use it', null, '');
    default: return P(label.toUpperCase(), 'Use', null, '');
  }
}
export const promptHtml = (p: PromptInfo) => `<kbd>E</kbd><span class="act-body"><b>${p.name}</b><span class="act-line">${p.action}${p.energy ? ` · Energy ${p.energy}` : p.energy === 0 ? ' · Free' : ''}</span>${p.why ? `<small>${p.why}</small>` : ''}</span>`;

export function refreshHud(s: GameState) {
  const r = rates(s), env = envForSol(s.sol);
  const rate: Record<string, number> = { o2: r.o2, food: r.food, water: r.water, power: r.power };
  let alert = false;
  for (const k of METERS) {
    const el = document.querySelector(`.meter[data-m="${k}"]`)!, v = s.res[k], cls = levelClass(v);
    if (cls === 'crit') alert = true;
    setBar(el, v, cls); setText(el.querySelector('.m-val')!, String(Math.round(v)));
    const a = arrows(rate[k]); const re = el.querySelector('.m-rate') as HTMLElement, rc = 'm-rate ' + a.c; setText(re, a.t); if (re.className !== rc) re.className = rc;
  }
  { const fs = document.getElementById('food-sols-t'), fb = document.querySelector('#food-sols .bar i') as HTMLElement | null; // Step 24l: Sols of food left, never portions
    if (fs) { const t = foodSolsText(s); if (fs.textContent !== t) fs.textContent = t; if (fb) { const fw = clamp(rationSolsLeft(s) / RATION_SOLS_START * 100, 0, 100) + '%'; if (fb.style.width !== fw) fb.style.width = fw; } } }
  $('#hud-toggle').classList.toggle('alert', alert);
  setText($('#clock'), fmtClock(s.hour)); setText($('#sol'), String(s.sol));
  $('#outside').hidden = !s.outside;
  const wm = waterMeLabel(s), wmEl = document.getElementById('water-me'); // Step 15b: manual mode only
  if (wmEl) { wmEl.hidden = !wm; if (wm) setText($('#water-me-text'), `WATER ME · ${wm}`); }
  // Step 8d: the oxygen tank meter shows while the suit is worn and the player is outside, and again inside while it refills.
  const worn = s.ep ? s.suitOn : true, tankShown = worn && (s.outside || s.suit < 99.5), tank = $(s.ep ? '#epm-tank' : '#suit-m');
  $('#tank-wrap').hidden = !tankShown || !!s.ep; $('#epm-tank').hidden = !tankShown || !s.ep;
  if (tankShown) { setBar(tank, s.suit, ''); const sv = String(Math.round(s.suit)); if (tank.getAttribute('aria-valuenow') !== sv) tank.setAttribute('aria-valuenow', sv);
    const lv = 'tank-' + tankLevel(s.suit), refill = !s.outside;
    if (!tank.classList.contains(lv) || tank.classList.contains('refilling') !== refill || ['tank-ok', 'tank-mid', 'tank-low'].some(c => c !== lv && tank.classList.contains(c))) { tank.classList.remove('tank-ok', 'tank-mid', 'tank-low', 'refilling'); tank.classList.add(lv); if (refill) tank.classList.add('refilling'); }
    setText($('#suit-v'), sv); }
  if (s.outside) { setBar($('#rad-m'), s.rad, levelClass(s.rad)); setText($('#rad-v'), String(Math.round(s.rad))); }
  setBar($('#en-m'), s.energy, levelClass(s.energy)); setText($('#en-v'), String(Math.round(s.energy)));

  refreshEpHud(s); ringUpdate(s); refreshXpChip(s);
  if (s.ep) { // Episode 1: the objective comes from the episode rules
    const o = objective(s);
    setText($('.obj-title'), o.title); setText($('#obj-count'), `Sol ${s.sol}`);
    renderObjectives(s);
    return;
  }
  // objective = current stage. Chips = quick status of the four systems.
  const st = STAGES[s.stage - 1];
  setText($('.obj-title'), s.campaignComplete ? 'Sandbox: build your colony' : st.title);
  setText($('#obj-count'), s.campaignComplete ? '★' : `${s.stage}/${STAGES.length}`);
  const planted = s.plots.filter(p => p.crop).length, ready = s.plots.filter(p => p.crop && p.growth >= CROPS[p.crop].sols).length;
  const chips: [string, string, boolean][] = [['farm', 'Farm', planted > 0 && ready === 0], ['ls', 'Air & Water', r.o2 >= -0.05 && r.water >= -0.5], ['dish', 'Comms', s.solsSinceShipment >= 0], ['panel', 'Solar', solarEfficiency(s, env) > 0.4]];
  $('#chips').classList.remove('task-list');
  setHtml('#chips', chips.map(([ic, n, ok]) => `<span class="sys ${ok ? 'ok' : ''}"><i></i>${ICON[ic]}${n}</span>`).join(''));
  if (setHtml('#obj-hint', `${ICON.bulb}<span>${s.campaignComplete ? 'Keep every system healthy. Nothing is ever free.' : st.objective}</span>${learnButton(st.learnId)}`)) bindLearning($('#obj-hint'));
}

let xpBlocked = false;
let xpIntroActive = false, xpIntroTimer = 0, xpFadeTimer = 0, xpFillFrame = 0, xpRankTransitionTimer = 0, latestXpPct = 0;
let displayedXpRank = '';
let latestXpProgress: ReturnType<typeof xpProgress> | null = null;
let xpRewardActive = false, xpRewardTimer = 0, xpRewardRemoveTimer = 0, xpRewardGeneration = 0;
let xpRewardAnimation: Animation | null = null;
export function hideXpIntro(): void {
  window.clearTimeout(xpIntroTimer); window.clearTimeout(xpFadeTimer); window.clearTimeout(xpRankTransitionTimer);
  window.clearTimeout(xpRewardTimer); window.clearTimeout(xpRewardRemoveTimer); xpRewardGeneration++;
  xpRewardAnimation?.cancel(); xpRewardAnimation = null; xpRewardActive = false;
  document.getElementById('xp-reward-float')?.remove();
  if (xpFillFrame) cancelAnimationFrame(xpFillFrame);
  xpIntroActive = false; xpBlocked = false; xpFillFrame = 0; xpRankTransitionTimer = 0; displayedXpRank = ''; latestXpProgress = null;
  const chip = document.getElementById('xp-chip');
  if (!chip) return;
  chip.hidden = true; chip.classList.remove('xp-fading', 'xp-blocked', 'xp-reward-active'); chip.setAttribute('aria-hidden', 'true');
  chip.querySelector('.xp-name-wrap')?.classList.remove('xp-rank-reset');
}
export function showXpIntro(): void {
  const chip = document.getElementById('xp-chip'); if (!chip) return;
  hideXpIntro();
  xpIntroActive = true; chip.hidden = false; chip.classList.remove('xp-fading');
  chip.setAttribute('aria-hidden', 'false');
  const goldName = document.getElementById('xp-name-gold');
  if (goldName) {
    goldName.style.setProperty('--xp-fill', '0%');
    xpFillFrame = requestAnimationFrame(() => {
      xpFillFrame = 0;
      if (xpIntroActive) goldName.style.setProperty('--xp-fill', `${latestXpPct}%`);
    });
  }
  xpIntroTimer = window.setTimeout(() => chip.classList.add('xp-fading'), 10_000);
  xpFadeTimer = window.setTimeout(hideXpIntro, 11_800);
}
/** Briefly celebrates a sample pickup, then flies its XP into the visible rank counter. */
export function showXpReward(s: GameState, amount: number): void {
  const chip = document.getElementById('xp-chip'), rewardXp = Math.max(0, Math.floor(amount));
  if (!chip || rewardXp <= 0) return;
  window.clearTimeout(xpIntroTimer); window.clearTimeout(xpFadeTimer); window.clearTimeout(xpRankTransitionTimer);
  window.clearTimeout(xpRewardTimer); window.clearTimeout(xpRewardRemoveTimer);
  xpRewardAnimation?.cancel(); xpRewardAnimation = null;
  document.getElementById('xp-reward-float')?.remove();
  const generation = ++xpRewardGeneration;
  xpRewardActive = true; xpIntroActive = true; xpBlocked = false;
  chip.hidden = false; chip.classList.remove('xp-fading', 'xp-blocked'); chip.classList.add('xp-reward-active');
  chip.setAttribute('aria-hidden', 'false');
  renderXpProgress(chip, xpProgress(Math.max(0, getXp(s) - rewardXp)));

  const popup = document.createElement('div');
  popup.id = 'xp-reward-float'; popup.className = 'xp-reward-float'; popup.setAttribute('role', 'status'); popup.setAttribute('aria-live', 'polite');
  const kicker = document.createElement('span'); kicker.className = 'xp-reward-kicker'; kicker.textContent = 'SAMPLE COLLECTED';
  const value = document.createElement('strong'); value.className = 'xp-reward-amount'; value.textContent = `+${rewardXp} XP`;
  popup.append(kicker, value); document.body.appendChild(popup); sfx.pickup();
  const start = popup.getBoundingClientRect(), end = chip.getBoundingClientRect();
  const fromX = start.left + start.width / 2, fromY = start.top + start.height / 2;
  const toX = end.left + end.width / 2, toY = end.top + end.height / 2;
  const reduced = settings.reduce || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const removePopup = () => { if (generation !== xpRewardGeneration) return; popup.remove(); xpRewardAnimation = null; };
  if (typeof popup.animate === 'function') {
    const frames: Keyframe[] = reduced
      ? [{ opacity: 1, transform: 'translate(-50%,-50%) scale(1)' }, { opacity: 0, transform: 'translate(-50%,-50%) scale(.88)' }]
      : [{ left: `${fromX}px`, top: `${fromY}px`, opacity: 1, transform: 'translate(-50%,-50%) scale(1)' }, { left: `${toX}px`, top: `${toY}px`, opacity: .12, transform: 'translate(-50%,-50%) scale(.16)' }];
    xpRewardAnimation = popup.animate(frames, { duration: reduced ? 650 : 900, delay: reduced ? 0 : 520, easing: reduced ? 'ease-out' : 'cubic-bezier(.62,0,.88,.32)', fill: 'forwards' });
    xpRewardAnimation.onfinish = removePopup;
    xpRewardRemoveTimer = window.setTimeout(removePopup, reduced ? 700 : 1_500);
  } else xpRewardRemoveTimer = window.setTimeout(removePopup, reduced ? 700 : 1_500);
  xpRewardTimer = window.setTimeout(() => {
    if (generation !== xpRewardGeneration) return;
    xpRewardActive = false; chip.classList.remove('xp-reward-active'); chip.classList.add('xp-fading'); chip.setAttribute('aria-hidden', 'true');
    xpFadeTimer = window.setTimeout(() => {
      if (generation !== xpRewardGeneration || xpRewardActive) return;
      xpIntroActive = false; chip.hidden = true; chip.classList.remove('xp-fading', 'xp-blocked');
    }, 750);
  }, 2_900);
}
export const setXpBlocked = (blocked: boolean) => {
  xpBlocked = blocked && !xpRewardActive;
  const chip = document.getElementById('xp-chip');
  if (chip) {
    chip.classList.toggle('xp-blocked', xpBlocked);
    chip.setAttribute('aria-hidden', String(!xpIntroActive || xpBlocked));
  }
};
function renderXpProgress(chip: HTMLElement, progress: ReturnType<typeof xpProgress>, updateFill = true) {
  const name = $('#xp-name', chip), goldName = $('#xp-name-gold', chip), rankName = progress.rankName.replace('Space ', '').toUpperCase();
  setText(name, rankName); setText(goldName, rankName);
  displayedXpRank = rankName; latestXpPct = progress.pct; latestXpProgress = progress;
  if (updateFill && !xpFillFrame) goldName.style.setProperty('--xp-fill', `${progress.pct}%`);
  setText($('#xp-num'), progress.max ? `${progress.xp} XP · MAX` : `${progress.into} / ${progress.span} XP`);
  chip.setAttribute('aria-label', progress.label); chip.title = progress.label;
}
function refreshXpChip(s: GameState) {
  const chip = document.getElementById('xp-chip'); if (!chip) return;
  chip.hidden = !xpIntroActive;
  const progress = xpProgress(getXp(s));
  const rankName = progress.rankName.replace('Space ', '').toUpperCase();
  if (xpIntroActive && displayedXpRank && displayedXpRank !== rankName) {
    latestXpProgress = progress; latestXpPct = progress.pct;
    if (!xpRankTransitionTimer) {
      $('#xp-name-gold', chip).style.setProperty('--xp-fill', '100%');
      xpRankTransitionTimer = window.setTimeout(() => {
        xpRankTransitionTimer = 0;
        if (!xpIntroActive || !latestXpProgress) return;
        const nameWrap = $('.xp-name-wrap', chip), goldName = $('#xp-name-gold', chip);
        nameWrap.classList.add('xp-rank-reset');
        renderXpProgress(chip, latestXpProgress, false);
        goldName.style.setProperty('--xp-fill', '0%');
        requestAnimationFrame(() => {
          nameWrap.classList.remove('xp-rank-reset');
          requestAnimationFrame(() => { if (xpIntroActive) goldName.style.setProperty('--xp-fill', `${latestXpPct}%`); });
        });
      }, 1300);
    }
    return;
  }
  renderXpProgress(chip, progress);
  chip.classList.toggle('xp-blocked', xpBlocked);
  chip.setAttribute('aria-hidden', String(!xpIntroActive || xpBlocked));
}

/** Step 28h: the truck energy bar, shown only while the explorer sits in the cab. Cheap to call every frame. */
let lastTruckBar = '';
export function refreshTruckBar(show: boolean, t?: TruckState) {
  const box = document.getElementById('truck-bar'); if (!box) return;
  const txt = show && t ? truckBarText(t) : '', key = show ? txt + '|' + Math.round(t?.energy ?? 0) : 'off'; if (key === lastTruckBar) return; lastTruckBar = key;
  box.hidden = !show; if (!show || !t) return;
  const tt = document.getElementById('truck-bar-t'), bar = box.querySelector('.bar i') as HTMLElement | null;
  if (tt) tt.textContent = txt; if (bar) { bar.style.width = Math.max(0, Math.min(100, t.energy / TRUCK.MAX * 100)) + '%'; }
  box.classList.toggle('low', t.energy < 20);
}
