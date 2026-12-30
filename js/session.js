// Plays a flow. A flow is a plain async function that asks for one screen at a time: `const a = await ui.ask(...)`.
// Every answer is kept, so Back simply runs the flow again with the last answer left out.
import { h, icon, mmss } from './ui.js';
import { setSky, breath, drift } from './sky.js';
import { wakeSound, restSound, soundFor, notePlayer, voiceOn, breathSound, guideSound, chime, soundOn, setSound } from './sound.js';
import { personSheet } from './person.js';

const BACK = Symbol('back'), CLOSE = Symbol('close');
export const PATTERNS = {                                                       // kind, seconds, words
  sigh: [['in', 2.4, 'In through the nose'], ['sip', 1.1, 'One more sip'], ['out', 6.5, 'Long, slow out through the mouth']],
  long: [['in', 4, 'Breathe in'], ['out', 8, 'Breathe out slowly']],
  easy: [['in', 4, 'Breathe in'], ['out', 6, 'Breathe out']],
  box: n => [['in', n, 'Breathe in'], ['hold', n, 'Hold'], ['out', n, 'Breathe out'], ['rest', n, 'Hold']],
  fast: [['in', 1.5, 'Deep in'], ['out', 1.3, 'Let it go']],
};
// Where the lungs are (0 empty, 1 full) and which part we are in, `at` seconds into the pattern.
export function lungs(pattern, at) {
  const total = pattern.reduce((n, p) => n + p[1], 0); let t = at % total, level = 0;
  for (let i = 0; i < pattern.length; i++) {
    const [kind, secs] = pattern[i], ease = x => .5 - Math.cos(Math.PI * Math.min(1, x)) / 2;
    const next = kind === 'in' ? (pattern[i + 1]?.[0] === 'sip' ? .78 : 1) : kind === 'sip' ? 1 : kind === 'out' ? 0 : level;
    if (t < secs) return { i, kind, left: secs - t, level: level + (next - level) * ease(t / secs), round: Math.floor(at / total) };
    t -= secs; level = next;
  }
  return { i: 0, kind: 'in', left: pattern[0][1], level: 0, round: 0 };
}

