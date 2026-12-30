import { h, icon, sheet, toast } from './ui.js';
import { app, start, saveMe, render, showedUp, hardDays, weekStart } from './main.js';
import { MOMENTS } from './flows.js';
import { personSheet, guessPlace } from './person.js';

const hello = () => { const t = new Date().getHours(); return t < 5 ? 'Still up' : t < 12 ? 'Good morning' : t < 18 ? 'Good afternoon' : 'Good evening'; };
// Your own words, not a stock quote: the reason, then proof, a different one each day.
function line() {
  const day = Math.floor(Date.now() / 864e5), mine = [app.me.goal?.why, ...app.proof.filter(p => !p.auto && !p.private).slice(0, 6).map(p => p.text.split('\n')[0])].filter(Boolean);
  return mine.length ? mine[day % mine.length] : null;
}
export function nowScreen() {
  const { me } = app, g = me.goal, week = showedUp(app.log, weekStart()), text = line();
  // The next workout can be days away, so it stays for a week. A small step is for today or tomorrow.
  const card = (key, label, hours) => me[key]?.text && Date.now() - me[key].at < hours * 36e5 && h('div', { class: 'card next' }, h('div', {}, h('small', {}, label), h('p', {}, me[key].text)), h('button', { class: 'btn small', 'aria-label': `Done: ${label}`, onclick: async () => { await saveMe({ [key]: null }); toast('Nice.'); render(true); } }, 'Done'));
  return [
    h('section', { class: 'top' },
      h('div', { class: 'top-row' }, h('p', { class: 'hello' }, `${hello()}${me.name ? `, ${me.name}` : ''}`), h('button', { class: 'pill', onclick: () => personSheet(me) }, icon('person'), 'Need a person?')),
      h('div', { class: 'top-words' }, h('p', { class: `words${text && text.length > 90 ? ' long' : ''}` }, text ?? 'You opened this. That is already a start.'),
        h('button', { class: 'pill', onclick: () => start(g?.wish ? 'daily' : 'goal') }, icon('now'), 'Manifest it'))),
    h('section', { class: 'ground' },
      hardDays(app.log) >= 8 && h('div', { class: 'card warm' }, h('p', {}, 'The last two weeks have been heavy. That is a good reason to talk to a doctor or someone you trust.'), h('button', { class: 'btn small', onclick: () => personSheet(me) }, 'Show me who')),
      card('next', 'Next up', 36), card('workout', 'Next workout', 7 * 24),
      h('h1', {}, 'What’s going on right now?'),
      h('div', { class: 'moments' }, MOMENTS.map(m => h('button', { class: `moment ${m.wide ? 'wide' : ''} m-${m.id}`, onclick: () => start(m.id) }, icon(m.icon), h('span', {}, m.label)))),
      h('button', { class: 'goal', onclick: () => start(g?.wish ? 'daily' : 'goal') }, h('small', {}, g?.wish ? 'Manifest it, two minutes' : 'Manifest it'), h('b', {}, g?.wish ?? 'What are you working toward?'), h('span', {}, g?.wish ? 'See it, plan for what gets in the way, take one step.' : 'Set your goal, see it clearly, and take the first step today.')),
      week > 0 && h('p', { class: 'week' }, `You showed up ${week} ${week === 1 ? 'time' : 'times'} this week.`)),
  ];
}
export function welcome() {
  let name = '';
  sheet('Welcome', close => {
    const box = h('input', { class: 'field', placeholder: 'Your first name', autocomplete: 'given-name', maxlength: 30, 'aria-label': 'Your first name', oninput: e => { name = e.target.value.trim(); } });
    return [h('p', {}, 'Tap how you feel and it starts something that helps. No account. Everything you write stays on this phone.'), box,
      h('p', { class: 'note' }, 'This is self-help, not medical care. It is unofficial, and Andrew Huberman did not make or endorse it.'),
      h('button', { class: 'btn', onclick: () => close() }, 'Start')];
  }, { onclose: async () => { await saveMe({ welcomed: true, ...(name && { name }), place: app.me.place ?? guessPlace() }).catch(() => {}); render(); } });
}
