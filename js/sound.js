// All sound goes through one place, because an iPhone on silent plays only sound that asks for "playback" first.
import { RATE, BED, breathRound, bedLoop } from './tones.js';
import { VOICE, VOICE_AT } from './voice.js';
let ctx, master, player, kind = 'ambient', on = true, voice = true, later, bank, bedSound; const clips = new Map(), rounds = new Map();
let awake = false;                                                               // true while a session is open
export const setSound = v => { on = v; if (master) master.gain.value = v ? .9 : 0; if (!v) { player?.pause(); hushBells(true); } };
export const setVoice = v => { voice = v; };
export const soundOn = () => on;
export const voiceOn = () => on && voice;

// "playback" is heard even with the silent switch on, but it stops your music. So only breathing, guided and voice-note screens
// ask for it. Everything else is "ambient", which plays along with whatever is already on.
const ask = k => { try { if (navigator.audioSession && navigator.audioSession.type !== k) navigator.audioSession.type = k; } catch { } };
export function soundFor(k) {
  const was = kind; kind = k; awake = true; clearTimeout(later); if (!on) return;
  if (k === 'ambient' && was === 'playback' && ringing > (ctx?.currentTime ?? 0)) later = setTimeout(() => ask(kind), 2600); else ask(k);      // let the last bell ring out
  if (k === 'playback' && was !== k) { getVoice(); if (ctx && ctx.state !== 'running') quiet(ctx.suspend()); nudge(true); }      // the start that counts is made as "playback"
}
export const notePlayer = () => { if (!player) { player = new Audio(); player.controls = true; player.preload = 'auto'; } return player; };
// iOS can stop the sound while a phone is locked, during a call, or for no clear reason. Stopping and starting it again brings it back.
let nudged = 0; const quiet = p => p?.catch?.(() => {});
function nudge(now) {
  if (!ctx || !on || !awake || (!now && Date.now() - nudged < 1500)) return; nudged = Date.now();
  if (ctx.state === 'running') quiet(Promise.resolve(ctx.suspend()).then(() => { if (on && awake) return ctx.resume(); })); else quiet(ctx.resume());
}
// Must run inside a tap: iOS starts sound, and lets recordings play on their own later, only after that.
export function wakeSound() {
  clearTimeout(later); awake = true;
  try {
    ask(on ? kind : 'auto');
    if (!ctx || ctx.state === 'closed') { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = on ? .9 : 0; master.connect(ctx.destination); ringing = fading = 0; clips.clear(); rounds.clear(); bedSound = null; }
    if (!on) quiet(ctx.suspend()); else if (ctx.state !== 'running') nudge(true);
    if (!player) notePlayer().load();
  } catch { /* a phone without sound still gets the picture and the words */ }
}
// The last bell or a fading sound may finish first, unless the microphone needs the sound `now`.
export function restSound(now) {
  clearTimeout(later); clips.clear(); kind = 'ambient'; awake = false;
  const left = !now && on && ctx?.state === 'running' ? Math.max(ringing, fading) - ctx.currentTime : 0, off = () => { hushBells(true); try { quiet(ctx?.suspend()); ask('auto'); } catch { } };
  if (left > 0) later = setTimeout(off, left * 1000); else off();
}

// The spoken lines are real recordings, all in one file. The iPhone's own voice is muted on silent, and a page cannot change that.
// A failed download is tried again while you listen, so the voice joins in as soon as it can.
const getVoice = () => bank ??= (async () => {
  for (let i = 0; ; i++) try { const r = await fetch(`voice/lines.bin?v=${VOICE_AT}`); if (!r.ok) throw r.status; return await r.arrayBuffer(); } catch (e) { if (i > 30) throw e; await new Promise(ok => setTimeout(ok, 5000)); }
})().catch(() => { bank = null; });
function clip(text) {
  if (!VOICE[text]) return Promise.resolve(null);
  if (!clips.has(text)) clips.set(text, getVoice().then(all => { if (!all) throw 0; const [from, size] = VOICE[text]; return ctx.decodeAudioData(all.slice(from, from + size)); }).catch(() => { clips.delete(text); return null; }));
  return clips.get(text);
}
const buffer = data => { const b = ctx.createBuffer(1, data.length, RATE); b.copyToChannel(data, 0); return b; };

