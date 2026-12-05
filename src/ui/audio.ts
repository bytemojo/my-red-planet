// Sound effects ported from the legacy prototype (WebAudio beeps, no asset files).
import { holidayAvailable, holidayOn, onHolidayChange } from './holiday';
import { FADE_SECONDS, fadeCurve, pickTrack, type MusicLocation, type MusicMode, type Track } from '../core/music';

export const settings = (() => {
  // name: the player's first name (one source of truth for {name}); look: the character creator's choices.
  const base = { sound: true, reduce: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches, name: 'Rookie', look: null as null | { name: string; skin: number; hair: number; style: 'long' | 'short' } };
  try { return Object.assign(base, JSON.parse(localStorage.getItem('mrp.settings') || '{}')); } catch { return base; }
})();
export const saveSettings = () => { try { localStorage.setItem('mrp.settings', JSON.stringify(settings)); } catch { /* ignore */ } };

let AC: AudioContext | undefined;
let resumeAudio: Promise<void> | null = null;
let musicMode: MusicMode = null;
let musicLocation: MusicLocation = 'indoor';
interface Voice { el: HTMLAudioElement; gain: GainNode; pauseTimer?: number }
let voices: Record<Track, Voice> | null = null;
let generation = 0; // bumped on every hard stop so a play() that resolves late cannot restart music
const resumeContext = async () => {
  if (!AC || AC.state !== 'suspended') return;
  if (!resumeAudio) {
    const context = AC;
    resumeAudio = context.resume().catch(error => { console.warn('Game audio context could not resume', error); }).finally(() => { if (AC === context) resumeAudio = null; });
  }
  await resumeAudio;
};
const ensureAudio = () => {
  const W = window as unknown as { webkitAudioContext?: typeof AudioContext };
  AC = AC || new (window.AudioContext || W.webkitAudioContext!)();
  if (AC.state === 'suspended') void resumeContext();
  return AC;
};
const FILES: Record<Track, string> = { indoor: './audio/indoor-lofi-jpop.mp3', outdoor: './audio/outdoor-scifi-mystery.mp3', holiday: './audio/holiday-lofi-pop.mp3' };
const ensureMusic = (): Record<Track, Voice> => {
  if (voices) return voices;
  const ac = ensureAudio();
  const make = (file: string): Voice => {
    const el = new Audio(file);
    el.loop = true; el.preload = 'auto';
    el.addEventListener('error', () => console.error(`Game music failed to load: ${file}`, el.error));
    const gain = ac.createGain(); gain.gain.value = 0; // every track starts silent; fades bring the right one in
    ac.createMediaElementSource(el).connect(gain).connect(ac.destination);
    return { el, gain };
  };
  return (voices = { indoor: make(FILES.indoor), outdoor: make(FILES.outdoor), holiday: make(FILES.holiday) });
};
/** Equal-power fade of one track to `to` (0 or 1). Starts from wherever the gain is right now, so interrupted fades never jump. */
const fade = (gain: GainNode, to: number, seconds = FADE_SECONDS) => {
  if (!AC) return;
  const now = AC.currentTime, from = gain.gain.value;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(from, now);
  if (Math.abs(from - to) < 0.001) { gain.gain.setValueAtTime(to, now + 0.01); return; }
  try { gain.gain.setValueCurveAtTime(fadeCurve(from, to), now + 0.01, Math.max(0.05, seconds)); }
  catch { gain.gain.linearRampToValueAtTime(to, now + seconds); }
};
const wanted = (): Track | null => (settings.sound ? pickTrack(musicMode, musicLocation, holidayAvailable(), holidayOn()) : null);
const startVoice = async (v: Voice) => {
  if (v.pauseTimer !== undefined) { window.clearTimeout(v.pauseTimer); v.pauseTimer = undefined; }
  if (!v.el.paused) return;
  const g = generation;
  try { await v.el.play(); if (g !== generation) v.el.pause(); }
  catch (error) { console.warn('Game music playback failed; it will retry after the next player action.', error); }
};
/** Fade the wanted track in and every other track out. Outgoing tracks are only paused once they are silent, so the blend is audible. */
const applyMusic = async () => {
  if (!voices && !wanted()) return;
  const all = ensureMusic(), want = wanted();
  await resumeContext();
  for (const name of Object.keys(all) as Track[]) {
    const v = all[name];
    if (name === want) { void startVoice(v); fade(v.gain, 1); continue; }
    if (v.el.paused) { v.gain.gain.value = 0; continue; }
    fade(v.gain, 0);
    if (v.pauseTimer !== undefined) window.clearTimeout(v.pauseTimer);
    v.pauseTimer = window.setTimeout(() => { v.pauseTimer = undefined; if (wanted() !== name) v.el.pause(); }, FADE_SECONDS * 1000 + 150);
  }
};
const stopMusic = () => {
  generation++;
  if (!voices) return;
  for (const v of Object.values(voices)) {
    if (v.pauseTimer !== undefined) { window.clearTimeout(v.pauseTimer); v.pauseTimer = undefined; }
    v.gain.gain.cancelScheduledValues(0); v.gain.gain.value = 0; v.el.pause();
  }
};
if (typeof window !== 'undefined') onHolidayChange(() => { if (musicMode) void applyMusic(); }); // Holiday Mode switched: blend to the right track
export const setSoundEnabled = (enabled: boolean) => {
  if (settings.sound === enabled) return settings.sound;
  settings.sound = enabled;
  saveSettings();
  if (!enabled) { engineSet(0); stopMusic(); } else if (musicMode) void applyMusic();
  window.dispatchEvent(new Event('mrp:global-sound-change'));
  return settings.sound;
};
function beep(f = 660, d = 0.09, type: OscillatorType = 'sine', v = 0.05, delay = 0) {
  if (!settings.sound) return;
  try {
    const ac = ensureAudio();
    const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + d + 0.02);
  } catch { /* audio is optional */ }
}
let noiseBuffer: AudioBuffer | null = null;
const getNoise = (ac: AudioContext) => {
  if (noiseBuffer && noiseBuffer.sampleRate === ac.sampleRate) return noiseBuffer;
  const n = Math.floor(ac.sampleRate * 2), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  return (noiseBuffer = buf);
};
interface BurstOpts { d: number; f0: number; f1?: number; q?: number; type?: BiquadFilterType; v?: number; delay?: number; attack?: number }
function burst(o: BurstOpts) {
  if (!settings.sound) return;
  try {
    const ac = ensureAudio(), t = ac.currentTime + (o.delay ?? 0), src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = getNoise(ac); src.loop = true; f.type = o.type ?? 'bandpass'; f.Q.value = o.q ?? 0.9; f.frequency.setValueAtTime(o.f0, t);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + o.d);
    const a = Math.min(o.attack ?? 0.01, o.d * 0.5), v = o.v ?? 0.1;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + o.d);
    src.connect(f); f.connect(g); g.connect(ac.destination); src.start(t, Math.random() * 1.5); src.stop(t + o.d + 0.05);
  } catch { /* audio is optional */ }
}
function sweep(f0: number, f1: number, d: number, type: OscillatorType = 'sine', v = 0.05, delay = 0) {
  if (!settings.sound) return;
  try {
    const ac = ensureAudio(), t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + d + 0.02);
  } catch { /* audio is optional */ }
}
function bell(f: number, d = 1.1, v = 0.07, delay = 0) { beep(f, d, 'sine', v, delay); beep(f * 2.01, d * 0.5, 'sine', v * 0.35, delay); beep(f * 3.02, d * 0.25, 'sine', v * 0.12, delay); }
// ---- Truck engine: one looping voice (two oscillators through a low-pass), created on demand and torn down when it goes silent.
// level 0 = off, 1 = idle rumble, 2 = driving, with `speed` 0..1 setting the pitch. Pitch and loudness glide (setTargetAtTime) so changes never click.
interface Engine { a: OscillatorNode; b: OscillatorNode; lp: BiquadFilterNode; g: GainNode }
let engine: Engine | null = null, engineLevel = 0, engineFrac = 0, engineKill: number | undefined;
const engineSet = (level: 0 | 1 | 2, speed = level === 2 ? 1 : 0) => {
  if (!settings.sound) level = 0;
  const frac = level === 2 ? Math.round(Math.max(0, Math.min(1, speed)) * 20) / 20 : 0; // 0..1 in steps of 0.05: the pitch follows the truck's speed
  if (level === engineLevel && frac === engineFrac) return;
  engineLevel = level; engineFrac = frac;
  try {
    const ac = ensureAudio(), t = ac.currentTime;
    if (engineKill !== undefined) { window.clearTimeout(engineKill); engineKill = undefined; }
    if (level === 0) {
      if (!engine) return;
      const e = engine; e.g.gain.cancelScheduledValues(t); e.g.gain.setTargetAtTime(0, t, 0.08);
      engineKill = window.setTimeout(() => { engineKill = undefined; if (engine === e && engineLevel === 0) { try { e.a.stop(); e.b.stop(); } catch { /* already stopped */ } engine = null; } }, 500);
      return;
    }
    if (!engine) {
      const a = ac.createOscillator(), b = ac.createOscillator(), lp = ac.createBiquadFilter(), g = ac.createGain();
      a.type = 'sawtooth'; b.type = 'square'; lp.type = 'lowpass'; lp.frequency.value = 420; g.gain.value = 0.0001;
      a.frequency.value = 38; b.frequency.value = 19;
      a.connect(lp); b.connect(lp); lp.connect(g); g.connect(ac.destination); a.start(); b.start();
      engine = { a, b, lp, g };
    }
    // idle (frac 0) = 38 Hz rumble; full speed (frac 1) = 74 Hz as before; in between it glides with the speed
    const e = engine, f = frac;
    e.a.frequency.setTargetAtTime(38 + 36 * f, t, 0.25); e.b.frequency.setTargetAtTime(19 + 18 * f, t, 0.25);
    e.lp.frequency.setTargetAtTime(380 + 400 * f, t, 0.25); e.g.gain.setTargetAtTime(0.022 + 0.028 * f, t, 0.15);
  } catch { /* audio is optional */ }
};
export const music = {
  set(mode: MusicMode) {
    musicMode = mode;
    if (!mode) { stopMusic(); return; }
    void applyMusic();
  },
  location(location: MusicLocation) {
    if (location === musicLocation) return;
    musicLocation = location;
    if (musicMode) void applyMusic();
  },
  wake() { const w = wanted(); if (!musicMode || !w || (voices && !voices[w].el.paused)) return; void applyMusic(); }, // only acts when the wanted track is not already playing (first tap on mobile, or after a blocked autoplay)
  toggle() { return setSoundEnabled(!settings.sound); },
};
let stepFlip = false;
let lastClick = 0; // buttons call sfx.click themselves AND the global listener does: this keeps it to one click per tap
export const sfx = {
  click: () => { const n = performance.now(); if (n - lastClick < 70) return; lastClick = n; ensureAudio(); music.wake(); beep(1250, 0.03, 'square', 0.022); beep(520, 0.06, 'square', 0.028); beep(150, 0.05, 'sine', 0.05); },
  pickup: () => { burst({ d: 0.12, f0: 2600, f1: 4200, q: 0.7, v: 0.05 }); sweep(480, 880, 0.1, 'triangle', 0.055, 0.03); },
  putdown: () => { sweep(260, 120, 0.12, 'sine', 0.09); burst({ d: 0.06, f0: 900, q: 0.8, v: 0.06 }); },
  locker: () => { beep(1800, 0.02, 'square', 0.03); burst({ d: 0.3, f0: 700, f1: 1500, q: 1.2, v: 0.07, delay: 0.02 }); sweep(140, 90, 0.18, 'sine', 0.07, 0.24); },
  water: () => { for (let i = 0; i < 3; i++) burst({ d: 0.22, f0: 5200, f1: 3200, q: 0.6, type: 'highpass', v: 0.05, delay: i * 0.2 }); beep(900, 0.04, 'sine', 0.03, 0.55); },
  pour: () => { burst({ d: 0.7, f0: 1000, f1: 1800, q: 1.4, v: 0.08, attack: 0.1 }); for (let i = 0; i < 4; i++) beep(500 + i * 130, 0.05, 'sine', 0.025, 0.12 + i * 0.14); },
  plant: () => { burst({ d: 0.14, f0: 500, type: 'lowpass', q: 0.5, v: 0.14 }); sweep(300, 520, 0.08, 'triangle', 0.04, 0.08); },
  harvest: () => { burst({ d: 0.18, f0: 3000, f1: 1800, q: 0.7, v: 0.06 }); sweep(380, 760, 0.08, 'triangle', 0.06, 0.12); bell(1175, 0.4, 0.04, 0.2); },
  latch: () => { beep(1700, 0.025, 'square', 0.03); beep(900, 0.04, 'square', 0.03, 0.05); sweep(200, 130, 0.08, 'sine', 0.06, 0.04); },
  microwave: (secs = 1.5) => { const d = Math.min(4, Math.max(0.5, secs)); beep(100, d, 'sawtooth', 0.016); beep(200, d, 'sine', 0.01); for (let i = 0; i * 0.25 < d; i++) beep(1500, 0.015, 'square', 0.012, i * 0.25); },
  ding: () => bell(1976, 1.3, 0.09),
  steam: () => { burst({ d: 0.9, f0: 6500, f1: 3800, q: 0.5, type: 'highpass', v: 0.06, attack: 0.15 }); },
  wipe: () => { for (let i = 0; i < 3; i++) burst({ d: 0.28, f0: i % 2 ? 4200 : 2200, f1: i % 2 ? 2200 : 4200, q: 0.9, v: 0.07, delay: i * 0.3, attack: 0.1 }); bell(2637, 0.35, 0.03, 0.95); },
  servo: (secs = 0.9) => { const d = Math.min(3, secs); sweep(110, 330, d, 'sawtooth', 0.025); sweep(90, 50, 0.15, 'sine', 0.13, d); },
  lever: () => { for (let i = 0; i < 3; i++) beep(1100 - i * 120, 0.02, 'square', 0.03, i * 0.07); sweep(120, 60, 0.18, 'sine', 0.15, 0.24); },
  yip: () => { sweep(700, 1100, 0.08, 'square', 0.04); sweep(950, 1500, 0.07, 'square', 0.035, 0.1); }, // the rover pup's little happy yip
  wrench: () => { for (let i = 0; i < 5; i++) { beep(1500 + (i % 2) * 300, 0.02, 'square', 0.03, i * 0.09); burst({ d: 0.03, f0: 3000, q: 1, v: 0.04, delay: i * 0.09 }); } bell(1319, 0.5, 0.05, 0.5); },
  suit: () => { burst({ d: 0.35, f0: 3800, q: 0.6, v: 0.08, attack: 0.02 }); beep(1900, 0.02, 'square', 0.035, 0.4); burst({ d: 0.5, f0: 6000, type: 'highpass', q: 0.5, v: 0.04, delay: 0.55 }); },
  pod: () => { burst({ d: 0.7, f0: 5000, f1: 2500, type: 'highpass', q: 0.5, v: 0.06 }); sweep(330, 165, 1.0, 'sine', 0.04, 0.3); },
  twang: () => { sweep(200, 360, 0.15, 'sawtooth', 0.04); sweep(420, 300, 0.4, 'triangle', 0.05, 0.12); },
  ice: () => { burst({ d: 0.12, f0: 2500, q: 1.5, v: 0.1 }); bell(3136, 0.35, 0.035, 0.18); },
  done: () => [660, 880, 1320].forEach((f, i) => beep(f, 0.16, 'triangle', 0.055, i * 0.09)),
  door: (secs = 0.75) => { const d = Math.min(3, Math.max(0.25, secs)); sweep(150, 420, d * 0.7, 'sawtooth', 0.025); sweep(110, 65, 0.16, 'sine', 0.1, d * 0.7); },
  hiss: (secs = 1) => { const d = Math.min(6, Math.max(0.15, secs)); burst({ d, f0: 4200, f1: 900, q: 0.55, type: 'highpass', v: 0.06, attack: 0.12 }); },
  ok: () => { beep(660, 0.1, 'triangle', 0.06); beep(990, 0.16, 'triangle', 0.06, 0.1); },
  warn: () => { beep(300, 0.18, 'sawtooth', 0.05); beep(240, 0.22, 'sawtooth', 0.05, 0.18); },
  blip: () => beep(880, 0.03, 'square', 0.015),
  // Step 27c: quiz sounds. A soft two-note chime for a right answer, a low gentle tone for a miss (never harsh for kids).
  chime: () => { beep(784, 0.16, 'sine', 0.045); beep(1175, 0.26, 'sine', 0.04, 0.11); },
  miss: () => { beep(330, 0.2, 'sine', 0.035); beep(262, 0.26, 'sine', 0.03, 0.14); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.18, 'triangle', 0.06, i * 0.12)),
  // Step 22b: a bonus star lands. Low, short, no audio file.
  thump: () => { beep(120, 0.2, 'sine', 0.12); beep(64, 0.32, 'sine', 0.1, 0.03); },
  ring: () => { for (let i = 0; i < 3; i++) { beep(880, 0.12, 'square', 0.035, i * 0.18); beep(660, 0.12, 'square', 0.03, i * 0.18 + 0.09); } },
  alarm: () => { beep(980, 0.14, 'sawtooth', 0.04); beep(740, 0.14, 'sawtooth', 0.04, 0.16); },
  tick: () => beep(1200, 0.025, 'square', 0.02),
  refill: (air: number) => { beep(380 + air * 4, 0.06, 'sine', 0.022); beep(300 + air * 4, 0.1, 'triangle', 0.012, 0.05); },
  // Footsteps: a soft double tap indoors, a gritty regolith crunch outside (alternating pitch so it never machine-guns).
  step: (outside = false) => { stepFlip = !stepFlip; if (outside) { burst({ d: 0.09, f0: stepFlip ? 1800 : 1400, f1: 700, q: 0.8, v: 0.05 }); sweep(stepFlip ? 120 : 100, 60, 0.07, 'sine', 0.05); } else { burst({ d: 0.05, f0: stepFlip ? 900 : 750, type: 'lowpass', q: 0.6, v: 0.035 }); sweep(stepFlip ? 150 : 130, 80, 0.05, 'sine', 0.035); } },
  // Airlock: the pump hisses and a tone slides down (depressurise) or up (pressurise, ending in a ready chime).
  depressurize: (secs = 4) => { sfx.hiss(secs); sweep(420, 90, Math.max(0.5, secs), 'sine', 0.03); for (let i = 0; i < 3; i++) beep(740, 0.1, 'square', 0.02, i * 0.5); },
  pressurize: (secs = 4) => { sfx.hiss(secs); sweep(90, 420, Math.max(0.5, secs), 'sine', 0.03); bell(1568, 0.6, 0.05, Math.max(0.5, secs)); },
  // Truck: engine voice (see engineSet), plus cab sounds. engine(level, speed): 0 off, 1 idle, 2 driving (speed 0..1 = pitch).
  engine: (level: 0 | 1 | 2, speed?: number) => engineSet(level, speed),
  truckStart: () => { beep(1500, 0.02, 'square', 0.025); sweep(55, 120, 0.45, 'sawtooth', 0.05); burst({ d: 0.25, f0: 500, f1: 900, q: 0.7, v: 0.05, delay: 0.05 }); },
  truckStop: () => { sweep(110, 45, 0.4, 'sawtooth', 0.045); beep(900, 0.04, 'square', 0.02, 0.35); },
  truckEmpty: () => { sweep(520, 70, 0.9, 'sawtooth', 0.045); beep(440, 0.14, 'square', 0.03, 0.2); beep(330, 0.2, 'square', 0.03, 0.4); },
  hum: () => { beep(110, 0.5, 'sine', 0.012); beep(165, 0.5, 'sine', 0.006); },
  cough: () => { beep(140, 0.07, 'sawtooth', 0.04); beep(110, 0.09, 'sawtooth', 0.035, 0.09); beep(95, 0.1, 'sawtooth', 0.03, 0.2); },
  // Radio static: a short burst of filtered noise (generated, no audio file).
  static: (secs = 0.9) => {
    if (!settings.sound) return;
    try {
      const ac = ensureAudio(), n = Math.floor(ac.sampleRate * secs), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (0.5 + 0.5 * Math.sin(i / 900));
      const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      f.type = 'bandpass'; f.frequency.value = 1800; g.gain.value = 0.05;
      src.buffer = buf; src.connect(f); f.connect(g); g.connect(ac.destination); src.start();
    } catch { /* audio is optional */ }
  },
};
