// Backups, the week, rest passes and the honest counts on the Me tab.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.matchMedia = () => ({ matches: false });
const { checkBackup } = await import('../js/store.js');
const { weekStart, passesLeft, showedUp, hardDays } = await import('../js/main.js');
const { helped } = await import('../js/me.js');
const { guessPlace, PLACES } = await import('../js/person.js');
const day = 864e5;

test('a week starts on Monday, Sunday night included', () => {
  const mon = new Date(2026, 11, 28).getTime();
  for (let d = 0; d < 7; d++) assert.equal(weekStart(new Date(2026, 11, 28 + d, 23, 59)), mon);
  assert.equal(weekStart(new Date(2027, 0, 4, 0, 1)), new Date(2027, 0, 4).getTime());
});
test('two rest passes a week, never below zero, fresh on Monday', () => {
  const now = new Date(2026, 11, 30, 12), at = now.getTime(), pass = t => ({ moment: 'pass', at: t });
  assert.equal(passesLeft([], now), 2); assert.equal(passesLeft([pass(at)], now), 1); assert.equal(passesLeft([pass(at), pass(at), pass(at)], now), 0);
  assert.equal(passesLeft([pass(at - 7 * day), pass(at - 8 * day)], now), 2);
});
test('counts', () => {
  const now = Date.now(); assert.equal(showedUp([{ at: now, showed: 'gym' }, { at: now }, { at: 1, showed: 'gym' }], now - day), 1);
  assert.equal(hardDays([{ moment: 'low', at: now }, { moment: 'low', at: now }, { moment: 'gym', at: now }, { moment: 'low', at: now - 20 * day }], now), 1);
  assert.deepEqual(helped([{ tool: 'sigh', after: 'better' }]), []);
  assert.deepEqual(helped([{ tool: 'sigh', after: 'better' }, { tool: 'sigh', after: 'same' }, { tool: 'five', after: 'better' }, { tool: 'five', after: 'better' }, { tool: 'box', after: 'worse' }, { tool: 'box', after: 'worse' }]).map(h => h.id), ['five', 'sigh']);
});
test('wrong or broken backup files are refused before anything is replaced', () => {
  for (const bad of [null, {}, [], 'x', { app: 'cutline' }, { app: 'right-now' }, { app: 'right-now', version: 99, savedAt: 1, stores: {} }]) assert.throws(() => checkBackup(bad), Error);
});
test('help lines go by where the phone is, not its language', () => {
  for (const [zone, lang, want] of [['America/New_York', 'en-IN', 'US'], ['America/Chicago', 'hi-IN', 'US'], ['America/Indiana/Indianapolis', 'en-US', 'US'], ['America/Toronto', 'pa-IN', 'CA'], ['America/Vancouver', 'en-US', 'CA'], ['Asia/Kolkata', 'en-US', 'IN'], ['Asia/Calcutta', 'en-CA', 'IN'],
    ['Europe/London', 'en-GB', 'XX'], ['Australia/Sydney', 'en-AU', 'XX'], ['America/Mexico_City', 'es-MX', 'XX'], ['America/Sao_Paulo', 'pt-BR', 'XX'], ['Asia/Dubai', 'en-IN', 'XX'], ['', 'en-CA', 'CA'], ['', 'fr-FR', 'XX']]) assert.equal(guessPlace(zone, lang), want, zone + lang);
});
test('every country has real numbers', () => { assert.ok(PLACES[guessPlace()]); for (const p of Object.values(PLACES)) assert.match(JSON.stringify(p), /\d{3}/); });
test('the stars are scattered over the whole sky, not in a line', async () => {
  const { STARS } = await import('../js/sky.js'), n = STARS.length, avg = k => STARS.reduce((a, s) => a + s[k], 0) / n, mx = avg(0), my = avg(1);
  const sum = f => STARS.reduce((a, s) => a + f(s[0] - mx, s[1] - my), 0), line = sum((x, y) => x * y) / Math.sqrt(sum(x => x * x) * sum((x, y) => y * y));
  assert.ok(Math.abs(line) < .3, `lined up: ${line}`);
  for (const [x, y, r] of STARS) assert.ok(x >= 0 && x < 1 && y >= 0 && y < .8 && r > 0);
  for (let q = 0; q < 4; q++) assert.ok(STARS.filter(([x, y]) => (x > .5) + 2 * (y > .4) === q).length >= 10, `part ${q} of the sky is empty`);
});
test('sounds are loud enough for a phone speaker, never clip, and the background has no gap', async () => {
  const { breathRound, bedLoop, RATE, BED } = await import('../js/tones.js'), { PATTERNS } = await import('../js/session.js');
  const loud = d => { let a = 0, last = 0, low = 0; for (const x of d) { low += .118 * (x - low); const hi = x - low; a += hi * hi; } return 10 * Math.log10(a / d.length); };      // only what is above about 450 Hz
  for (const p of [PATTERNS.sigh, PATTERNS.long, PATTERNS.easy, PATTERNS.box(4), PATTERNS.fast]) { const d = breathRound(p); assert.ok(loud(d) > -28, `${loud(d)}`); assert.ok(d.every(x => Math.abs(x) < .8)); assert.ok(Math.abs(d[0]) < .05 && Math.abs(d.at(-1)) < .05); }
  const bed = bedLoop(); assert.equal(bed.length, BED * RATE); assert.ok(loud(bed) > -36, `${loud(bed)}`); assert.ok(bed.every(x => Math.abs(x) < .5)); assert.ok(Math.abs(bed[0] - bed.at(-1)) < .12);
});
test('Page Zoom is measured, and a pinch is not mistaken for it', async () => {
  const { pageZoom } = await import('../js/main.js'); assert.equal(pageZoom(402, 402, 1), 1); assert.equal(pageZoom(536, 536, .75), 1.333); assert.equal(pageZoom(402, 201, 2), 1); assert.equal(pageZoom(0, 0, 1), 1);
});