// Plays along with a screen. The screen calls `keep(seconds)` on every frame; if the sound has stopped or slipped, it is put back in
// step. Everything is planned ahead, so it carries on when the phone is locked.
let ringing = 0, fading = 0;
function track(end, plan, bell = 1) {
  let live = null, seen = -1, since = 0, broken = false;
  const halt = () => { if (!live) return; const { out, nodes, base } = live, t = ctx.currentTime; live.off = true; if (t < base + end - .5) { hushBells(); ringing = 0; } live = null; fading = t + .4; try { const v = on && ctx.state === 'running' ? out.gain.value : 0; out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(v, t); out.gain.setTargetAtTime(0, t, .05); for (const n of nodes) n.stop(t + .4); } catch { } };
  const keep = t => {
    if (!on || !ctx) { halt(); return; }
    if (ctx.state !== 'running') { halt(); nudge(); return; }
    const now = ctx.currentTime;
    if (now !== seen) { seen = now; since = Date.now(); } else if (Date.now() - since > 900) { since = Date.now(); halt(); nudge(); return; }      // says it is running, but it is stuck
    if (live && (end - t < .5 || Math.abs(now - live.base - t) < .2)) return;
    halt(); const base = now - t, out = ctx.createGain(), me = live = { base, out, nodes: [] }; out.gain.setValueAtTime(0, now); out.gain.linearRampToValueAtTime(1, now + .25); out.connect(master); 
    // The background goes through two dials: `under` dips while the voice speaks, and `fade` ends it gently.
    const under = ctx.createGain(), fade = ctx.createGain(), last = base + end, from = Math.max(now, last - (bell ? 1.5 : 10)); fade.connect(under); under.connect(out);
    if (from < last) { fade.gain.setValueAtTime(1, from); fade.gain.linearRampToValueAtTime(0, last); }
    const play = (sound, at, loop) => {
      const s = ctx.createBufferSource(), late = Math.max(0, t - at, ctx.currentTime - base - at); s.buffer = sound; s.connect(loop ? fade : out);
      if (loop) { s.loop = true; s.start(Math.max(now, base + at), late % sound.duration); s.stop(last); } else {
        if (late >= 1 && late >= sound.duration) return;
        const from = Math.max(ctx.currentTime, base + at), skip = late < 1 ? 0 : late; s.start(from, skip);
        under.gain.setTargetAtTime(.38, Math.max(ctx.currentTime, from - .1), .06); under.gain.setTargetAtTime(1, from + sound.duration - skip, .22);
      }
      me.nodes.push(s);
    };
    plan({ play, from: t, speak: (text, at, room = 60) => { if (voiceOn()) clip(text).then(c => { if (c && !me.off && c.duration < room) play(c, at); }); } });
    if (bell) ringing = bells(last, bell);                                       // none when someone is falling asleep
  };
  // If a phone cannot do one of these things, the session goes on without sound.
  return { stop: halt, keep: t => { if (!broken) try { keep(t); } catch { broken = true; halt(); } } };
}
// Two bells at the end of something. Planned ahead too, so they still ring if the phone is locked.
let ends = [];
function bells(at, loud = 1) {
  hushBells();
  for (const [f, wait, level] of [[523.3, 0, .26], [784, .32, .2], [1046.5, .32, .07]]) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = at + wait; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level * loud, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + 2.2);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 2.3); ends.push([at, o]);
  }
  return at + 2.7;
}
// Takes back the bells that are still waiting. The ones already ringing may finish, unless it is `all`.
function hushBells(all) { const now = ctx?.currentTime ?? 0; if (all) ringing = 0; ends = ends.filter(([at, o]) => { if (!all && at < now + .5) return at + 3 > now; try { o.stop(); } catch { } return false; }); }
export function chime() {
  if (!on || !ctx) return; const asked = Date.now(), ring = () => { if (awake && Date.now() - asked < 2000) ringing = bells(ctx.currentTime + .02); };
  if (ctx.state === 'running') ring(); else quiet(Promise.resolve(ctx.resume()).then(ring));
}

export function breathSound(pattern, end) {
  const total = pattern.reduce((n, p) => n + p[1], 0), key = JSON.stringify(pattern);
  return track(end, ({ play, speak }) => {
    if (!rounds.has(key)) rounds.set(key, buffer(breathRound(pattern)));
    play(rounds.get(key), 0, true);
    for (let r = 0; r < 2; r++) { let at = r * total; for (const [, secs, words] of pattern) { if (at < end) speak(words, at + .12, secs); at += secs; } }      // the voice leads the first two rounds, then leaves you to it
  });
}
// `bell` is how loud the end bell is, from 0 to 1.
export function guideSound(lines, bell) {
  const end = lines.reduce((n, l) => n + l[0], 0);
  return track(end, ({ play, speak }) => { play(bedSound ??= buffer(bedLoop()), 0, true); let at = 0; for (const [secs, text] of lines) { speak(text, at + .3); at += secs; } }, bell);
}
