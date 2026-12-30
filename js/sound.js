// Soft tones made on the phone, so there is nothing to download. Speech uses the voice already on the device.
let ctx, master, player, spoke = false, kind = 'ambient', on = true, voice = true;
export const setSound = v => { on = v; if (master) master.gain.value = v ? .5 : 0; if (!v) { hush(); player?.pause(); } };
export const setVoice = v => { voice = v; if (!v) hush(); };
export const soundOn = () => on;
export const voiceOn = () => on && voice && !!window.speechSynthesis;

// "playback" is heard even with the silent switch on, but it stops your music. So only breathing, guided and voice-note screens
// ask for it. Everything else is "ambient", which plays along with whatever is already on.
export function soundFor(k) { kind = k; try { if (on && navigator.audioSession) navigator.audioSession.type = k; } catch { } }
export const notePlayer = () => { if (!player) { player = new Audio(); player.controls = true; player.preload = 'auto'; } return player; };
// Must run inside a tap. iOS lets speech and recordings play later on their own only if each was started once in a tap.
export function wakeSound() {
  try {
    if (navigator.audioSession) navigator.audioSession.type = on ? kind : 'auto';
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (!master) { master = ctx.createGain(); master.gain.value = on ? .5 : 0; master.connect(ctx.destination); }
    if (!on) ctx.suspend(); else if (ctx.state !== 'running') ctx.resume();
    if (!player) notePlayer().load();
    if (!spoke && voiceOn()) { spoke = true; const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); }
  } catch { /* a phone without sound still gets the picture and the words */ }
}
export function restSound() { hush(); kind = 'ambient'; try { ctx?.suspend(); if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch { } }

function tone(from, to, secs, level) {
  if (!on || !ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime, o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), a = ctx.createGain();
  o.type = 'sine'; o2.type = 'triangle'; f.type = 'lowpass'; f.frequency.value = 900;
  for (const [osc, k] of [[o, 1], [o2, 1.5]]) { osc.frequency.setValueAtTime(from * k, t); osc.frequency.linearRampToValueAtTime(to * k, t + secs); osc.connect(f); osc.start(t); osc.stop(t + secs + .5); }
  a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(level, t + Math.min(.6, secs * .3)); a.gain.linearRampToValueAtTime(0, t + secs + .4);
  f.connect(a); a.connect(master);
}
export const breathTone = (kind, secs) => kind === 'in' ? tone(174, 220, secs, .22) : kind === 'sip' ? tone(220, 247, secs, .22) : kind === 'out' ? tone(220, 147, secs, .2) : null;
export const chime = () => { tone(392, 392, 1.2, .25); setTimeout(() => tone(523, 523, 1.6, .2), 260); };

export function say(text) {
  if (!voiceOn()) return;
  hush(); const u = new SpeechSynthesisUtterance(text); u.rate = .86; u.pitch = .95; u.volume = .9; u.lang = 'en'; speechSynthesis.speak(u);
}
export function hush() { try { window.speechSynthesis?.cancel(); } catch { } }
