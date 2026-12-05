import { ACTION_ENERGY, BUILDINGS, CAVE_MAX, CROPS, DAY_END, DAY_START, EP, FARM, K, LS, SELF_SUFFICIENT_GOAL, STAGES, ActionName } from './constants';
import { forecastLabel } from './env';
import { MACHINES, workout, type Machine } from './gym';
import { dishChoice, dishProblem } from './dish';
import { ALERT_LABEL, SYSTEM_NAME, onFaultRepaired, afterStormAction, deployAfterStorm, deliverIce, alertFor, checkSystem, envFor, episodeMorning, episodeNight, episodeTick, lockedIn, maybeFinish, newEpisodeState, togglePanels } from './episode';
import { clamp, caveTotal, flagNum, hasBuilding, addLog } from './util';
import { poll, rollEvent } from './director';
import { hungryRefusal, talkLine } from '../story/crew';
import { aokiTalk } from '../story/aoki';
import { davidTalk } from '../story/david';
import { fixRover, roverProblem, roverRepairCost, stormOver } from './roverfix';
import { unlockDiscovery } from '../story/discoveries';
import { CAVERN_NEEDED, CREW_LIFE } from './constants';
import { cookServe, serveTray } from './meals';
import { ICE_COLLECTED, iceProblem, pourProblem, waterMakerOff } from './icerun';
import { alreadyWatered, clearWatered, markWatered, pumpRunning, wateringLoad, wateringModeProblem } from './watering';
import { MACHINE_NAMES, NEED_PART_MSG, NO_PARTS_MSG, fixMachine, isBroken, isMachineId, stockOf } from './inventory';
import { newQuizState } from './quiz';
import { newTruckState } from './truck';
import { CREW_IDS, crewNeedsCare, crewOvernight, crewTalked, crewTick, isHungry, newCrewState, serveMeal } from './crewlife';
import type { CropId, CrewId, DailyReport, Env, GameState, Plot, ResKey, SystemId, WateringMode } from './types';

export const SAVE_VERSION = 8; // bump when GameState changes shape; migrate in session.ts

// NOTE: functions here MUTATE the GameState you pass in. State is plain JSON; clone with JSON.parse(JSON.stringify()).
export interface NewGameOpts { mode?: 'campaign' | 'storm'; sun?: import('./types').EpisodeState['sun']; quick?: boolean }
export function newGame(seed = 1, opts: NewGameOpts = {}): GameState {
  const plots: Plot[] = ['p0', 'p1', 'p2', 'p3'].map(id => ({ id, crop: null, growth: 0, watered: false }));
  const crew = { reyes: newCrewState(), aiko: newCrewState(), david: newCrewState(), sofia: newCrewState() };
  const s: GameState = {
    version: SAVE_VERSION, seed, sol: 1, hour: DAY_START, energy: 100,
    res: { o2: 78, food: 72, water: 66, power: 80 }, suit: 100, rad: 100, outside: false,
    farm: 'dim', ls: 'bal', panelDust: 0.1, plots, buildings: [], stage: 1, crew, crewChats: {}, wateringMode: 'manual', recentMeals: [], flags: {},
    seenBeats: [], discovered: [], pending: null, lastEventSol: 0,
    cave: { explore: 0, excavate: 0, pressurize: 0, shield: 0 },
    solsSinceShipment: 0, bestSelfSufficient: 0, shipmentArrivesSol: 0, campaignComplete: false,
    decisions: [], journal: [], history: [], log: [], lastReport: null, failed: null,
    ep: null, suitOn: false, health: 100, quiz: newQuizState(), truck: newTruckState(),
  };
  if (opts.mode === 'storm') startEpisode(s, opts);
  poll(s);
  return s;
}

