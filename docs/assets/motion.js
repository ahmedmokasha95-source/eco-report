/* ============================================================
   Motion layer — Balagh. Vanilla, no framework.
   - <number-flow> (NumberFlow, MIT) for the dashboard numbers
   - bezier-easing (MIT) for the one JS-driven curve
   - everything else is the Web Animations API + CSS transitions
   Exposes window.ECO_MOTION for the app to call at four points.
   ============================================================ */
import './vendor/numberflow.js';
import BezierEasing from './vendor/bezier.js';

const RISE = 8;            // enter offset, px
const STAGGER = 26;        // ms between siblings
const MAX_STEPS = 9;       // cap: the 10th item onwards starts together
const D = { enter: 200, panel: 260, exit: 150, num: 520 };
const CB = { standard: 'cubic-bezier(.2,0,0,1)', enter: 'cubic-bezier(.05,.7,.1,1)', exit: 'cubic-bezier(.32,0,.78,.12)' };

const reduceQ = matchMedia('(prefers-reduced-motion: reduce)');
const calm = () => reduceQ.matches;
const easeOut = BezierEasing(.16, 1, .3, 1);

let numIdx = 0;
const lastNums = [];

/* ---- numbers: roll from the previous value, never pop ---------- */
function number(el, val) {
  val = Number(val) || 0;
  const i = numIdx++;
  const from = lastNums[i] == null ? 0 : lastNums[i];
  lastNums[i] = val;

  if (calm()) { el.textContent = String(val); return; }

  if (!customElements.get('number-flow') || new URLSearchParams(location.search).has('nonf')) { counter(el, from, val); return; }
  let nf = el.firstElementChild;
  if (!nf || nf.tagName !== 'NUMBER-FLOW') {
    nf = document.createElement('number-flow');
    nf.locales = ['en-US-u-nu-latn'];       // Western digits, same as the rest of the app
    nf.setAttribute('locales', 'en-US-u-nu-latn');
    nf.style.cssText = 'display:inline-block;font:inherit;line-height:inherit';
    el.textContent = '';
    el.append(nf);
  }
  nf.update(from);
  const go = () => { if (el.isConnected) nf.update(val); };
  if (el.isConnected) requestAnimationFrame(go); else requestAnimationFrame(go);
}

function counter(el, from, val) {
  const t0 = performance.now();
  const step = now => {
    const p = Math.min(1, (now - t0) / D.num);
    el.textContent = String(Math.round(from + (val - from) * easeOut(p)));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* ---- enter: a short rise, siblings staggered, capped ----------- */
let lastTab = null;
function enter(tab) {
  numIdx = 0;
  const fresh = tab !== lastTab;   // a filter tap is not a screen change: no re-stagger
  lastTab = tab;
  markImages();
  if (calm() || !fresh) return;
  const items = tab === 'dash'
    ? [...document.querySelectorAll('.view .kpi, .view > .card, .view .grid2 > .card')]
    : [...document.querySelectorAll('.view .rcard, .view tbody tr')].slice(0, 14);
  items.forEach((el, i) => {
    const a = el.animate(
      [{ opacity: 0, transform: `translateY(${RISE}px)` }, { opacity: 1, transform: 'none' }],
      { duration: D.enter, delay: Math.min(i, MAX_STEPS) * STAGGER, easing: CB.enter, fill: 'backwards' }
    );
    a.onfinish = () => { try { a.cancel(); } catch (e) {} };   // release the layer as soon as it lands
  });
}

/* ---- panel: scrim fades, sheet slides from its own edge -------- */
function slideFrom(panel) {
  const r = panel.getBoundingClientRect();
  return r.left < window.innerWidth / 2 ? -40 : 40;   // the drawer sits on the left in RTL
}
function panel(bg) {
  const sheet = bg.querySelector('.drawer');
  if (!sheet) return;
  sheet.setAttribute('tabindex', '-1');
  if (calm()) { try { sheet.focus({ preventScroll: true }); } catch (e) {} return; }
  const dx = slideFrom(sheet);
  bg.classList.remove('m-scrim-out');
  bg.classList.add('m-scrim');                 // scrim fades on its own pseudo-element
  // the sheet itself stays opaque: it covers the page, a fading sheet reads as a ghost
  const a = sheet.animate(
    [{ transform: `translateX(${dx}px)` }, { transform: 'none' }],
    { duration: D.panel, easing: CB.enter, fill: 'backwards' }
  );
  a.onfinish = () => { try { a.cancel(); } catch (e) {} };
  try { sheet.focus({ preventScroll: true }); } catch (e) {}
}

function close(bg) {
  if (!bg || bg.__closing) return;
  const sheet = bg.querySelector('.drawer');
  if (calm() || !sheet) { bg.remove(); return; }
  bg.__closing = true;
  const dx = slideFrom(sheet);
  bg.classList.remove('m-scrim');
  bg.classList.add('m-scrim-out');
  const a = sheet.animate(
    [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${dx}px)` }],
    { duration: D.exit, easing: CB.exit, fill: 'forwards' }
  );
  a.onfinish = () => bg.remove();
  setTimeout(() => { if (bg.isConnected) bg.remove(); }, D.exit + 120);   // safety net
}

/* ---- photos fade in once their pixels exist -------------------- */
function markImages() {
  document.querySelectorAll('img').forEach(img => {
    if (img.complete && img.naturalWidth) img.classList.add('m-in');
  });
}
document.addEventListener('load', e => {
  const t = e.target;
  if (t && t.tagName === 'IMG') t.classList.add('m-in');
}, true);

/* ---- Esc closes the open sheet, like any native dialog --------- */
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const bgs = document.querySelectorAll('.drawer-bg');
  if (bgs.length) close(bgs[bgs.length - 1]);
});

window.ECO_MOTION = { number, enter, panel, close };
if (window.__motionResolve) window.__motionResolve();
