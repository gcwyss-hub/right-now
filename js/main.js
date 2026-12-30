import * as db from './store.js';
import { h, icon, toast } from './ui.js';
import { startSky, setSky, clock, isNight } from './sky.js';
import { setSound, setVoice } from './sound.js';
import { run } from './session.js';
import { wrap, plain, FLOWS } from './flows.js';
import { nowScreen, welcome } from './now.js';
import { libraryScreen } from './library.js';
import { meScreen } from './me.js';

export const app = { me: {}, log: [], proof: [], future: [], notes: [], tab: 'now' };
const TABS = [['now', 'Now', nowScreen], ['book', 'Protocols', libraryScreen], ['me', 'Me', meScreen]];
const LAND = { day: '#f2f6fb', night: '#0f1738' };
const byTime = (a, b) => b.at - a.at;

let loaded = false;                                                              // nothing is written over your record until it has been read once
export async function load() {
  const [me, log, proof, future, notes] = await Promise.all([db.get('kv', 'me'), ...['log', 'proof', 'future', 'notes'].map(db.all)]);
  Object.assign(app, { me: me?.v ?? {}, log: log.sort(byTime), proof: proof.sort(byTime), future: future.sort(byTime), notes }); loaded = true;
  setSound(app.me.sound !== false); setVoice(app.me.voice !== false);
}
export async function saveMe(patch) {
  try { if (!loaded) await load(); app.me = { ...app.me, ...patch }; await db.put('kv', { k: 'me', v: app.me }); } catch (e) { toast('That could not be saved.'); throw e; }
}

// Monday is the first day of the week. Two rest passes each week, and they do not carry over.
export const weekStart = (now = new Date()) => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.getTime(); };
export const passesLeft = (log, now) => Math.max(0, 2 - log.filter(l => l.moment === 'pass' && l.at >= weekStart(now)).length);
const dayKey = at => new Date(at).toDateString();
export const hardDays = (log, now = Date.now()) => new Set(log.filter(l => ['anxious', 'low', 'angry', 'overthinking'].includes(l.moment) && now - l.at < 14 * 864e5).map(l => dayKey(l.at))).size;
export const showedUp = (log, since) => log.filter(l => l.showed && l.at >= since).length;

export function start(id, moment = id) { return play(FLOWS[id] ? wrap(id, moment) : null, moment); }
export function startPlain(p) { return play(plain(p), 'library'); }
function play(flow, moment) {
  if (!flow) return;
  const ctx = { me: structuredClone(app.me), proofs: app.proof.map(p => ({ text: p.text })), futures: app.future.slice(0, 20), passes: passesLeft(app.log), seed: Math.random(), now: Date.now(), moment, onsound: v => saveMe({ sound: v }) };
  return run(flow, ctx, {
    save: async ({ rows, changes, gone = [] }) => {
      try {
        if (!loaded) await load();
        const all = [...rows]; if (Object.keys(changes).length) { app.me = { ...app.me, ...changes }; all.push(['kv', { k: 'me', v: app.me }]); }
        if (all.length || gone.length) await db.putMany(all, gone); await load(); return true;
      } catch { toast('That could not be saved. The phone may be out of space.'); return false; }
    },
    onend: () => { setVoice(app.me.voice !== false); render(true); document.getElementById('view').focus({ preventScroll: true }); },
  });
}
export function theme() {
  const want = app.me.look ?? 'auto', night = want === 'auto' ? isNight(clock()) : want === 'night';
  document.documentElement.dataset.theme = night ? 'night' : 'day'; setSky({ land: night ? LAND.night : LAND.day });
}
export function render(keep = false) {
  const view = document.getElementById('view'), top = keep ? view.scrollTop : 0;
  view.replaceChildren(...[TABS.find(t => t[0] === app.tab)[2]()].flat(3).filter(Boolean)); view.scrollTop = top; theme();      // the sky is drawn to fit the page, so it goes last
  document.body.dataset.tab = app.tab; under();
  document.getElementById('tabs').replaceChildren(...TABS.map(([id, name]) => h('button', { 'aria-current': app.tab === id ? 'page' : null, onclick: () => go(id) }, icon(id), h('span', {}, name))));
}
export function go(tab) { app.tab = tab; render(); document.getElementById('view').focus({ preventScroll: true }); }

