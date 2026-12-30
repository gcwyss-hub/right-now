import { h, icon, sheet, link, toast, confirmSheet } from './ui.js';
import * as db from './store.js';
import { app, start, startPlain, load, render } from './main.js';
import { PROTOCOLS, GROUPS, LEVELS, THANKS, isHis, found } from './protocols.js';

let group = 'All', find = '', only = false;
const matches = p => (group === 'All' || p.group === group) && (!only || isHis(p)) && found(p, find);
const mins = n => n >= 60 ? `${n / 60 === 1.5 ? '1½' : n / 60} h` : `${n} min`;

export function libraryScreen() {
  const list = h('div', { class: 'list' });
  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Topic' }, ['All', ...GROUPS].map(g => h('button', { onclick: () => { group = g; paint(); } }, g))), count = h('p', { class: 'note', role: 'status' });
  const paint = () => {
    for (const b of chips.children) b.setAttribute('aria-pressed', String(b.textContent === group));
    const hits = PROTOCOLS.filter(matches); count.textContent = `${hits.length} ${hits.length === 1 ? 'protocol' : 'protocols'}`;
    list.replaceChildren(...hits.map(p => h('button', { class: 'row', onclick: () => open(p) }, h('span', { class: 'row-main' }, h('b', {}, p.title), h('small', {}, p.by)), h('span', { class: 'min' }, mins(p.min)))),
      ...(hits.length ? [] : [h('p', { class: 'empty' }, 'Nothing matches. Try another word or topic.')]));
  };
  paint();
  return h('section', { class: 'page' },
    h('h1', {}, 'Protocols'),
    h('button', { class: 'credit', onclick: thanks }, h('span', {}, h('b', {}, 'With thanks to Andrew Huberman'), h('small', {}, 'Based on his free public teaching. See the sources and his book.')), icon('next')),
    h('input', { class: 'field', type: 'search', placeholder: 'Search, like sleep or cold', value: find, 'aria-label': 'Search protocols', oninput: e => { find = e.target.value.trim(); paint(); } }),
    chips, h('label', { class: 'check' }, h('input', { type: 'checkbox', ...(only && { checked: true }), onchange: e => { only = e.target.checked; paint(); } }), 'Only Huberman and his guests'), count, list, notes());
}
function open(p) {
  sheet(p.title, close => [
    h('p', { class: 'by' }, 'From ', h('b', {}, p.by.replace(/^(Research|Studies|Common)/, x => x.toLowerCase()))),
    h('p', { class: 'tags' }, h('span', { class: `level ${p.level}` }, LEVELS[p.level]), h('span', {}, mins(p.min)), h('span', {}, p.group)),
    h('ol', { class: 'howto' }, p.how.map(t => h('li', {}, t))),
    h('h3', {}, 'Why it might help'), h('p', {}, p.why), h('h3', {}, 'Good to know'), h('p', {}, p.care),
    h('h3', {}, 'Go to the source'), h('p', { class: 'links' }, p.src.map(([t, u]) => link(u, t))),
    h('button', { class: 'btn stick', onclick: () => { close(); p.play ? start(p.play, 'library') : startPlain(p); } }, icon('play'), p.play ? 'Start' : 'Go through it')]);
}
export function thanks() {
  sheet('Sources and thanks', () => [
    h('p', {}, 'Andrew Huberman is a neuroscientist at Stanford who shares tools like these for free on the Huberman Lab podcast. Most of this library started with him or his guests.'),
    h('p', {}, h('b', {}, 'His book, Protocols: '), `an operating manual for the human body, out since September 2026. It covers ${THANKS.topics}. This app does not contain the book. If these help you, buy it or borrow it.`),
    h('p', { class: 'links' }, link(THANKS.book, 'His book'), link(THANKS.site, 'Huberman Lab')),
    h('h3', {}, 'The four talks this began with'), h('p', { class: 'links' }, THANKS.videos.map(([t, u]) => link(u, t))),
    h('h3', {}, 'How it was made'), h('p', {}, 'Every method is explained in this app’s own words and checked against studies where there are any. Where the evidence is thin, the label says so. Tools from other researchers carry their names.'),
    h('p', { class: 'note' }, 'Unofficial. Not made, checked or endorsed by Andrew Huberman, Huberman Lab or Scicomm Media. Not medical advice. Supplements are left out on purpose. The spoken voice is computer-made (Kokoro). It is not Andrew or a real person.')]);
}
// A private place for your own notes from your own copy of the book.
function notes() {
  const edit = n => sheet(n ? 'Your note' : 'New note', close => {
    const page = h('input', { class: 'field', placeholder: 'Page or chapter', value: n?.page ?? '', maxlength: 60, 'aria-label': 'Page or chapter' }), text = h('textarea', { class: 'field', rows: 6, placeholder: 'What do you want to remember, in your own words?', value: n?.text ?? '', maxlength: 2000, 'aria-label': 'Note' });
    return [page, text, h('button', { class: 'btn', onclick: async () => { if (!text.value.trim()) { toast('Write a few words first.'); text.focus({ preventScroll: true }); return; } try { await db.put('notes', { id: n?.id ?? `n${Date.now().toString(36)}`, at: n?.at ?? Date.now(), page: page.value.trim(), text: text.value.trim() }); await load(); close(); render(true); } catch { toast('That could not be saved.'); } } }, 'Save'),
      n && h('button', { class: 'btn quiet', onclick: async () => { if (!await confirmSheet('Delete this note?', 'It cannot be brought back.', 'Delete')) return; await db.remove('notes', n.id); await load(); close(); render(true); } }, 'Delete')];
  });
  return h('div', { class: 'notes' }, h('h2', {}, 'My book notes'), h('p', { class: 'note' }, 'Reading Protocols? Keep your own takeaways here.'),
    app.notes.sort((a, b) => b.at - a.at).map(n => h('button', { class: 'row', onclick: () => edit(n) }, h('span', { class: 'row-main' }, h('span', { class: 'clip' }, n.text), n.page && h('small', {}, n.page)))), h('button', { class: 'btn quiet', onclick: () => edit() }, 'Add a note'));
}