let busy = false;
export async function run(flow, ctx, { save, onend } = {}) {
  if (busy) return; busy = true;
  const stage = document.getElementById('stage'), shell = document.getElementById('shell'), runId = `${Date.now().toString(36)}`;
  const answers = []; let cursor = 0, saves = 0, stop = () => {}, reject = () => {}, lock, wanted = false, again, made = null;
  const body = h('div', { class: 'step', role: 'group', tabindex: '-1' });
  const backBtn = h('button', { class: 'round', 'aria-label': 'Back', onclick: () => { again = answers.pop(); reject(BACK); } }, icon('back'));
  let mic = false;                                                              // while recording, nothing else may take over the sound
  const sndBtn = h('button', { class: 'round', onclick: () => { setSound(!soundOn()); if (!mic) wakeSound(); paintSound(); ctx.onsound?.(soundOn()); } });
  const paintSound = () => { sndBtn.replaceChildren(icon(soundOn() ? 'sound' : 'mute')); sndBtn.setAttribute('aria-label', soundOn() ? 'Turn sound off' : 'Turn sound on'); };
  paintSound();
  stage.replaceChildren(h('header', { class: 'stage-head' },
    h('button', { class: 'round', 'aria-label': 'Close', onclick: () => reject(CLOSE) }, icon('close')), backBtn, h('span', { class: 'grow' }), sndBtn,
    h('button', { class: 'pill', onclick: () => personSheet(ctx.me) }, icon('person'), 'Need a person?')), body);
  stage.hidden = false; shell.inert = true; document.body.classList.add('in-session'); setSky({ mode: 'session' });
  let woke = false;
  // The screen stays lit only while something is running, so a question never keeps the phone on all night.
  const awake = async () => {
    if (!wanted || lock || document.hidden) return;
    try { const l = await navigator.wakeLock?.request('screen'); if (!l) return; if (!wanted || lock) { l.release().catch(() => {}); return; } lock = l; l.addEventListener?.('release', () => { if (lock === l) lock = null; }); } catch { }
  };
  const stayLit = v => { wanted = v; if (v) awake(); else { lock?.release().catch(() => {}); lock = null; } };
  // Saves what there is so far, because iOS can close the app at any time while it is out of sight.
  const pending = new Map(), early = new Map(), touched = new Set(); let changes = {}, result = null;
  // Going back can change the path, so these were saved early but no longer belong.
  const stale = () => [...early.values()].filter(([store, id]) => pending.get(id)?.[0] !== store);
  const ours = ([store, , auto]) => store === 'log' || auto;                    // written by the app, not by you
  const saveNow = async () => {
    // What the app wrote, like a used rest pass or a health answer, is taken back at once. Your own words wait until the end.
    const gone = stale().filter(ours), undo = Object.fromEntries([...touched].filter(k => /^health/.test(k) && !(k in changes)).map(k => [k, ctx.me?.[k] ?? null]));
    if (!pending.size && !Object.keys(changes).length && !gone.length && !Object.keys(undo).length) return true;
    for (const [id, [store, v]] of pending) early.set(`${store} ${id}`, [store, id, v.auto]); for (const k in changes) touched.add(k);
    return await save?.({ rows: [...pending.values()], changes: { ...undo, ...changes }, gone: gone.map(g => g.slice(0, 2)) }) !== false;
  };
  const seen = () => { if (document.hidden) saveNow(); else awake(); };
  document.addEventListener('visibilitychange', seen);

  // Shows one screen and waits for its answer. Timers stop as soon as the screen changes.
  const step = (draw, kind = 'ambient') => {
    if (cursor < answers.length) return Promise.resolve(answers[cursor++]);
    return new Promise((ok, no) => {
      stop(); let clean = () => {};
      reject = why => { clean(); no(why); };
      const done = v => { clean(); clean = () => {}; answers.push(v); cursor++; ok(v); };
      backBtn.hidden = !answers.length; body.className = 'step';
      soundFor(kind); if (!woke) { woke = true; wakeSound(); } drift();      // the kind comes first: iOS decides then whether silent mode mutes it
      const drawn = draw(done, fn => { clean = fn; }); again = undefined; stop = () => clean();
      body.replaceChildren(...[drawn].flat(3).filter(Boolean)); body.scrollTop = 0;
      const title = body.querySelector('h1,h2,.cue') ?? body; title.tabIndex = -1; title.focus({ preventScroll: true });      // a new element each time, so VoiceOver reads it
    });
  };
  // Calls `each(seconds since start)` about 60 times a second. Uses the real clock, because the other one stops while a phone is locked.
  const ticker = (each, on) => {
    let id, from = Date.now(), held = 0;
    const loop = () => { id = requestAnimationFrame(loop); if (!held) each((Date.now() - from) / 1000); };
    stayLit(true); loop(); on(() => { cancelAnimationFrame(id); stayLit(false); });
    return () => { if (held) { from += Date.now() - held; held = 0; } else held = Date.now(); stayLit(!held); return !!held; };
  };
  const btn = (text, fn, cls = '') => h('button', { class: `btn ${cls}`, onclick: () => { wakeSound(); fn(); } }, text);

  const ui = {
    ask: (title, options, { text, mine } = {}) => step(done => [h('h1', {}, title), text && h('p', { class: 'lead' }, text), mine && h('p', { class: 'mine' }, mine),
      h('div', { class: 'choices' }, options.filter(Boolean).map(o => h('button', { class: `choice ${o.cls ?? ''}`, onclick: () => { wakeSound(); done(o.id); } }, h('b', {}, o.label), o.hint && h('span', {}, o.hint))))]),
    say: (title, text, button = 'Next', { mine, note } = {}) => step(done => [h('h1', {}, title), [text].flat().filter(Boolean).map(t => h('p', { class: 'lead' }, t)), mine && h('p', { class: 'mine' }, mine), note && h('p', { class: 'note' }, note), btn(button, () => done(true))]),
    steps: (title, list, button = 'Done', { note } = {}) => step(done => [h('h1', {}, title), h('ol', { class: 'howto' }, list.map(t => h('li', {}, t))), note && h('p', { class: 'note' }, note), btn(button, () => done(true))]),
    write: (title, { text, placeholder, value = '', long, optional, button = 'Next' } = {}) => step(done => {
      const box = h(long ? 'textarea' : 'input', { class: 'field', placeholder, value: typeof again === 'string' ? again : value, rows: long ? 5 : null, maxlength: long ? 2000 : 200, 'aria-label': title, autocomplete: 'off', enterkeyhint: long ? null : 'done' });
      const tip = h('p', { class: 'tip', role: 'alert' });
      const go = () => { const v = box.value.trim(); if (!v && !optional) { tip.textContent = 'Write a few words first.'; box.setAttribute('aria-invalid', 'true'); box.classList.add('need'); box.focus({ preventScroll: true }); return; } box.blur(); done(v); };
      if (!long) box.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
      return [h('h1', {}, title), text && h('p', { class: 'lead' }, text), box, tip, btn(button, go), optional && btn('Skip', () => done(''), 'quiet')];
    }),
    rate: (title, low, high) => step(done => [h('h1', {}, title), h('div', { class: 'rate' }, Array.from({ length: 11 }, (_, i) => h('button', { onclick: () => done(i), 'aria-label': `${i} out of 10` }, String(i)))), h('p', { class: 'ends' }, h('span', {}, low), h('span', {}, high))]),
    breathe: ({ title, pattern, seconds, after }) => step((done, on) => {
      body.classList.add('low'); let part = -1, was = -1;
      const word = h('p', { class: 'cue', 'aria-live': 'assertive' }), count = h('p', { class: 'count', 'aria-hidden': 'true' }), left = h('span', {});
      const total = pattern.reduce((n, p) => n + p[1], 0), end = Math.ceil(seconds / total) * total;      // always finish on a full breath out
      const lead = 3, sound = breathSound(pattern, end); word.textContent = 'Get comfortable';
      ticker(t => {
        if (t < lead + end) sound.keep(t - lead);
        if (t < lead) { count.textContent = String(Math.ceil(lead - t)); drift(0); return; }
        const at = t - lead; if (at >= end) { done(true); return; }
        const now = lungs(pattern, at); breath(now.level); count.textContent = String(Math.ceil(now.left)); left.textContent = mmss(Math.ceil(end - at));
        if (now.i !== part || now.round !== was) { part = now.i; was = now.round; word.textContent = pattern[part][2]; }
      }, stopTick => on(() => { stopTick(); sound.stop(); }));
      return [title && h('h2', { class: 'small-title' }, title), word, count, h('p', { class: 'left' }, left), btn(after ?? 'That is enough', () => done(false), 'glass'),
        h('p', { class: 'safe' }, 'Sit or lie down. Never in water or while driving. Stop if you feel dizzy.')];
    }, 'playback'),
    // Lines that appear one after another, spoken aloud when the voice is on. Each is [seconds, words].
    guide: ({ title, lines, dark, bell = 1, button = 'Finish early' }) => step((done, on) => {
      body.classList.add('low'); if (dark) body.classList.add('dark'); let at = -1; const total = lines.reduce((n, l) => n + l[0], 0);
      const word = h('p', { class: 'cue long' }), left = h('span', {}); const marks = [], sound = guideSound(lines, bell); lines.reduce((n, l) => { marks.push(n); return n + l[0]; }, 0);
      ticker(t => {
        if (t >= total) { done(true); return; }
        sound.keep(t);
        drift(.55 + .4 * Math.sin(t * Math.PI / 5)); left.textContent = mmss(Math.ceil(total - t));
        const i = marks.findLastIndex(m => t >= m); if (i !== at) { at = i; word.setAttribute('aria-live', voiceOn() ? 'off' : 'polite'); word.textContent = lines[i][1]; }
      }, stopTick => on(() => { stopTick(); sound.stop(); }));
      return [title && h('h2', { class: 'small-title' }, title), word, h('p', { class: 'left' }, left), btn(button, () => done(false), 'glass')];
    }, 'playback'),
    timer: ({ title, text, seconds, mine, button = 'I am done' }) => step((done, on) => {
      const big = h('p', { class: 'big-time', role: 'timer' }); let hold;
      const pause = h('button', { class: 'btn quiet', onclick: () => { pause.textContent = hold() ? 'Carry on' : 'Pause'; } }, 'Pause');
      hold = ticker(t => { if (t >= seconds) { chime(); done(true); return; } big.textContent = mmss(Math.ceil(seconds - t)); drift(.4 * t / seconds - .85); }, on);
      return [h('h1', {}, title), text && h('p', { class: 'lead' }, text), mine && h('p', { class: 'mine' }, mine), big, btn(button, () => done(false)), pause];
    }),
    // Plays or shows something you saved for yourself on a good day.
    future: note => step((done, on) => {
      let player;
      if (note.audio) { const url = URL.createObjectURL(new Blob([note.audio], { type: note.type })); player = notePlayer(); player.src = url; if (soundOn()) player.play().catch(() => {}); on(() => { player.pause(); player.removeAttribute('src'); URL.revokeObjectURL(url); }); }
      return [h('h1', {}, 'From you, on a good day'), note.text && h('p', { class: 'mine big' }, note.text), player, btn('Next', () => done(true))];
    }, note.audio ? 'playback' : 'ambient'),
    flip: () => step(done => { const heads = ctx.seed < .5; return [h('p', { class: `coin ${heads ? 'heads' : 'tails'}`, 'aria-hidden': 'true' }, heads ? 'With' : 'Without'), h('h1', {}, heads ? 'Bring it along' : 'Go without it this time'), h('p', { class: 'lead' }, heads ? 'Music, podcast, whatever you picked. Enjoy it.' : 'Just you and the session. Next time might go the other way.'), btn('Go', () => done(heads))]; }),
    // `why` picks what the sheet says first: 'danger' for someone being hurt, 'drugs' for stopping safely, nothing for everyone else.
    person: why => step(done => {
      const show = () => personSheet(ctx.me, why); queueMicrotask(show);
      return [h('h1', {}, why === 'danger' ? 'Get some distance first' : 'Talk to a person first'), h('p', { class: 'lead' }, why === 'danger' ? 'Move away from them if you can. Then call. You do not have to handle this alone.' : 'You do not have to sort this out alone, and an app is not enough for it. Reach someone now.'), btn('Show the numbers', show), btn(why === 'drugs' ? 'Done' : 'I am safe right now', () => done(true), 'quiet')];
    }),
    medical: () => step(done => { queueMicrotask(() => personSheet(ctx.me, 'medical')); return [h('h1', {}, 'Stop here'), h('p', { class: 'lead' }, 'Chest pain, fainting or trouble breathing needs medical help now.'), btn('Show the number', () => personSheet(ctx.me, 'medical')), btn('Close', () => done(true), 'quiet')]; }),
    record: () => step((done, on) => {
      let rec, stream, id, chunks = [], from, gone = false; const time = h('p', { class: 'big-time' }, '0:00'), help = h('p', { class: 'lead' }, 'Talk to yourself like a friend would. Up to a minute.');
      const free = () => { mic = false; clearInterval(id); if (rec?.state === 'recording') { rec.onstop = null; rec.stop(); } stream?.getTracks().forEach(t => t.stop()); stayLit(false); }; on(() => { gone = true; free(); });
      // Not a normal button: switching the sound on here would take the microphone away.
      const main = h('button', { class: 'btn', onclick: async () => {
        if (rec?.state === 'recording') { rec.stop(); return; }
        try {
          mic = true; restSound(true); main.disabled = true; stream = await navigator.mediaDevices.getUserMedia({ audio: true }); if (gone) { free(); return; } rec = new MediaRecorder(stream); chunks = [];
          rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
          rec.onstop = async () => { clearInterval(id); stream.getTracks().forEach(t => t.stop()); const blob = new Blob(chunks, { type: rec.mimeType }); if (blob.size) done(made = { audio: await blob.arrayBuffer(), type: rec.mimeType, secs: Math.round((Date.now() - from) / 1000) }); };
          rec.start(); from = Date.now(); stayLit(true); main.textContent = 'Stop and save'; id = setInterval(() => { const s = (Date.now() - from) / 1000; time.textContent = mmss(s); if (s >= 60) rec.stop(); }, 200);
        } catch { mic = false; stream?.getTracks().forEach(t => t.stop()); help.textContent = 'The microphone is not available. Allow it in Settings, or go back and write it instead.'; } finally { main.disabled = false; }
      } }, made ? 'Record a new one' : 'Start recording'), kept = made;
      return [h('h1', {}, 'For a harder day'), help, time, main, btn(kept ? 'Keep the one I made' : 'Skip', () => done(kept), 'quiet')];
    }),
    dark: v => { setSky({ dim: v }); document.body.classList.toggle('night', v > .3); },
    // Kept with an id made from its place in the flow, so going back and forward again replaces it instead of doubling it.
    keep: (store, value) => { const id = `${runId}-${saves++}`; pending.set(id, [store, Object.assign(value, { id, at: Date.now() })]); },
    set: patch => Object.assign(changes, patch), saveNow,
  };
  try {
    for (;;) {
      cursor = 0; saves = 0; pending.clear(); changes = {}; ui.dark(0);
      try { result = await flow(ui, ctx); break; } catch (e) { if (e === BACK) continue; if (e === CLOSE) break; throw e; }
    }
    for (const k of touched) if (!(k in changes)) changes[k] = ctx.me?.[k] ?? null;
    // Closing in the middle never deletes your own words. Finishing a different way does.
    await save?.({ rows: [...pending.values()], changes, gone: stale().filter(x => result || ours(x)).map(g => g.slice(0, 2)), result });
  } finally {
    stop(); stayLit(false); document.removeEventListener('visibilitychange', seen); restSound();
    stage.hidden = true; stage.replaceChildren(); shell.inert = false; document.body.classList.remove('in-session', 'night'); setSky({ mode: 'home', dim: 0 }); busy = false;
    onend?.(result);
  }
}
