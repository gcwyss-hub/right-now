import { h, icon, sheet, toast, confirmSheet, shortDate } from './ui.js';
import * as db from './store.js';
import { app, start, saveMe, load, render, theme, showedUp, passesLeft } from './main.js';
import { PLACES, guessPlace } from './person.js';
import { byId } from './protocols.js';
import { setSound, setVoice } from './sound.js';

// Which tools were followed by "better", counted only once there is enough to say.
export function helped(log) {
  const t = {}; for (const l of log) if (l.after) { const x = t[l.tool] ??= { n: 0, up: 0 }; x.n++; if (l.after === 'better') x.up++; }
  return Object.entries(t).filter(([, x]) => x.n >= 2 && x.up).map(([id, x]) => ({ id, ...x })).sort((a, b) => b.up / b.n - a.up / a.n || b.n - a.n).slice(0, 3);
}
const short = t => t.length > 60 ? `${t.slice(0, 60)}...` : t, noteName = f => f.audio ? `Voice note, ${shortDate(f.at)}` : short(f.text);
const drop = async (store, id, what) => { if (await confirmSheet('Delete this?', `“${what}” cannot be brought back.`, 'Delete')) { await db.remove(store, id); await load(); render(true); } };
const TOOL = { pass: 'Rest pass', short: 'Short session, three moves', gym: 'Went to the gym', name: 'Wrote it out' };