async function updates() {
  if (!('serviceWorker' in navigator) || (location.protocol !== 'https:' && !new URLSearchParams(location.search).has('sw'))) return;
  const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }); let asked = false;
  const offer = w => { const bar = h('div', { class: 'update' }, 'A new version is ready.', h('button', { class: 'btn small', onclick: () => { asked = true; w.postMessage('update-now'); } }, 'Update')); document.querySelector('.update')?.remove(); document.body.append(bar); };
  const watch = w => w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
  if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
  watch(reg.installing); reg.addEventListener('updatefound', () => watch(reg.installing));
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) location.reload(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
}
// The clock and battery sit over the page on an iPhone, so shade them once content slides underneath.
function under() { document.body.toggleAttribute('data-under', app.tab !== 'now' || document.getElementById('view').scrollTop > 150); }
// Follows the iPhone's own Text Size setting, up to 1.4 times.
function textSize() {
  const probe = h('span'); probe.style.cssText = 'position:absolute;visibility:hidden;font:-apple-system-body'; document.body.append(probe);
  const size = parseFloat(getComputedStyle(probe).fontSize) || 17; probe.remove(); document.documentElement.style.setProperty('--z', Math.min(1.4, Math.max(1, size / 17)).toFixed(3));
}
// How far Safari's Page Zoom setting has shrunk (over 1) or enlarged (under 1) the page. Pinching does not change it.
export const pageZoom = (layout, seen, scale) => { const r = layout / (seen * scale); return r > .2 && r < 4 ? Math.round(r * 1000) / 1000 : 1; };
// iOS slides the whole page up to show the box you type in, and can leave it there. Here the page stays put instead:
// the screen shrinks to end where the keyboard starts, and only its own list scrolls.
function fit() {
  const v = window.visualViewport, root = document.documentElement, a = document.activeElement; if (!v) return;
  const r = pageZoom(root.clientWidth, v.width, v.scale); root.style.setProperty('--r', r);
  if (Math.abs(v.scale * r - 1) > .02) { if (!a?.matches?.('.field')) root.style.setProperty('--kb', '0px'); return; }      // pinched in on purpose, so leave it alone
  if (document.scrollingElement.scrollTop || v.offsetTop) window.scrollTo(0, 0);
  const typing = a?.matches?.('.field'), hidden = document.getElementById('shell').offsetHeight - v.height, kb = typing && hidden > 120 ? Math.round(hidden) : 0;
  root.style.setProperty('--kb', `${kb}px`);
  const box = kb && a.closest('.sheet,.step,#view'); if (!box) return;
  const at = a.getBoundingClientRect(), all = box.getBoundingClientRect(), end = Math.min(all.bottom, v.height) - 14, top = Math.max(all.top, box.querySelector('.sheet-head')?.getBoundingClientRect().bottom ?? 0) + 8;
  if (at.bottom > end) box.scrollTop += Math.max(0, Math.min(at.bottom - end, at.top - top)) / (parseFloat(getComputedStyle(box).zoom) || 1);      // a screen made larger scrolls in larger steps
}
const settle = () => { for (const ms of [0, 60, 130, 260, 380]) setTimeout(fit, ms); };       // iOS slides the page for a quarter of a second
async function boot() {
  const version = parseFloat(/Version\/([\d.]+)/.exec(navigator.userAgent)?.[1]);
  if (navigator.standalone && version >= 26 && version < 27.3) document.documentElement.dataset.blur = '';
  fit(); for (const e of ['resize', 'scroll']) window.visualViewport?.addEventListener(e, fit);
  for (const e of ['focusin', 'focusout']) document.addEventListener(e, settle);
  if (version >= 27.3) document.documentElement.dataset.clock = 'auto';   // from 27.3 the clock turns dark over a light page by itself
  document.getElementById('view').addEventListener('scroll', under, { passive: true });
  startSky(document.getElementById('sky'), LAND.day);
  textSize(); try { await load().catch(load); } catch { toast('Your saved things could not be opened. Close the app and try again.'); }
  render(); if (loaded && !app.me.welcomed) welcome();
  navigator.storage?.persist?.().catch(() => {});
  document.addEventListener('visibilitychange', () => { if (document.hidden) return; settle(); textSize(); if (!document.body.classList.contains('in-session')) render(true); });
  updates().catch(() => {});
}
if (typeof document !== 'undefined' && document.getElementById('sky')) boot();
