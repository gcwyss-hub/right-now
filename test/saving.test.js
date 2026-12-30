// Opens the whole app on storage that fails, and checks that nothing already saved is lost.
import test from 'node:test';
import assert from 'node:assert/strict';
import { browser, storage, disk, fail, els, sheets, settle, wait, later, hide, tap, button, field } from '../tools/stub.js';
browser({ boot: true }); storage();
const db = await import('../js/store.js');
const me = { welcomed: true, name: 'Sam', place: 'IN', goal: { wish: 'A shop' }, health: 'no' };
await db.put('kv', { k: 'me', v: me }); await db.put('log', { id: 'old', at: 1, moment: 'gym' });
const again = () => { fail.dead = 1; };      // the open connection is gone, so the next use has to open a new one
again(); fail.open = 2;
const main = await import('../js/main.js'); await wait(60);

test('two failed opens at launch: no Welcome, and nothing is overwritten', async () => {
  assert.equal(sheets().length, 0); assert.match(els.toast.textContent, /could not be opened/); assert.deepEqual(disk.kv.rows.get('me').v, me);
  await main.saveMe({ look: 'night' }); assert.deepEqual(disk.kv.rows.get('me').v, { ...me, look: 'night' });
});
test('one failed open is retried without a word', async () => { again(); fail.open = 0; await main.load(); assert.equal(main.app.me.name, 'Sam'); });
test('a connection that died in the background does not lose the session', async () => { fail.dead = 1; await db.putMany([['log', { id: 'a', at: 2, moment: 'x' }]], [['log', 'old']]); assert.deepEqual([...disk.log.rows.keys()], ['a']); });
test('a full phone gives a real error and changes nothing', async () => {
  fail.full = true; await assert.rejects(db.importAll({ app: 'right-now', version: 1, savedAt: 'x', data: { log: [{ id: 'n', at: 1, moment: 't' }] } }), /full/); fail.full = false; assert.deepEqual([...disk.log.rows.keys()], ['a']);
});
test('a whole session ends up on disk', async () => {
  const over = main.start('good'); await settle(); field().value = 'Trained early'; await tap('Next'); await tap('Skip'); await tap('Not now'); await wait(40); assert.equal(disk.proof.rows.size, 1); await tap('Nice'); await over; await wait(40);
  assert.equal(disk.proof.rows.size, 1); assert.equal(disk.log.rows.size, 2);
});
test('the help sheet puts the right thing first and remembers the country', async () => {
  const { personSheet, PLACES } = await import('../js/person.js'); const links = () => sheets()[0].all().filter(x => x.tagName === 'a').map(x => x.attrs.href), shut = () => sheets().forEach(d => d.close());
  personSheet({ place: 'US' }); assert.equal(links()[0], 'tel:988'); assert.ok(links().includes('tel:911')); shut();
  personSheet({ place: 'US' }, 'danger'); assert.deepEqual(links().slice(0, 2), ['tel:911', 'tel:18007997233']); shut();
  personSheet({ place: 'IN' }, 'drugs'); assert.deepEqual(links().slice(0, 2), ['tel:14446', 'tel:112']); shut();
  personSheet({ place: 'CA' }, 'medical'); assert.equal(links()[0], 'tel:911'); assert.match(sheets()[0].textContent, /Call 911 now/); shut();
  personSheet({ place: 'US' }); await tap('India', sheets()[0]); await wait(40); assert.equal(links()[0], 'tel:14416'); assert.equal(disk.kv.rows.get('me').v.place, 'IN'); shut();
  for (const place of Object.keys(PLACES)) for (const why of [undefined, 'danger', 'drugs', 'medical']) { personSheet({ place }, why); assert.ok(links().some(l => l === `tel:${PLACES[place].emergency}`)); assert.doesNotMatch(sheets()[0].textContent, /undefined|null/); shut(); }
});
test('a rest pass you take back is given back, even if the app is put away or closed in between', async () => {
  const away = async () => { hide(true); await wait(30); hide(false); }, log = () => [...disk.log.rows.values()].map(r => r.moment);
  disk.log.rows.clear(); await main.saveMe({ health: 'no' }); await main.load(); const over = main.start('gym'); await settle();
  await tap('I am fine'); await tap('I need a real day off'); await tap('Yes, use a pass'); await away(); assert.deepEqual(log(), ['pass']);
  await tap('Back'); await tap('No, get me going'); await away(); assert.deepEqual(log(), []);                                   // iOS could close the app right here
  await tap('Skip ahead'); await tap('Three moves'); await tap('Start the clock'); await tap('Finished'); await away(); await tap('Better'); await over; await wait(30);
  assert.deepEqual(log(), ['gym']); assert.equal(main.passesLeft(main.app.log), 2);
});
test('changing “later” to “now” counts once, not twice', async () => {
  const away = async () => { hide(true); await wait(30); hide(false); };
  await main.saveMe({ goal: { wish: 'A shop', why: 'y', obstacle: 'o', plan: 'p' } }); disk.log.rows.clear(); await main.load(); const over = main.start('daily'); await settle();
  await tap('Picture it'); await tap('Skip ahead'); await tap('Yes'); field().value = 'Call Sam'; await tap('Next'); await tap('Later today'); await away(); await tap('Back'); await tap('Yes, start the clock'); await tap('I am done'); await away(); await tap('Better'); await over; await wait(30);
  assert.equal(disk.log.rows.size, 1);
});
test('the next workout stays on Now for a week, next to the next small step', async () => {
  await main.saveMe({ health: 'no', next: null }); disk.log.rows.clear(); await main.load(); main.go('now'); const now = () => els.view.textContent;
  let over = main.start('gym'); await settle(); await tap('I am fine'); await tap('I need a real day off'); await tap('Yes, use a pass'); field().value = 'Friday 6 pm'; await tap('Next'); await over; await wait(30); assert.match(now(), /Friday 6 pm/);
  await main.saveMe({ next: { text: 'Email the landlord', at: Date.now() } }); main.render(); assert.match(now(), /Friday 6 pm/); assert.match(now(), /Email the landlord/);
  await later(37 * 3600); main.render(); assert.match(now(), /Friday 6 pm/); assert.doesNotMatch(now(), /Email the landlord/); await later(7 * 86400); main.render(); assert.doesNotMatch(now(), /Friday 6 pm/);
});
test('a private memory never becomes the headline', async () => {
  disk.proof.rows.clear(); await main.saveMe({ goal: null }); await main.load(); const over = main.start('story'); await settle(); field().value = 'Aunt Rosa took me in'; await tap('Next'); await tap('Finish early'); await tap('Better'); await over; await wait(30);
  assert.equal(disk.proof.rows.size, 1); main.go('now'); assert.doesNotMatch(els.view.textContent, /Aunt Rosa/); main.go('me'); assert.match(els.view.textContent, /Aunt Rosa/);
});
test('a person without a phone number is not thrown away, and a book note asks before it goes', async () => {
  const type = (i, v) => { sheets().at(-1).all().filter(x => x.classList.contains('field'))[i].value = v; };
  main.go('me'); await tap('Your person', els.view); type(0, 'Mum'); await tap('Save', sheets()[0]); assert.equal(sheets().length, 1); assert.match(els.toast.textContent, /phone number/); type(1, '555 0100'); await tap('Save', sheets()[0]); await wait(30); assert.equal(sheets().length, 0); assert.equal(main.app.me.contact.name, 'Mum');
  await db.put('notes', { id: 'n1', at: 1, page: '', text: 'Light first' }); await main.load(); main.go('book'); await tap('Light first', els.view); await tap('Delete', sheets()[0]); assert.equal(disk.notes.rows.size, 1); await tap('Cancel', sheets().at(-1)); await settle(); assert.equal(disk.notes.rows.size, 1); await tap('Delete', sheets()[0]); await tap('Delete', sheets().at(-1)); await wait(30); assert.equal(disk.notes.rows.size, 0); sheets().forEach(d => d.close());
});
test('one rest pass is one rest pass', async () => { disk.log.rows.clear(); await db.put('log', { id: 'p', at: Date.now(), moment: 'pass', tool: 'pass' }); await main.load(); main.go('me'); assert.match(els.view.textContent, /1rest pass left/); });
