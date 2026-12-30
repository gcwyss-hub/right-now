// Runs every flow thousands of times with random answers, and checks that each path ends, in words a person can read.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.matchMedia = () => ({ matches: false });
const { FLOWS, MOMENTS, wrap, plain } = await import('../js/flows.js');
const { PROTOCOLS, GROUPS, LEVELS, byId, found, ALSO } = await import('../js/protocols.js');
const { lungs, PATTERNS } = await import('../js/session.js'), { VOICE, VOICE_AT } = await import('../js/voice.js'), { readFileSync } = await import('node:fs'), { createHash } = await import('node:crypto');
const lines = new Set();

const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function fake(rand, trail, force = {}) {
  const say = (...t) => { for (const x of t.flat(3)) if (x != null) { assert.equal(typeof x, 'string'); assert.ok(x.trim()); assert.doesNotMatch(x, /undefined|null|NaN|\[object|—/, x); trail.push(x); } };
  let steps = 0; const rows = [], changes = {}; const tick = () => assert.ok(++steps < 80, 'the flow never ends: ' + trail.slice(-6).join(' > '));
  return { rows, changes, dark() {}, saveNow: async () => true, set: p => Object.assign(changes, p), keep: (s, v) => { rows.push([s, v]); if (v.text != null) say(v.text); },
    ask: async (t, o, x = {}) => { tick(); o = o.filter(Boolean); say(t, x.text, o.map(a => [a.label, a.hint])); assert.ok(o.length > 1); assert.equal(new Set(o.map(a => a.id)).size, o.length); const id = force[t] ?? o[Math.floor(rand() * o.length)].id; trail.push('= ' + id); return id; },
    say: async (t, x, b, m = {}) => { tick(); say(t, x, b, m.mine || null, m.note || null); return true; }, steps: async (t, l, b, m = {}) => { tick(); say(t, l, b, m.note || null); return true; },
    write: async (t, o = {}) => { tick(); say(t, o.text, o.placeholder); return o.optional && rand() < .4 ? '' : 'I scroll. Too much\nsecond line'; }, rate: async (t, a, b) => { tick(); say(t, a, b); return Math.floor(rand() * 11); },
    breathe: async o => { tick(); assert.ok(o.seconds > 0 && o.pattern.length); trail.push('breathe ' + o.pattern.map(p => p[0]).join('')); return true; }, guide: async o => { tick(); assert.ok(o.lines.every(l => l[0] > 0)); for (const l of o.lines) lines.add(l[1]); say(o.lines.map(l => l[1])); return true; },
    timer: async o => { tick(); assert.ok(o.seconds > 0); say(o.title, o.text, o.button, o.mine || null); return rand() < .5; }, future: async () => { tick(); trail.push('future'); }, flip: async () => tick(), record: async () => rand() < .5 ? { audio: new ArrayBuffer(4), type: 'audio/mp4', secs: 3 } : null,
    person: async why => { tick(); assert.ok([undefined, 'danger', 'drugs'].includes(why)); trail.push(why ? `PERSON ${why}` : 'PERSON'); }, medical: async () => { tick(); trail.push('MEDICAL'); } };
}
const ctx = (rand, extra = {}) => ({ me: rand() < .5 ? {} : { name: 'Sam', health: rand() < .5 ? 'ok' : 'no', goal: { wish: 'A shop', why: 'My parents', obstacle: 'I scroll when behind.', plan: 'I will put the phone away.' } }, proofs: rand() < .5 ? [] : [{ text: 'Ran in the rain' }], futures: rand() < .5 ? [] : [{ text: 'Go' }], passes: Math.floor(rand() * 3), seed: rand(), now: 1, ...extra });

test('every path in every flow ends and reads properly', async () => {
  for (const id of Object.keys(FLOWS)) for (let i = 1; i <= 400; i++) {
    const rand = rng(i * 7919 + id.length), trail = [], ui = fake(rand, trail);
    try { const r = await wrap(id)(ui, ctx(rand)); assert.ok(r.tool); } catch (e) { e.message = `${id} run ${i}: ${e.message}`; throw e; }
    assert.equal(ui.rows.filter(([s, v]) => s === 'log' && v.moment !== 'pass').length, 1);
    for (const [s, v] of ui.rows) if (s === 'log' && !['pass', 'gym', 'name', 'short'].includes(v.tool)) assert.ok(byId(v.tool), `${id} logs an unknown tool: ${v.tool}`);
  }
});
test('danger answers lead to people, not exercises', async () => {
  const go = async (id, force) => { const t = []; await wrap(id)(fake(rng(5), t, force), ctx(rng(9))); return t; };
  assert.ok((await go('low', { 'What kind of low?': 'unsafe' })).includes('PERSON')); assert.ok((await go('angry', { 'What is about to happen?': 'harm' })).includes('PERSON danger'));
  assert.ok((await go('low', { 'What kind of low?': 'scared' })).includes('PERSON danger')); assert.ok((await go('urge', { 'What is pulling at you?': 'Alcohol or drugs', 'Before we start': 'help' })).includes('PERSON drugs'));
  assert.ok((await go('work', { 'What is true right now?': 'unsafe', 'What would help today?': 'danger' })).includes('PERSON danger')); assert.ok((await go('quit', { 'What does it feel like?': 'alarm' })).includes('MEDICAL'));
  assert.ok((await go('cold', { 'How do you feel now?': 'worse', 'Thanks for being honest': 'alarm' })).includes('MEDICAL'));
  assert.ok((await go('gym', { 'First, is your body OK?': 'alarm' })).includes('MEDICAL')); assert.ok((await go('anxious', { 'Which would help?': 'alarm' })).includes('MEDICAL'));
});
test('sick or hurt never ends in a workout', async () => {
  for (const b of ['sick', 'hurt', 'planned', 'worn']) for (let i = 1; i < 50; i++) { const t = []; const r = await wrap('gym')(fake(rng(i * 31), t, { 'First, is your body OK?': b }), ctx(rng(i))); assert.equal(r.showed, 'rest'); }
});
test('an unsafe workplace never ends in a work timer', async () => {
  for (let i = 1; i < 200; i++) { const t = [], ui = fake(rng(i * 41), t, { 'What is true right now?': 'unsafe' }); await wrap('work')(ui, ctx(rng(i))); assert.ok(!t.some(x => /Five minutes|small piece/.test(x))); assert.ok(!ui.rows.some(r => r[0] === 'proof')); }
});
test('drink, drugs and food are never saved as wins, and drink is never approved', async () => {
  for (const w of ['Alcohol or drugs', 'Junk food']) for (let i = 1; i < 200; i++) { const t = [], ui = fake(rng(i * 43), t, { 'What is pulling at you?': w }); await wrap('urge')(ui, ctx(rng(i))); assert.ok(!ui.rows.some(r => r[0] === 'proof')); if (w[0] === 'A') assert.ok(!t.some(x => /^Have it/.test(x))); }
});
test('a clear health answer is asked again after 90 days, a warning never expires', async () => {
  const asks = async me => { const t = []; await wrap('box')(fake(rng(3), t), ctx(rng(4), { me, now: 200 * 864e5 })); return t.includes('A quick health check first'); };
  assert.equal(await asks({ health: 'ok', healthAt: 150 * 864e5 }), false); assert.equal(await asks({ health: 'ok', healthAt: 100 * 864e5 }), true); assert.equal(await asks({ health: 'ok' }), true); assert.equal(await asks({ health: 'no', healthAt: 1 }), false);
});
test('holds, fast breathing and cold are blocked after a health warning, and never offered when upset', async () => {
  for (const id of ['box', 'fast', 'cold']) for (let i = 1; i < 40; i++) { const t = []; await wrap(id)(fake(rng(i * 13), t), ctx(rng(i), { me: { health: 'no' } })); assert.ok(!t.some(x => /hold|breathe in(sip)?hold/.test(x) && x.startsWith('breathe ')), id); assert.ok(!t.includes('25 breaths') && !t.some(x => /walls?$/.test(x))); }
  for (const id of ['anxious', 'low', 'angry', 'overthinking', 'quit']) for (let i = 1; i < 300; i++) { const t = []; await wrap(id)(fake(rng(i * 17), t), ctx(rng(i))); assert.ok(!t.some(x => /How many walls|A quick health check|How long is each side/.test(x)), id); }
});
test('the library is complete and every Start button works', () => {
  assert.equal(new Set(PROTOCOLS.map(p => p.id)).size, PROTOCOLS.length);
  for (const p of PROTOCOLS) { assert.ok(GROUPS.includes(p.group) && LEVELS[p.level] && p.by && p.why && p.care && p.how.length > 1 && p.src.length, p.id); if (p.play) assert.ok(FLOWS[p.play], `${p.id} starts ${p.play}`); for (const [, u] of p.src) assert.ok(new URL(u).protocol === 'https:'); assert.doesNotMatch(JSON.stringify(p), /—|dopamine level|supplement/i); }
  for (const m of MOMENTS) assert.ok(FLOWS[m.id], m.id);
});
test('plain entries run too', async () => { for (const p of PROTOCOLS) await plain(p)(fake(rng(3), [])); });
test('the sun follows the breath and finishes empty', () => {
  for (const p of [PATTERNS.sigh, PATTERNS.long, PATTERNS.easy, PATTERNS.box(4), PATTERNS.fast]) {
    const total = p.reduce((n, x) => n + x[1], 0); let last = 0;
    for (let t = 0; t < total; t += .02) { const l = lungs(p, t); assert.ok(l.level >= -1e-9 && l.level <= 1 + 1e-9); assert.ok(Math.abs(l.level - last) < .06, 'no jumps'); last = l.level; }
    assert.ok(last < .02);
  }
});
test('timed sessions last as long as they say', async () => {
  const secs = async (id, force, only) => { let n = 0; const ui = fake(rng(3), [], force); ui.guide = async o => { n += o.lines.reduce((a, l) => a + l[0], 0); return true; }; await FLOWS[id](ui, ctx(rng(4), { moment: id })); return n / 60; };
  const near = (n, want) => assert.ok(Math.abs(n - want) < 1.1, `${n} minutes, not ${want}`);
  const ask = 'Can you lie down for ten minutes?'; near(await secs('tired', { [ask]: 'long' }), 20); near(await secs('tired', { [ask]: 'yes' }), 10);
  for (const id of ['muscle', 'walkbed', 'refocus', 'eyes']) near(await secs(id), byId(id).min);
});
test('Start does what the card says', async () => {
  const t = []; await FLOWS[byId('pause').play](fake(rng(3), t), ctx(rng(4))); assert.deepEqual(t.slice(0, 1), ['Do nothing for five minutes']); assert.ok(!byId('three').play);
});
test('everyday words find something', () => {
  const hits = q => PROTOCOLS.filter(p => found(p, q)).map(p => p.id);
  for (const [q, id] of [['cold shower', 'cold'], ['physiological sigh', 'sigh'], ['NSDR', 'rest'], ['sunlight', 'light'], ['morning sun', 'light'], ['panic attack', 'wave'], ['anxious', 'sigh'], ['angry', 'pause'], ['tired', 'rest'], ["can't sleep", 'walkbed'], ['can’t sleep', 'walkbed'], ['cant focus', 'target'], ['lonely', 'reach'], ['jealous', 'dark'], ['how to sleep', 'dim'], ['manifesting', 'manifest'], ['skip the gym', 'check'], ['craving', 'surf'], ['nervous', 'rehearse'], ['stressed', 'sigh'], ['overthinking', 'worry'], ['low', 'story']]) assert.ok(hits(q).includes(id), `"${q}" does not find ${id}: ${hits(q)}`);
  assert.equal(hits('').length, PROTOCOLS.length); assert.equal(hits('zebra').length, 0); assert.ok(hits('cold shower').length < 5); for (const id of Object.keys(ALSO)) assert.ok(byId(id), id);
});
test('every spoken line has a recording, and no recording is left over', () => {
  const all = readFileSync(new URL('../voice/lines.bin', import.meta.url)), words = Object.values(PATTERNS).flatMap(p => typeof p === 'function' ? p(4) : p).map(p => p[2]); let at = 0;
  assert.ok(lines.size > 90); assert.deepEqual([...new Set([...lines, ...words])].sort(), Object.keys(VOICE).sort());
  for (const [from, size] of Object.values(VOICE)) { assert.equal(from, at); assert.equal(all[from], 0xff, 'starts like an MP3'); at += size; } assert.equal(at, all.length);
  for (const p of [PATTERNS.sigh, PATTERNS.long, PATTERNS.easy, PATTERNS.box(3), PATTERNS.fast]) for (const [, secs, word] of p) assert.ok(VOICE[word][1] * 8 / 40000 + .1 < secs, `"${word}" fits in its part`); assert.equal(createHash('sha256').update(all).digest('hex').slice(0, 16), VOICE_AT);
});
