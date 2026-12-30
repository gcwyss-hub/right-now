// Taps through real sessions: nothing you write gets lost, and the phone is left the way it was.
import test from 'node:test';
import assert from 'node:assert/strict';
import { browser, els, nav, lock, streams, log, played, hide, later, settle, wait, tap, button, field, sheets } from '../tools/stub.js';
browser();
const { run, PATTERNS } = await import('../js/session.js'), { wrap } = await import('../js/flows.js'), { sheet, h } = await import('../js/ui.js'), { startSky } = await import('../js/sky.js');
startSky(els.sky, '#f2f6fb');
const text = () => els.stage.textContent;
function open(id, extra = {}, answer = true) {
  const saves = [], flow = typeof id === 'function' ? id : wrap(id);
  const over = run(flow, { me: {}, proofs: [], futures: [], passes: 2, seed: .3, now: Date.now(), moment: 'x', ...extra }, { save: async s => { saves.push(structuredClone(s)); return typeof answer === 'function' ? answer() : answer; } });
  return { saves, over };
}
const type = async (v, next = 'Next') => { field().value = v; await tap(next); };

test('a good day is on disk before it says Saved, and when the app is put away', async () => {
  const s = open('good'); await settle(); hide(true); await settle(); assert.equal(s.saves.length, 0); hide(false);
  await type('Ran in the rain'); hide(true); await settle(); assert.equal(s.saves.at(-1).rows[0][1].text, 'Ran in the rain'); hide(false);
  await type('Packed my bag'); await tap('Write it'); hide(true); await settle(); assert.equal(s.saves.at(-1).rows.length, 1); assert.equal(s.saves.at(-1).rows[0][1].text, 'Ran in the rain\nHow: Packed my bag'); hide(false);
  await type('Go'); assert.match(text(), /^.*Saved/); assert.deepEqual(s.saves.at(-1).rows.map(r => r[0]), ['proof', 'future']); assert.equal(s.saves.at(-1).rows[1][1].text, 'Go');
  await tap('Nice'); await s.over;
});
test('a failed save says so and tries again', async () => {
  let ok = false; const s = open('good', {}, () => ok); await settle(); await type('A'); await type('B'); await tap('Not now');
  assert.match(text(), /Not saved yet/); ok = true; await tap('Try again'); assert.match(text(), /It will be there/); await tap('Nice'); await s.over;
});
test('going back brings your words back, and takes out a note that no longer belongs', async () => {
  const s = open('good'); await settle(); await type('A long list'); await tap('Back'); assert.equal(field().value, 'A long list');
  await tap('Next'); assert.equal(field().value, ''); await type('How'); await tap('Write it'); await type('Go'); const note = s.saves.at(-1).rows.find(r => r[0] === 'future')[1].id;
  await tap('Back'); await tap('Back'); await tap('Not now'); await tap('Nice'); await s.over;
  const end = s.saves.at(-1); assert.ok(end.gone.some(([store, id]) => store === 'future' && id === note)); assert.ok(!end.rows.some(r => r[0] === 'future'));
});
test('a goal saved early is put back if you go back and close', async () => {
  const s = open(async ui => { await ui.write('One', { optional: true }); ui.set({ goal: 'new' }); await ui.say('Two', 'x'); return { tool: 'x' }; }, { me: { goal: 'old' } });
  await settle(); await tap('Next'); hide(true); await settle(); hide(false); assert.equal(s.saves.at(-1).changes.goal, 'new'); await tap('Back'); await tap('Close'); await s.over; assert.equal(s.saves.at(-1).changes.goal, 'old');
});
test('closing on the last question still counts the session', async () => {
  const s = open('three'); await settle(); await tap('Start the clock'); await later(1201); assert.match(text(), /How do you feel now/); await tap('Close'); await s.over;
  assert.deepEqual(s.saves.at(-1).rows.map(r => r[0]), ['proof', 'log']); assert.equal(s.saves.at(-1).rows[1][1].after, null);
  const t = open('three'); await settle(); await tap('Start the clock'); await tap('Finished'); await tap('Better'); await t.over; assert.equal(t.saves.at(-1).rows[1][1].after, 'better');
});
test('the screen stays lit only while something runs, and comes back lit', async () => {
  const s = open('walk'); await settle(); assert.equal(lock.held, 1); await later(601); assert.match(text(), /How do you feel now/); assert.equal(lock.held, 0); await tap('Close'); await s.over; assert.equal(lock.held, 0);
  const b = open('anxious'); await settle(); assert.equal(lock.held, 0); await tap('Breathe with me'); assert.equal(lock.held, 1); await tap('Skip ahead'); assert.equal(lock.held, 1); await tap('Close'); await b.over; assert.equal(lock.held, 0);
});
test('a timer keeps time while the phone is locked', async () => {
  const s = open('walk'); await settle(); await later(590); assert.match(text(), /0:(10|09)/); await tap('Close'); await s.over;
});
test('music keeps playing on questions and timers, and mute hands the sound back', async () => {
  const s = open('gym'); await settle(); assert.equal(nav.audioSession.type, 'ambient'); await tap('I am fine'); await tap('It is boring'); assert.equal(nav.audioSession.type, 'playback');
  await tap('Skip ahead'); assert.equal(nav.audioSession.type, 'ambient'); await tap('Turn sound off'); assert.equal(nav.audioSession.type, 'auto'); await tap('Turn sound on'); assert.equal(nav.audioSession.type, 'ambient');
  await tap('Close'); await s.over; await wait(450); assert.equal(nav.audioSession.type, 'auto');
});
const breathing = ui => ui.breathe({ title: 'x', pattern: PATTERNS.sigh, seconds: 10 }), guided = (ui, more) => ui.guide({ lines: [[5, 'Hold'], [5, 'Breathe in']], ...more });
const end = ui => ui.say('End', 'x', 'Nice'), bells = () => played.filter(p => p[1] === 'bell').map(p => p[2]), frame = async (secs = .1) => { await later(secs); await settle(); };
const start = async (...parts) => { await wait(20); log.length = played.length = 0; const s = open(async ui => { for (const p of parts) await p(ui); return { tool: 'x' }; }); await settle(); await frame(); return s; };
test('breathing and guided rest ask to be heard on silent before their sound starts', async () => {
  for (const [length, go] of [[13, breathing], [10, guided]]) for (const first of [[], [ui => ui.say('Ready', 'x', 'Go')]]) {
    const s = await start(...first, go, end); if (first.length) { log.length = played.length = 0; await tap('Go'); await frame(); }
    assert.equal(log.filter(x => x !== 'suspend')[0], 'resume as playback'); assert.ok(!log.includes('resume as ambient')); await frame();
    assert.equal(played.filter(p => p[1] === 'loop').length, 1); assert.equal(bells().length, 3); assert.ok(played.some(p => typeof p[1] === 'number'), 'the voice speaks');
    const n = played.length; for (let i = 0; i < 5; i++) await frame(.5); assert.equal(played.length, n, 'nothing is started twice');
    await frame(length - 2.2); assert.match(text(), /End/); assert.equal(nav.audioSession.type, 'playback'); assert.ok(bells().every(b => !b.off), 'the last bell rings out first'); await tap('Close'); await s.over;
  }
  await wait(2900); assert.equal(nav.audioSession.type, 'auto'); assert.equal(log.at(-1), 'suspend'); assert.ok(bells().every(b => b.off), 'nothing is left over for the next session');
});
test('the end bell survives the next exercise, and leaving early never rings it', async () => {
  let s = await start(breathing, guided, end); const first = bells(); assert.equal(first.length, 3); await frame(13); await frame(); assert.equal(bells().length, 6); assert.ok(first.every(b => !b.off));
  await tap('Finish early'); assert.match(text(), /End/); assert.ok(bells().slice(3).every(b => b.off)); await tap('Nice'); await s.over;
  s = await start(ui => ui.timer({ title: 'x', seconds: 5 }), breathing, end); await frame(5); await frame(); assert.equal(bells().length, 6); assert.ok(bells().every(b => !b.off)); await tap('Turn sound off'); assert.ok(bells().every(b => b.off)); await tap('Turn sound on'); await tap('Close'); await s.over;
});
test('nothing rings when someone is falling asleep', async () => {
  for (const id of ['walkbed', 'eyes']) { await wait(20); played.length = 0; const s = open(id); await settle(); await frame(); await frame(); assert.ok(played.length > 1, id); assert.equal(bells().length, 0, id); await tap('Close'); await s.over; }
  const s = open('sleep', { moment: 'sleep' }); await settle(); await tap('Not in bed yet'); await tap('Leave it here'); await tap('Skip').catch(() => {}); played.length = 0; await tap('Begin'); await frame(); await frame(); assert.ok(played.length > 1); assert.equal(bells().length, 0); await tap('Close'); await s.over;
});
test('the microphone is always switched off', async () => {
  const flow = async ui => { await ui.record(); await ui.say('Done', 'x', 'Nice'); return { tool: 'x' }; };
  let s = open(flow); await settle(); const b = button('Start recording'); b.click(); await wait(5); b.click(); await wait(80); assert.equal(streams.length, 1); assert.equal(lock.held, 1); await tap('Turn sound off'); await tap('Turn sound on'); assert.equal(nav.audioSession.type, 'auto');      // anything else would silence the microphone
  await tap('Stop and save'); await wait(10); assert.equal(nav.audioSession.type, 'ambient'); await tap('Nice'); await s.over; assert.ok(streams.every(x => !x.live)); assert.equal(lock.held, 0);
  s = open(flow); await settle(); button('Start recording').click(); await wait(5); await tap('Skip'); await tap('Nice'); await s.over; await wait(80); assert.equal(streams.length, 2); assert.ok(streams.every(x => !x.live)); assert.equal(lock.held, 0);
});
test('an empty box says what is missing', async () => { const s = open('good'); await settle(); await tap('Next'); assert.match(text(), /Write a few words first/); await tap('Close'); await s.over; });
test('a stray tap does not close a sheet you can type in', () => {
  const close = sheet('Note', () => [h('textarea', { class: 'field' })]); sheets()[0].dispatchEvent(new Event('click')); assert.equal(sheets().length, 1); close();
  sheet('Plain', () => [h('p', {}, 'x')]); sheets()[0].dispatchEvent(new Event('click')); assert.equal(sheets().length, 0);
});
test('a written note leaves your music alone, and mute stops a voice note', async () => {
  let s = open('quit', { futures: [{ id: 'f', at: 1, text: 'You always feel better after.' }] }); await settle(); await tap('Just hard'); assert.match(text(), /You always feel better after/); assert.equal(nav.audioSession.type, 'ambient'); await tap('Close'); await s.over;
  const { notePlayer } = await import('../js/sound.js'), p = notePlayer(), was = [p.play, p.pause]; let on = false; p.play = async () => { on = true; }; p.pause = () => { on = false; };
  URL.createObjectURL ??= () => 'blob:x'; s = open('quit', { futures: [{ id: 'f', at: 1, audio: new ArrayBuffer(4), type: 'audio/mp4' }] }); await settle(); await tap('Just hard');
  assert.equal(nav.audioSession.type, 'playback'); assert.equal(on, true); await tap('Turn sound off'); assert.equal(on, false); await tap('Turn sound on'); await tap('Close'); await s.over; [p.play, p.pause] = was;
});
test('a paused timer lets the screen go dark, and carrying on lights it again', async () => {
  const s = open('walk'); await settle(); assert.equal(lock.held, 1); await tap('Pause'); await settle(); assert.equal(lock.held, 0); await tap('Carry on'); await settle(); assert.equal(lock.held, 1); await tap('Close'); await s.over; await settle(); assert.equal(lock.held, 0);
});
test('the plan reads as a sentence however it was typed', async () => {
  for (const plan of ['I will put the phone away.', 'I’ll put the phone away', "I'll put the phone away", 'I’m going to put the phone away', 'Put the phone away', 'put the phone away']) {
    const s = open('daily', { me: { goal: { wish: 'A shop', why: 'Family', obstacle: 'I scroll', plan } } }); await settle(); await tap('Picture it'); await tap('Skip ahead');
    assert.match(text(), /I scroll\? Then I will put the phone away\./, plan); await tap('Close'); await s.over;
  }
});
test('chest pain before a big moment opens medical help, not breathing', async () => {
  const s = open('big'); await settle(); await type('Sales call'); await tap('Chest pain'); await settle(); assert.match(text(), /Stop here/); assert.match(sheets()[0].textContent, /911/); sheets().forEach(d => d.close()); await tap('Close'); await s.over;
});
test('a recording is still there after Back, and is never dropped without asking', async () => {
  const s = open('good'); await settle(); await type('Ran'); await type('Packed'); await tap('Record my voice'); button('Start recording').click(); await wait(80); await tap('Stop and save'); await wait(20); assert.match(text(), /It will be there/);
  await tap('Back'); assert.equal(button('Skip'), undefined); await tap('Keep the one I made'); await tap('Nice'); await s.over;
  const end = s.saves.at(-1); assert.ok(end.rows.find(r => r[0] === 'future')[1].audio); assert.deepEqual(end.gone, []);
});
test('words the app called saved stay when you go back and close', async () => {
  const s = open('good'); await settle(); await type('Ran 5k'); await type('Packed'); await tap('Write it'); await type('Go'); assert.match(text(), /It will be there/);
  await tap('Back'); await tap('Close'); await s.over; assert.deepEqual(s.saves.at(-1).gone, []);
  const t = open('good'); await settle(); await type('Ran 5k'); await type('Packed'); await tap('Not now'); await tap('Back'); await tap('Back'); await tap('Back'); await tap('Close'); await t.over; assert.deepEqual(t.saves.at(-1).gone, []);
});
test('lines the app wrote itself are taken back with the session', async () => {
  const s = open('walk'); await settle(); await tap('I am back'); hide(true); await settle(); hide(false); assert.deepEqual(s.saves.at(-1).rows.map(r => r[0]), ['proof', 'log']);
  await tap('Back'); hide(true); await settle(); hide(false); assert.deepEqual(s.saves.at(-1).gone.map(g => g[0]).sort(), ['log', 'proof']); await tap('Close'); await s.over;
});
test('a health answer you take back is gone at once', async () => {
  const s = open('box', { me: { health: null } }); await settle(); await tap('None of these'); hide(true); await settle(); hide(false); assert.equal(s.saves.at(-1).changes.health, 'ok');
  await tap('Back'); hide(true); await settle(); hide(false); assert.equal(s.saves.at(-1).changes.health, null); assert.equal(s.saves.at(-1).changes.healthAt, null); await tap('Close'); await s.over;
});
test('a plan that is already a sentence is left as you wrote it', async () => {
  for (const [plan, want] of [['I put the phone in the drawer', 'I scroll? I put the phone in the drawer.'], ['When I scroll, I will put the phone away', 'I scroll? When I scroll, I will put the phone away.'], ['I need to put it away', 'I scroll? I need to put it away.'], ['then I will put it away', 'I scroll? Then I will put it away.'], ['If I feel behind I’ll do five minutes', 'I scroll? If I feel behind I’ll do five minutes.']]) {
    const s = open('daily', { me: { goal: { wish: 'A shop', why: 'Family', obstacle: 'I scroll', plan } } }); await settle(); await tap('Picture it'); await tap('Skip ahead'); assert.ok(text().includes(want), text()); await tap('Close'); await s.over;
  }
});
