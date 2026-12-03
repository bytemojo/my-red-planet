// "A different Mars": a small, quiet button at the bottom centre of the game screen, shown ONLY while Happy Holiday Mode is on.
// It shows just the magnifier and the name. Tapping it opens a short pop-up with the question and a link to NASA's "Mars Evolution from Wet to Dry"
// visualization (an artist's model of early Mars) in a new tab. Purely informational: it never touches game state or saves.
import './mars-link.css';
import { SNOWFLAKE_SVG, holidayOn, onHolidayChange } from './holiday';
import { MAGNIFIER_SVG } from './rovercard';
import { sfx } from './audio';
import { $, overlay } from './ui';

export const MARS_LINK = {
  url: 'https://svs.gsfc.nasa.gov/13016/',
  title: 'A different Mars',
  question: 'Mars was once like Earth before? Can it become so again?',
  fact: 'This is NASA’s artist model of Mars billions of years ago, when it may have had oceans and a thicker atmosphere.',
  cta: 'See what Mars looked like when it had water',
  source: 'NASA Scientific Visualization Studio · opens in a new tab',
  credit: 'Credit: NASA/MAVEN/Lunar and Planetary Institute',
  hint: 'Tap to explore',
} as const;

const MODAL_ID = 'mars-link-modal';
let el: HTMLButtonElement | null = null;

/** Mars in a Santa hat, drawn in a few shapes (no image file needed). */
const MARS_HAT_SVG = '<svg class="ml-planet" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="38" r="21" fill="#d9552b"/><circle cx="24" cy="44" r="4" fill="#b8431f"/><circle cx="40" cy="34" r="3" fill="#b8431f"/><circle cx="36" cy="49" r="2.4" fill="#b8431f"/><path d="M13 27 Q32 8 51 27 Q32 21 13 27Z" fill="#e8352f"/><path d="M12 28 Q32 22 52 28 Q32 33 12 28Z" fill="#fff"/><path d="M30 14 Q42 4 48 12" fill="none" stroke="#e8352f" stroke-width="7" stroke-linecap="round"/><circle cx="49" cy="12" r="4.5" fill="#fff"/></svg>';
const LIGHTS = Array.from({ length: 14 }, (_, i) => `<i style="--i:${i}"></i>`).join('');

export function marsLinkModalHtml(): string {
  const m = MARS_LINK;
  return `<div class="holo-panel mars-modal">
    <div class="ml-snowcap" aria-hidden="true"></div><div class="ml-lights" aria-hidden="true">${LIGHTS}</div>
    <div class="panel-head"><span class="hico">${SNOWFLAKE_SVG}</span><h2>${m.title}</h2><button class="close-x" data-close aria-label="Close">×</button></div>
    <div class="panel-body">
      <div class="ml-intro">${MARS_HAT_SVG}<p class="ml-question">${m.question}</p></div>
      <p class="why">${m.fact}</p>
      <a class="ml-go" href="${m.url}" target="_blank" rel="noopener noreferrer">${MAGNIFIER_SVG}<span><b>${m.cta}</b><small>${m.source}</small></span></a>
      <p class="ml-credit">${m.credit}</p>
      <button class="holo-btn ml-close" type="button" data-close>CLOSE</button>
    </div></div>`;
}

function openModal() { sfx.click(); overlay(MODAL_ID, marsLinkModalHtml(), 'mars-overlay'); }

/** Show the button while Holiday Mode is on (and so only in December). It lives inside the game screen, so it is hidden on the menu automatically. */
function sync() { if (el) el.hidden = !holidayOn(); }

export function initMarsLink() {
  if (el) return;
  const b = document.createElement('button');
  b.id = 'mars-link'; b.type = 'button'; b.className = 'mars-link'; b.hidden = true;
  b.setAttribute('aria-label', `${MARS_LINK.title}. ${MARS_LINK.hint}.`);
  b.innerHTML = `<span class="ml-tip" role="tooltip">${MARS_LINK.hint}</span>${MAGNIFIER_SVG}<span class="ml-name">${MARS_LINK.title}</span>`;
  b.onclick = openModal;
  el = b;
  $('#stage').appendChild(b);
  onHolidayChange(sync);
  sync();
}