export function meScreen() {
  const { me } = app, g = me.goal, month = showedUp(app.log, Date.now() - 30 * 864e5), best = helped(app.log);
  return h('section', { class: 'page' }, h('h1', {}, me.name || 'Me'),
    h('div', { class: 'stats' }, h('div', {}, h('b', {}, String(month)), h('small', {}, `${month === 1 ? 'time' : 'times'} you showed up in 30 days`)), h('div', {}, h('b', {}, String(passesLeft(app.log))), h('small', {}, `${passesLeft(app.log) === 1 ? 'rest pass' : 'rest passes'} left this week`))),
    h('h2', {}, 'My goal'),
    g?.wish ? h('div', { class: 'card' }, h('p', { class: 'mine' }, g.wish), h('dl', {}, [['Because', g.why], ['Gets in the way', g.obstacle], ['Then I will', g.plan]].filter(x => x[1]).map(([a, b]) => [h('dt', {}, a), h('dd', {}, b)])), h('button', { class: 'btn quiet', onclick: () => start('goal') }, 'Change it')) : h('button', { class: 'btn', onclick: () => start('goal') }, 'Set a goal'),
    h('h2', {}, 'From me, on a good day'), h('p', { class: 'note' }, 'Plays when you want to skip or quit.'),
    app.future.map(f => h('div', { class: 'row' }, h('span', { class: 'row-main' }, f.audio ? h('button', { class: 'play', onclick: e => listen(f, e.currentTarget) }, icon('play'), `Voice note, ${f.secs ?? '?'} s`) : h('span', { class: 'clip' }, f.text), h('small', {}, shortDate(f.at))), h('button', { class: 'round', 'aria-label': `Delete: ${noteName(f)}`, onclick: () => drop('future', f.id, noteName(f)) }, icon('trash')))),
    h('button', { class: 'btn quiet', onclick: () => start('good') }, 'Add one'),
    h('h2', {}, 'Proof'), app.proof.length ? app.proof.slice(0, 40).map(p => h('div', { class: 'row' }, h('span', { class: 'row-main' }, h('span', { class: 'clip' }, p.text), h('small', {}, shortDate(p.at))), h('button', { class: 'round', 'aria-label': `Delete: ${short(p.text)}`, onclick: () => drop('proof', p.id, short(p.text)) }, icon('trash')))) : h('p', { class: 'empty' }, 'Things you did when you did not feel like it will collect here.'),
    best.length > 0 && [h('h2', {}, 'What helps you'), best.map(b => h('div', { class: 'row' }, h('span', { class: 'row-main' }, byId(b.id)?.title ?? TOOL[b.id] ?? b.id), h('small', {}, `better ${b.up} of ${b.n}`)))],
    h('h2', {}, 'Settings'), settings());
}
let playing;
function listen(f, button) {
  if (playing) { playing.stop(); return; }
  const url = URL.createObjectURL(new Blob([f.audio], { type: f.type })), a = new Audio(url), was = [...button.childNodes];
  const stop = () => { a.pause(); URL.revokeObjectURL(url); button.replaceChildren(...was); playing = null; };
  playing = { stop }; a.onended = stop; a.onerror = () => { stop(); toast('This recording will not play here.'); }; button.replaceChildren(icon('stop'), 'Stop'); a.play().catch(() => stop());
}
const toggle = (label, hint, on, fn) => h('label', { class: 'set' }, h('span', {}, label, hint && h('small', {}, hint)), h('input', { type: 'checkbox', role: 'switch', ...(on && { checked: true }), onchange: e => fn(e.target.checked) }));
const choose = (label, options, value, fn) => h('label', { class: 'set' }, h('span', {}, label), h('select', { onchange: e => fn(e.target.value) }, options.map(([v, t]) => h('option', { value: v, ...(v === value && { selected: true }) }, t))));
function settings() {
  const { me } = app;
  const contact = () => sheet('Your person', close => {
    const name = h('input', { class: 'field', placeholder: 'Name', value: me.contact?.name ?? '', 'aria-label': 'Name' }), phone = h('input', { class: 'field', type: 'tel', placeholder: 'Phone number', value: me.contact?.phone ?? '', 'aria-label': 'Phone number' });
    return [h('p', {}, 'Someone you would call on a bad day. Shown under "Need a person?".'), name, phone, h('button', { class: 'btn', onclick: async () => { if (name.value.trim() && !phone.value.trim()) { toast('Add a phone number too.'); phone.focus({ preventScroll: true }); return; } await saveMe({ contact: phone.value.trim() ? { name: name.value.trim(), phone: phone.value.trim() } : null }); close(); render(true); } }, 'Save')];
  });
  const rename = () => sheet('Your name', close => { const box = h('input', { class: 'field', value: me.name ?? '', maxlength: 30, 'aria-label': 'Your name' }); return [box, h('button', { class: 'btn', onclick: async () => { await saveMe({ name: box.value.trim() }); close(); render(true); } }, 'Save')]; });
  return h('div', { class: 'settings' },
    h('button', { class: 'set', onclick: rename }, h('span', {}, 'Name'), h('small', {}, me.name || 'Not set')),
    h('button', { class: 'set', onclick: contact }, h('span', {}, 'Your person'), h('small', {}, me.contact?.name || me.contact?.phone || 'Add someone')),
    choose('Country for help lines', Object.entries(PLACES).map(([k, v]) => [k, v.name]), me.place ?? guessPlace(), v => saveMe({ place: v })),
    toggle('Sound', 'Breathing and guided rest play even on silent, and pause your music', me.sound !== false, v => { setSound(v); saveMe({ sound: v }); }),
    toggle('Voice', 'Speaks the guided steps and your first breaths', me.voice !== false, v => { setVoice(v); saveMe({ voice: v }); }),
    choose('Look', [['auto', 'By time of day'], ['day', 'Day'], ['night', 'Night']], me.look ?? 'auto', async v => { await saveMe({ look: v }); theme(); }),
    me.health && h('button', { class: 'set', onclick: async () => { await saveMe({ health: null }); toast('It will ask again next time.'); render(true); } }, h('span', {}, 'Health check'), h('small', {}, 'Answer again')),
    h('button', { class: 'set', onclick: backup }, h('span', {}, 'Back up', h('small', {}, 'Saves a file with everything, voice notes too'))),
    h('button', { class: 'set', onclick: restore }, h('span', {}, 'Restore a backup')),
    h('button', { class: 'set red', onclick: async () => { if (await confirmSheet('Delete everything?', 'Your goal, proof, voice notes and settings will be gone from this phone. This cannot be undone.', 'Delete everything')) { await db.eraseAll(); await load(); render(); toast('All gone.'); } } }, h('span', {}, 'Delete everything')),
    h('p', { class: 'note' }, 'Everything stays on this phone. Deleting the app deletes it, so make a backup now and then.'));
}
async function backup() {
  try {
    const name = `right-now-${new Date().toISOString().slice(0, 10)}.json`, file = new File([JSON.stringify(await db.exportAll())], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; }
    const url = URL.createObjectURL(file), a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 6e4);
  } catch (e) { if (e.name !== 'AbortError') toast('The backup could not be made.'); }
}
function restore() {
  const pick = h('input', { type: 'file', accept: '.json,application/json' });
  pick.onchange = async () => {
    const f = pick.files[0]; if (!f) return;
    try { const b = db.checkBackup(JSON.parse(await f.text())); if (!await confirmSheet('Replace what is here?', `The backup from ${shortDate(b.savedAt)} takes the place of what is on this phone.`, 'Replace')) return; await db.importAll(b); await load(); render(); toast('Restored.'); }
    catch (e) { toast(e instanceof SyntaxError ? 'That file could not be read.' : e.message); }
  };
  pick.click();
}