// Episode 1 "The Storm": base at 50% power, dusty panels, seedlings already in the beds, crew in quarantine.
function startEpisode(s: GameState, opts: NewGameOpts): void {
  s.ep = newEpisodeState(opts.sun, !!opts.quick);
  s.hour = opts.quick ? EP.STORM_CALL_HOUR - 0.4 : EP.START_HOUR;
  s.res = { o2: 80, food: 60, water: 70, power: 50 };
  s.panelDust = 0.6; s.farm = 'dim'; s.ls = 'bal';
  const seed: [CropId, number][] = [['lettuce', 1], ['potato', 1.5], ['bean', 1], ['lettuce', 0.5]];
  s.plots.forEach((p, i) => { p.crop = seed[i][0]; p.growth = seed[i][1]; p.health = 80; p.watered = !!opts.quick; });
  s.seenBeats = ['intro', 'aiko_seeds', 'david_panels', 'earth_call'];
  for (const c of Object.values(s.crew)) c.hunger = opts.quick ? 10 : 30;
  if (opts.quick) s.seenBeats.push('ep_call');
}

// ---------- power and rates ----------
export function solarEfficiency(s: GameState, env: Env): number {
  const base = K.SOLAR_BASE_EFF + (hasBuilding(s, 'solar_2') ? 0.15 : 0);
  return base * (1 - 0.45 * s.panelDust) * (1 - 0.5 * env.dust) * (s.ep ? 1 - s.ep.panelDamage : 1);
}
export function solarGen(s: GameState, env: Env, hour = s.hour): number {
  const sun = hour >= 6 && hour <= 18 ? Math.sin((Math.PI * (hour - 6)) / 12) : 0;
  if (s.ep?.panelsStowed) return 0;
  return K.SOLAR_PEAK * solarEfficiency(s, env) * sun;
}
export interface Rates { gen: number; load: number; on: boolean; power: number; o2: number; water: number; food: number }
export function rates(s: GameState, env: Env = envFor(s)): Rates {
  const f = FARM[s.farm], l = LS[s.ls];
  const gen = solarGen(s, env);
  const load = K.BASE_POWER + f.power + K.LS_POWER + K.COMMS_POWER + (s.flags.tmp_heating ? 0.8 : 0) + wateringLoad(s);
  const on = s.res.power > 0.01 || gen >= load;
  const waterUse = K.WATER_USE * (hasBuilding(s, 'recycler') ? 0.7 : 1);
  return {
    gen, load, on, power: (gen - load) * (s.ep ? EP.POWER_SCALE : 1),
    o2: -K.O2_USE + (on ? K.OXMAX * l.ox : 0),
    water: -waterUse + (on ? -f.water + (waterMakerOff(s) ? 0 : K.WMAX * (1 - l.ox)) : 0), // Step 21a: no production while the water maker is off
    food: -K.FOOD_USE,
  };
}

export interface AdvanceResult { dayOver: boolean; blackout: boolean }
// Move the clock forward. Call from the game loop with small dt (hours).
export function advance(s: GameState, dtHours: number): AdvanceResult {
  const out: AdvanceResult = { dayOver: false, blackout: false };
  let left = dtHours;
  while (left > 1e-6 && !out.dayOver) {
    const step = Math.min(0.25, left);
    left -= step;
    const env = envFor(s);
    const r = rates(s, env);
    (['o2', 'water', 'food'] as ResKey[]).forEach(k => { s.res[k] = clamp(s.res[k] + r[k] * step, 0, 100); });
    s.res.power = clamp(s.res.power + r.power * step, 0, 100);
    if (s.outside) {
      if (s.suitOn || !s.ep) s.suit = clamp(s.suit - K.SUIT_USE * step, 0, 100); // Episode 1: the tank only drains while the suit is worn (without it, health drains instead, Step 8c)
      const mult = env.flare && !s.flags.tmp_delay_outdoor ? env.flare.mult : 1;
      const shield = hasBuilding(s, 'shelter') ? 0.5 : 1;
      s.rad = clamp(s.rad - K.RAD_USE * mult * shield * step, 0, 100);
      if (s.suit <= 0) { if (s.ep) s.flags.tmp_passout = 'air'; else { blackout(s); out.blackout = true; } }
    } else {
      s.suit = clamp(s.suit + K.SUIT_REFILL * step, 0, 100);
    }
    crewTick(s, step);
    episodeTick(s, step);
    s.hour += step;
    if (!s.failed && !s.flags.tmp_failed_snooze) for (const k of ['o2', 'water', 'food'] as ResKey[]) if (s.res[k] <= 0) { s.failed = k; break; }
    if (s.hour >= DAY_END) { s.hour = DAY_END; out.dayOver = true; }
  }
  return out;
}

