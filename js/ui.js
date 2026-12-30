// Small DOM helpers. Text always goes in as text, never as HTML.
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(3).filter(k => k != null && k !== false));
  return el;
}
const PATHS = {
  now: 'M12 3v2M4.9 6.9l1.4 1.4M19.1 6.9l-1.4 1.4M2 15h2M20 15h2M7 15a5 5 0 0 1 10 0M3 19h18',
  book: 'M12 6.5C10 5 7 4.6 4 5v13c3-.4 6 0 8 1.5 2-1.5 5-1.9 8-1.5V5c-3-.4-6 0-8 1.5zM12 6.5V19.5',
  me: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.8-4 3.7-6 7.5-6s6.7 2 7.5 6',
  close: 'M6 6l12 12M18 6L6 18', back: 'M14.5 5.5L8 12l6.5 6.5', next: 'M9.5 5.5L16 12l-6.5 6.5',
  person: 'M5 4h4l1.5 4.5L8 10.5a12 12 0 0 0 5.5 5.5l2-2.5L20 15v4a1.5 1.5 0 0 1-1.5 1.5C10.5 20.5 3.5 13.5 3.5 5.5A1.5 1.5 0 0 1 5 4z',
  sound: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11', mute: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5',
  gym: 'M3 10v4M6 7.5v9M18 7.5v9M21 10v4M6 12h12', work: 'M4 8h16v11H4zM9 8V5.5h6V8M4 13h16',
  wave: 'M2.5 12c2-5 4-5 5.5 0s3.5 5 5.5 0 4-5 5.5 0 2 2.5 2.5 2.5', loop: 'M12 12a2 2 0 1 1 2 2c-3.5 0-5.5-2.5-5.5-5S11 4 14 4.5s6 3.5 5.5 8.5-5 7-9 6.5S4 15.5 4 12',
  low: 'M7 17.5h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 10.5a3.5 3.5 0 0 0 1 7zM9 20.5v.5M13 20.5v.5', tired: 'M3 8.5h15v7H3zM21 11v2M6 11v2',
  moon: 'M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z', urge: 'M12 3c1 3.5 5 5.5 5 10.5a5 5 0 0 1-10 0c0-2 1-3 2-4.5 1 1.5 1.5 2 2 2 1-2 .5-5 1-8z',
  focus: 'M12 12h.01M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 2v3M12 19v3M2 12h3M19 12h3', angry: 'M13 3L5 13.5h6L10 21l8.5-11h-6z',
  big: 'M5 21V4M5 5h12l-2.5 3.5L17 12H5', good: 'M12 20s-7.5-4.5-7.5-10A4 4 0 0 1 12 7.5 4 4 0 0 1 19.5 10c0 5.5-7.5 10-7.5 10z',
  play: 'M8 5.5v13l10.5-6.5z', stop: 'M7 7h10v10H7z', mic: 'M12 3.5a2.5 2.5 0 0 0-2.5 2.5v5a2.5 2.5 0 0 0 5 0V6A2.5 2.5 0 0 0 12 3.5zM6 11a6 6 0 0 0 12 0M12 17v3.5', out: 'M9 5H5v14h14v-4M13 5h6v6M19 5l-8.5 8.5', trash: 'M5 7h14M9.5 7V4.5h5V7M7 7l1 13h8l1-13',
};
export function icon(name) {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'icon'); svg.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', PATHS[name] ?? PATHS.now); svg.append(p); return svg;
}
export const link = (url, text, cls = 'link') => h('a', { class: cls, href: url, target: '_blank', rel: 'noopener noreferrer' }, text, icon('out'));

let toastTimer;
export function toast(text) {
  const t = document.getElementById('toast');
  try { t.hidePopover?.(); t.showPopover?.(); } catch { }                        // shown again each time, so it sits above an open sheet
  t.textContent = text; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2800);
}
// A sheet over the screen. Returns a function that closes it.
export function sheet(title, build, { onclose } = {}) {
  const from = document.activeElement;
  const close = () => { if (!dlg.open) return; dlg.close(); };
  const body = h('div', { class: 'sheet-body' });
  const dlg = h('dialog', { class: 'sheet', 'aria-label': title },
    h('header', { class: 'sheet-head' }, h('h2', { tabindex: '-1', autofocus: true }, title), h('button', { class: 'round', 'aria-label': 'Close', onclick: () => close() }, icon('close'))), body);
  dlg.addEventListener('click', e => { if (e.target === dlg && !dlg.querySelector('.field')) close(); });      // a stray tap must not lose what you typed
  dlg.addEventListener('close', () => { dlg.remove(); (from?.isConnected ? from : document.getElementById('view'))?.focus?.({ preventScroll: true }); onclose?.(); });
  body.append(...[build(close)].flat(3).filter(Boolean));
  document.body.append(dlg); dlg.showModal(); dlg.scrollTop = 0;
  return close;
}
export const confirmSheet = (title, text, yes) => new Promise(ok => {
  let answer = false;
  sheet(title, close => [h('p', {}, text), h('button', { class: 'btn danger', onclick: () => { answer = true; close(); } }, yes), h('button', { class: 'btn quiet', onclick: () => close() }, 'Cancel')], { onclose: () => ok(answer) });
});
export const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const shortDate = at => new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