// Suit blackout consequence: you are towed in, lose energy, power and time.
function blackout(s: GameState): void {
  s.suit = 40; s.outside = false; s.energy = Math.max(0, s.energy - 30);
  s.res.power = clamp(s.res.power - 8, 0, 100);
  s.hour = Math.min(DAY_END - 0.5, s.hour + 3);
  s.flags.blackouts = flagNum(s, 'blackouts') + 1;
  addLog(s, 'SUIT', 'Suit air ran out! You were towed back inside and lost time and energy.');
}

// Emergency fallback when something hits zero: Earth sends supplies, but self-sufficiency resets.
export function emergencyShipment(s: GameState): void {
  for (const k of ['o2', 'water', 'food', 'power'] as ResKey[]) s.res[k] = clamp(s.res[k] + 35, 0, 100);
  s.failed = null; s.solsSinceShipment = 0;
  s.flags.shipments = flagNum(s, 'shipments') + 1;
  addLog(s, 'EARTH', 'Emergency supplies arrived. Your self-sufficiency streak starts over.');
}

// ---------- progression ----------
const stageDone: Record<number, (s: GameState) => boolean> = {
  1: s => !!s.flags.first_harvest,
  2: s => hasBuilding(s, 'greenhouse_2'),
  3: s => hasBuilding(s, 'solar_2') && hasBuilding(s, 'recycler'),
  4: s => flagNum(s, 'trips') >= 2,
  5: s => caveTotal(s) >= CAVERN_NEEDED && s.cave.explore > 0 && s.cave.excavate > 0 && s.cave.pressurize > 0 && s.cave.shield > 0,
  6: s => s.solsSinceShipment >= SELF_SUFFICIENT_GOAL,
};
export function checkProgress(s: GameState): void {
  if (s.ep) { maybeFinish(s); poll(s); return; } // Episode 1 has its own objectives (core/episode.ts)
  s.bestSelfSufficient = Math.max(s.bestSelfSufficient, s.solsSinceShipment);
  while (!s.campaignComplete && stageDone[s.stage]?.(s)) {
    const finished = STAGES[s.stage - 1];
    s.journal.push({ id: `mission:${finished.id}`, sol: s.sol, title: `${finished.title} complete`, happened: `You completed this mission: ${finished.objective}`, decision: 'You kept the colony moving forward.', why: 'Each mission builds a skill needed for a sustainable colony.', science: 'Open the magnifying glass only if you want to learn more.', learnId: finished.learnId, realData: false, kind: 'mission' });
    if (s.stage === 6) { s.campaignComplete = true; addLog(s, 'MISSION', 'Campaign complete! Keep building in sandbox mode.'); break; }
    s.stage += 1;
    addLog(s, 'MISSION', `Stage ${s.stage}: ${STAGES[s.stage - 1].title}`);
  }
  poll(s);
}

// ---------- end of day ----------
export function endSol(s: GameState): DailyReport {
  episodeNight(s); // must run before crops grow and before watered flags reset
  let grew = 0;
  for (const p of s.plots) {
    if (p.crop && p.watered) { p.growth += FARM[s.farm].growth; grew++; }
    clearWatered(p);
  }
  const todayEnv = envFor(s);
  if (!s.ep?.panelsStowed) s.panelDust = clamp(s.panelDust + 0.02 + todayEnv.dust * 0.12, 0, 1);
  s.history.push({ sol: s.sol, res: { ...s.res }, decisions: s.decisions.filter(d => d.sol === s.sol).map(d => d.label), note: `${grew} plants grew` });
  crewOvernight(s); // must run before tmp_ flags are cleared below
  const slept = s.hour < 22;
  const arrived = s.shipmentArrivesSol === s.sol + 1;
  s.sol += 1; s.hour = DAY_START; s.outside = false; s.suit = 100;
  episodeMorning(s);
  s.energy = slept ? 100 : 80;
  s.rad = clamp(s.rad + 5, 0, 100);
  s.solsSinceShipment += 1;
  for (const k of Object.keys(s.flags)) if (k.startsWith('tmp_')) delete s.flags[k];
  if (arrived) { for (const k of ['o2', 'water', 'food', 'power'] as ResKey[]) s.res[k] = clamp(s.res[k] + 25, 0, 100); addLog(s, 'EARTH', 'The supply shipment from Earth has landed.'); }
  checkProgress(s);
  rollEvent(s);
  poll(s);

  const env = envFor(s), tomorrow = s.ep ? envFor({ ...s, sol: s.sol + 1 }) : envFor({ ...s, sol: s.sol + 1 });
  const ready = s.plots.filter(p => p.crop && p.growth >= CROPS[p.crop].sols).length;
  const lines: string[] = [];
  if (grew) lines.push(`${grew} greenhouse plant${grew > 1 ? 's' : ''} grew overnight.`);
  if (ready) lines.push(`${ready} crop${ready > 1 ? 's are' : ' is'} ready to harvest.`);
  if (arrived) lines.push('A supply shipment from Earth has landed.');
  if (env.flare || env.dust > 0.55 || env.windMs >= 18 || env.tempC <= -75) lines.push(`${forecastLabel(env)} is here today.`);
  else if (tomorrow.flare || tomorrow.dust > 0.55) lines.push(`${forecastLabel(tomorrow)} is approaching.`);
  if (s.panelDust > 0.5) lines.push('The solar panels are getting dusty.');
  if (s.pending) lines.push(s.pending.kind === 'beat' ? 'A crew member wants to talk to you.' : 'Something has come up that needs a decision.');
  if (s.ep) {
    lines.length = 0;
    if (grew) lines.push(`${grew} plant${grew > 1 ? 's' : ''} grew overnight.`);
    if (ready) lines.push(`${ready} crop${ready > 1 ? 's are' : ' is'} ready to harvest.`);
    for (const n of s.ep.tree.filter(n => n.sol === s.sol - 1 && n.kind === 'effect')) lines.push(n.text);
    if (s.flags.ep_gym_msg) { lines.push(String(s.flags.ep_gym_msg)); delete s.flags.ep_gym_msg; }
    lines.push(`Space weather alert: ${ALERT_LABEL[alertFor({ ...s, hour: 12 })]}.`);
    if (s.ep.phase === 'storm') lines.push(s.ep.panelsStowed ? 'The solar panels are stowed: no solar power.' : 'The solar panels are out in the dust.');
  }
  if (!lines.length) lines.push('A quiet night on Mars. Everything is steady.');
  s.lastReport = { sol: s.sol, lines, mission: s.ep ? (s.ep.phase === 'storm' ? 'Survive the storm: keep power up, water the plants, feed the crew.' : s.ep.phase === 'ice' ? 'Collect emergency water from the candidate ice sheet.' : s.ep.phase === 'after' ? 'Clean the solar panels and repair the watering system.' : 'Get ready for the storm.') : STAGES[s.stage - 1].objective };
  return s.lastReport;
}

// ---------- player actions ----------
export interface ActionResult { ok: boolean; msg: string }
const fail = (msg: string): ActionResult => ({ ok: false, msg });
const done = (msg: string): ActionResult => ({ ok: true, msg });

const LAB_PLANT_BOOST = 8; // game model: catching plant disease early in the lab
export function act(s: GameState, name: ActionName, arg?: { plot?: string; crop?: CropId; crew?: CrewId; choice?: string; building?: string; verb?: string; system?: SystemId; machine?: string; tray?: string; packet?: CropId; tool?: string; part?: string; held?: string; topic?: string; mode?: WateringMode }): ActionResult {
  const cost = name === 'repair_rover' ? roverRepairCost(s) : ACTION_ENERGY[name];
  const env = envFor(s);
  if (s.pending) return fail('Finish the conversation first.');
  if (s.energy < cost) return fail('Too tired. Sleep to refill your energy.');
  if (s.ep && lockedIn(s) && ['clean_panels', 'explore'].includes(name)) return fail('The airlock is sealed until the storm passes.');
  const outdoorBlocked = s.flags.tmp_delay_outdoor && ['clean_panels', 'explore', 'cave_explore', 'cave_excavate', 'cave_pressurize', 'cave_shield'].includes(name);
  if (outdoorBlocked) return fail('You decided to stay inside today.');
  const spend = () => { s.energy -= cost; };

  switch (name) {
    case 'plant': {
      const p = s.plots.find(x => x.id === arg?.plot);
      if (!p || !arg?.crop) return fail('Pick a plot.');
      if (p.crop) return fail('Something is already growing here.');
      if (arg.packet !== arg.crop) return fail('Hold a seed packet first. Take one from the seed drawer in the storage room.'); // Step 6a: planting REQUIRES the packet in hand
      if (arg.crop === 'tomato' && !s.flags.tomato_unlocked) return fail('You do not have tomato seeds yet.');
      if (!CROPS[arg.crop as CropId]) return fail('Pick a crop.');
      { const u = CROPS[arg.crop as CropId].unlock; if (u && !s.flags[u]) return fail(`You do not have ${CROPS[arg.crop as CropId].name.toLowerCase()} seeds yet.`); }
      p.crop = arg.crop; p.growth = 0; p.watered = false; spend();
      if (!s.flags.crop_lesson) { s.flags.crop_lesson = true; s.journal.push({ id: 'lesson:crop-planning', sol: s.sol, title: 'Crop planning', happened: 'You planted your first crop.', decision: `In this game, ${CROPS[arg.crop].name.toLowerCase()} takes ${CROPS[arg.crop].sols} Sols and gives ${CROPS[arg.crop].food} food.`, why: 'Choose between quick food and a bigger later harvest.', science: 'Crop timings are game balance, not a NASA measurement.', learnId: 'space_crops', realData: false, kind: 'lesson' }); }
      return done(`Planted ${CROPS[arg.crop].name}.`);
    }
    case 'watering_mode': { // Step 15a: the player picks the mode (the walk to the pump control is Step 15b)
      const mode = arg?.mode as WateringMode;
      const why = wateringModeProblem(s, mode); if (why) return fail(why);
      if (s.wateringMode === mode) return fail(mode === 'automatic' ? 'The pump is already on automatic.' : 'Watering is already manual.');
      s.wateringMode = mode;
      return done(mode === 'automatic' ? 'Automatic watering is on. The pump uses a lot of power.' : 'Manual watering. The pump is off: water every bed in the morning AND the evening.');
    }
    case 'water': {
      const p = s.plots.find(x => x.id === arg?.plot);
      if (!p?.crop) return fail('Nothing to water here.');
      if (arg?.tool !== 'sprinkler') return fail('Hold the sprinkler first. Take the water can from its stand next to the grow beds.'); // Step 6b: watering REQUIRES the sprinkler
      if (pumpRunning(s)) return fail('The pump is watering the beds automatically.'); // Step 15a
      if (alreadyWatered(s, p)) return fail(s.ep ? 'Already watered this round.' : 'Already watered today.');
      if (s.res.water < K.PLOT_WATER) return fail('Not enough water in the tank.');
      s.res.water -= K.PLOT_WATER; markWatered(s, p); spend();
      return done('Watered.');
    }
    case 'harvest': {
      const p = s.plots.find(x => x.id === arg?.plot);
      if (!p?.crop || p.growth < CROPS[p.crop].sols) return fail('Not ready yet.');
      const c = CROPS[p.crop];
      s.res.food = clamp(s.res.food + c.food, 0, 100);
      p.crop = null; p.growth = 0; p.watered = false; spend();
      s.flags.first_harvest = true;
      unlockDiscovery(s, 'perchlorates');
      checkProgress(s);
      return done(`Harvested ${c.name}: +${c.food} food.`);
    }
    case 'clean_panels':
      if (!s.outside) return fail('Panels are outside. Use the airlock.');
      if (s.ep) {
        if (s.ep.phase !== 'after') return fail('Reyes said to leave the panels until the storm has passed.');
        if (s.ep.panelsCleaned) return fail('The panels are already clean.');
        const extra = s.ep.panelDamage > 0 ? ACTION_ENERGY.fix_panels - cost : 0; // buried panels take more work
        if (s.energy < cost + extra) return fail('Too tired to dig out the buried panels. Rest first.');
        s.energy -= cost + extra; const r = afterStormAction(s, 'clean'); return done(r.msg);
      }
      s.panelDust = 0; spend(); checkProgress(s); return done('Panels are clean and shiny.');
    case 'answer': {
      if (!s.ep || s.ep.call !== 'ringing') return fail('Nobody is calling right now.');
      if (arg?.crew !== 'reyes') return fail('No answer. They are fast asleep. The call is from Captain Reyes.');
      s.ep.call = 'answered'; poll(s); return done('Connected to Captain Reyes.');
    }
    case 'check': {
      if (!s.ep || !arg?.system) return fail('Nothing to check.');
      if (!checkSystem(s, arg.system)) return fail('Already checked.');
      spend(); return done(`${SYSTEM_NAME[arg.system][0].toUpperCase() + SYSTEM_NAME[arg.system].slice(1)} checked (${s.ep.checked.length}/5).`);
    }
    case 'suit':
      if (s.outside) return fail('You can only take the suit off inside.');
      s.suitOn = !s.suitOn; spend();
      return done(s.suitOn ? 'Suit on.' : 'Suit off and back on the rack.');
    case 'panels':
      if (s.ep?.phase === 'after') { // Step 16b: after the storm the lever only DEPLOYS stowed panels
        if (!s.ep.panelsStowed) return fail('The panels are already out. Go outside and clean them.');
        spend(); return done(deployAfterStorm(s));
      }
      if (!s.ep || !s.ep.stormCall || s.ep.phase === 'done') return fail('The panel controls are only needed during the storm.');
      spend(); return done(togglePanels(s));
    case 'workout': {
      if (!s.ep) return fail('The gym is part of Episode 1.');
      const m = arg?.machine as Machine | undefined;
      if (!m || !MACHINES[m]) return fail('Pick a machine.');
      const r = workout(s, m); return r.ok ? done(r.msg) : fail(r.msg);
    }
    case 'study_plants': {
      if (!s.ep) return fail('The lab is part of Episode 1.');
      if (s.flags.tmp_studied) return fail('You already studied the plants today.');
      if (!s.plots.some(p => p.crop)) return fail('There are no plants to study.');
      s.flags.tmp_studied = true; spend();
      for (const p of s.plots) if (p.crop) p.health = clamp((p.health ?? 80) + LAB_PLANT_BOOST, 0, 100);
      return done(`Under the microscope you spotted early leaf spots and treated them (+${LAB_PLANT_BOOST} plant health).`);
    }
    case 'repair_machine': { // Step 13b: comms console / microwave / heater, same rules as the pump
      const m = arg?.machine; if (!isMachineId(m)) return fail('Repair what?');
      if (!isBroken(s, m)) return fail(`The ${MACHINE_NAMES[m].toLowerCase()} already works.`);
      if (arg?.part !== 'spare_part') return fail(NEED_PART_MSG);
      if (stockOf(s, 'parts') < 1) return fail(NO_PARTS_MSG);
      s.flags.stock_parts = stockOf(s, 'parts') - 1; fixMachine(s, m); spend();
      if (m === 'comms' && dishChoice(s) === 'comms') onFaultRepaired(s, 'comms'); // Step 14a: branch A
      return done(`${MACHINE_NAMES[m]} repaired.`);
    }
    case 'ice_chip': { // Step 21b: kneel at the candidate ice sheet; energy + a little suit air at the beat
      const why = iceProblem(s, arg?.held || null); if (why) return fail(why);
      spend(); if (s.suitOn) s.suit = Math.max(0, s.suit - EP.ICE_AIR); s.flags[ICE_COLLECTED] = 1; return done('You chipped ice into the container.');
    }
    case 'ice_pour': { // Step 21b: pour the container into the water-maker intake: the water maker restarts and the episode ends
      const why = pourProblem(s, arg?.held || null); if (why) return fail(why);
      deliverIce(s); return done('The ice melts into the intake. The water maker is running again.');
    }
    case 'repair_dish': { // Step 14a branch B (the animation comes in Step 14c): outside, spare part in hand, costs energy + one part
      const why = dishProblem(s, arg?.part === 'spare_part', stockOf(s, 'parts')); if (why) return fail(why);
      s.flags.stock_parts = stockOf(s, 'parts') - 1; spend(); onFaultRepaired(s, 'dish'); return done('Dish repaired.');
    }
    case 'repair_watering':
      if (!s.ep) return fail('Nothing to repair.');
      if (s.ep.phase !== 'after') return fail('The pump needs parts from outside. It can only be fixed after the storm.');
      if (s.ep.wateringFixed) return fail('The watering system already works.');
      if (arg?.part !== 'spare_part') return fail(NEED_PART_MSG); // Step 13a: the pump is fixed by hand with a spare part from storage
      if (stockOf(s, 'parts') < 1) return fail(NO_PARTS_MSG);
      s.flags.stock_parts = stockOf(s, 'parts') - 1; spend(); afterStormAction(s, 'water'); return done('Watering system repaired. The beds water themselves again.');
    case 'talk': {
      if (!arg?.crew) return fail('Who?');
      if (arg.choice !== undefined && arg.choice !== '0' && arg.choice !== '1') return fail('Choose one of the replies.');
      if (s.crew[arg.crew as CrewId] && isHungry(s, s.crew[arg.crew as CrewId])) return fail(hungryRefusal(arg.crew as CrewId)); // 24e: before any energy, chat count or hearts
      if (s.ep && flagNum(s, 'tmp_chats') >= EP.CHATS_PER_SOL) return fail(`You have used today's ${EP.CHATS_PER_SOL} intercom chats. The crew needs to rest. Try again tomorrow.`);
      if (s.ep) s.flags.tmp_chats = flagNum(s, 'tmp_chats') + 1;
      if (arg.choice !== undefined && !s.crewChats[arg.crew]) s.crewChats[arg.crew] = { sol: s.sol, choice: arg.choice === '0' ? 0 : 1 };
      const t = talkLine(s, arg.crew); crewTalked(s, arg.crew, t.gained); spend(); checkProgress(s);
      return done(t.line);
    }
    case 'repair_rover': { // the rover pup: after the storm, David has talked you through it, spare part in hand, outside. One part and some energy (less with David's help).
      const why = roverProblem(s, arg?.part === 'spare_part', stockOf(s, 'parts')); if (why) return fail(why);
      s.flags.stock_parts = stockOf(s, 'parts') - 1; s.energy -= roverRepairCost(s); fixRover(s); checkProgress(s);
      return done('Rover repaired. It wiggles its antenna at you.');
    }
    case 'david_talk': { // the engineer's rover topics (story/david.ts). Hearts are David's hearts.
      if (arg?.choice !== '0' && arg?.choice !== '1') return fail('Choose one of the replies.');
      if (!stormOver(s)) return fail('David will talk about the rover after the storm.');
      if (isHungry(s, s.crew.david)) return fail(hungryRefusal('david'));
      if (s.ep && flagNum(s, 'tmp_chats') >= EP.CHATS_PER_SOL) return fail(`You have used today's ${EP.CHATS_PER_SOL} intercom chats. The crew needs to rest. Try again tomorrow.`);
      const t = davidTalk(s, arg.topic ?? '', arg.choice === '0' ? 0 : 1);
      if (!t.ok) return fail(t.msg);
      if (s.ep) s.flags.tmp_chats = flagNum(s, 'tmp_chats') + 1;
      crewTalked(s, 'david', t.heart); spend(); checkProgress(s);
      return done(t.msg);
    }
    case 'aoki_talk': {
      if (arg?.choice !== '0' && arg?.choice !== '1') return fail('Choose one of the replies.');
      if (isHungry(s, s.crew.aiko)) return fail(hungryRefusal('aiko')); // 24e
      if (s.ep && flagNum(s, 'tmp_chats') >= EP.CHATS_PER_SOL) return fail(`You have used today's ${EP.CHATS_PER_SOL} intercom chats. The crew needs to rest. Try again tomorrow.`);
      const t = aokiTalk(s, arg.topic ?? '', arg.choice === '0' ? 0 : 1);
      if (!t.ok) return fail(t.msg);
      if (s.ep) s.flags.tmp_chats = flagNum(s, 'tmp_chats') + 1;
      crewTalked(s, 'aiko', t.heart); spend(); checkProgress(s);
      return done(t.msg);
    }
    case 'build': {
      const b = arg?.building ? BUILDINGS[arg.building] : undefined;
      if (!b || !arg?.building) return fail('Pick something to build.');
      if (s.flags.tmp_no_build) return fail('You postponed building today.');
      if (hasBuilding(s, arg.building)) return fail('Already built.');
      if (s.stage < b.stage) return fail('Not available yet.');
      for (const [k, v] of Object.entries(b.cost)) if (s.res[k as ResKey] < (v ?? 0)) return fail(`Not enough ${k === 'o2' ? 'air' : k}.`);
      for (const [k, v] of Object.entries(b.cost)) s.res[k as ResKey] -= v ?? 0;
      s.buildings.push(arg.building);
      if (arg.building === 'greenhouse_2') s.plots.push({ id: 'p4', crop: null, growth: 0, watered: false });
      spend(); checkProgress(s); return done(`Built: ${b.name}.`);
    }
    case 'explore': {
      if (!hasBuilding(s, 'rover_bay')) return fail('Repair the rover first.');
      const extra = env.windMs >= 18 ? 10 : 0;
      if (s.energy < cost + extra) return fail('Too tired for a windy trip.');
      s.energy -= cost + extra; s.res.power = clamp(s.res.power - 6, 0, 100);
      const trips = flagNum(s, 'trips') + 1; s.flags.trips = trips;
      const found = ['hellas_pressure', 'lava_tubes', 'hadriacus'][trips - 1];
      if (found) unlockDiscovery(s, found);
      checkProgress(s);
      return done(found ? 'Rover trip complete. You found something!' : 'Rover trip complete. Nothing new this time.');
    }
    case 'cave_explore': case 'cave_excavate': case 'cave_pressurize': case 'cave_shield': {
      if (!s.flags.cave_unlocked) return fail('You have not found the cave yet.');
      if (!s.outside) return fail('The cave is outside. Use the airlock.');
      const verb = name.slice(5) as 'explore' | 'excavate' | 'pressurize' | 'shield';
      if (s.cave[verb] >= CAVE_MAX) return fail('This part is finished.');
      const need: Record<string, Partial<Record<ResKey, number>>> = { explore: {}, excavate: { power: 10 }, pressurize: { o2: 10, power: 8 }, shield: { power: 6, water: 5 } };
      for (const [k, v] of Object.entries(need[verb])) if (s.res[k as ResKey] < (v ?? 0)) return fail(`Not enough ${k === 'o2' ? 'air' : k}.`);
      for (const [k, v] of Object.entries(need[verb])) s.res[k as ResKey] -= v ?? 0;
      s.cave[verb] += 1; spend();
      if (caveTotal(s) >= CAVERN_NEEDED) unlockDiscovery(s, 'cave_ice');
      checkProgress(s);
      return done(`Cave work done: ${verb}.`);
    }
    case 'feed': {
      if (!crewNeedsCare(s)) return fail('The crew cooks for themselves now.');
      if (!CREW_IDS.some(id => s.crew[id].hunger >= CREW_LIFE.PECKISH_AT)) return fail('Nobody is hungry right now.');
      if (s.res.food < CREW_LIFE.FOOD_NEEDED) return fail('The food store is almost empty. Harvest something first.');
      const fed = serveMeal(s); spend(); checkProgress(s);
      return done(fed.length === 1 ? 'Meal served.' : `Meals served to ${fed.length} crew.`);
    }
    case 'cook_serve': {
      let tray: string[];
      try { tray = JSON.parse(arg?.tray ?? '[]') as string[]; } catch { return fail('The meal tray is empty.'); }
      const result = cookServe(s, tray);
      if (!result.ok) return fail(result.msg);
      spend(); return done(result.msg);
    }
    case 'serve_tray': {
      const r = serveTray(s);
      if (!r.ok) return fail(r.msg);
      checkProgress(s); return done(r.msg);
    }
    case 'request_shipment':
      if (s.shipmentArrivesSol > s.sol) return fail('A shipment is already on its way.');
      s.shipmentArrivesSol = s.sol + 1; s.solsSinceShipment = 0;
      s.flags.shipments = flagNum(s, 'shipments') + 1; spend();
      return done('Shipment requested. It lands tomorrow. Your self-sufficiency streak starts over.');
    default: return fail('Nothing happens.');
  }
}
