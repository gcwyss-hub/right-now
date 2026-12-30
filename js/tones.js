// Draws the sounds as plain numbers, so there is nothing to download. A phone speaker plays almost nothing under about
// 450 Hz, so each sound keeps most of its strength above that.
export const RATE = 24000;
function hiss(seed) { let s = seed; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2147483648 - 1; }; }
const ramp = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
// Lets through a band of sound around `f`, which may move all the time.
function band(q) { let a = 0, b = 0; return (x, f) => { const g = Math.tan(Math.PI * f / RATE), h = 1 / (1 + g * (g + 1 / q)), m = h * (a + g * (x - b)), l = b + g * m; a = 2 * m - a; b = 2 * l - b; return m / q; }; }
// A soft bell. It may ring past the end, back into the start of the next round.
function bell(out, at, f, level, ring = 1.5) {
  const from = Math.round(at * RATE), n = Math.min(out.length, Math.round(ring * 3 * RATE));
  for (let i = 0; i < n; i++) { const t = i / RATE, w = 2 * Math.PI * f * t; out[(from + i) % out.length] += level * ramp(t / .012) * Math.exp(-t / ring * 2.2) * ramp((n - i) / 2400) * (Math.sin(w) + .35 * Math.exp(-t * 2) * Math.sin(2.01 * w) + .12 * Math.exp(-t * 5) * Math.sin(3.02 * w)); }
}
const BELL = { in: 587.3, sip: 698.5, hold: 523.3, out: 440, rest: 392 };
// One round of breathing: air rising on the way in, falling on the way out, and a bell when each part starts, so it works with closed eyes.
export function breathRound(pattern) {
  const total = pattern.reduce((n, p) => n + p[1], 0), out = new Float32Array(Math.round(total * RATE)), air = hiss(7), a = band(.9), b = band(.9); let at = 0;
  for (const [kind, secs] of pattern) {
    const from = Math.round(at * RATE), n = Math.min(out.length, Math.round((at + secs) * RATE)) - from, up = kind === 'in' || kind === 'sip', still = kind === 'hold' || kind === 'rest';
    for (let i = 0; i < n; i++) {
      const x = i / n, f = up ? (kind === 'sip' ? 1150 : 650) * Math.pow(kind === 'sip' ? 1.7 : 2.2, x) : 1250 * Math.pow(.4, x);
      const loud = still ? 0 : up ? ramp(x / .45) * ramp((1 - x) / .16) * (.7 + .3 * x) : ramp(x / .1) * Math.pow(1 - x, .7) * ramp((1 - x) / .1);
      out[from + i] += .9 * loud * b(a(air(), f), f);
    }
    bell(out, at, BELL[kind], (kind === 'out' || kind === 'in' ? .17 : .13) * (secs < 1.6 ? .7 : 1), secs < 2 ? .7 : 1.5); at += secs;
  }
  return out;
}
export const BED = 24;                                                           // seconds before the background repeats
// The background for guided rest: slow waves over a warm, steady chord. Everything in it fits BED exactly, so there is no gap.
export function bedLoop() {
  const n = BED * RATE, over = 2 * RATE, air = hiss(21), a = band(.6), b = band(.6), raw = new Float32Array(n + over), out = new Float32Array(n), turn = 2 * Math.PI / BED;
  for (let i = 0; i < raw.length; i++) { const t = i / RATE, swell = .5 - .5 * Math.cos(3 * turn * t), slow = .5 - .5 * Math.cos(2 * turn * t + 1); raw[i] = (.26 + .46 * swell * swell + .16 * slow) * b(a(air(), 480 + 420 * swell), 620 + 380 * swell); }
  const chord = [[147, .05], [220, .05], [293.67, .045], [440, .035], [587.33, .022], [739.96, .012]].map(([f, l], k) => [2 * Math.PI * Math.round(f * BED) / BED, l, k]);
  for (let i = 0; i < n; i++) {
    const t = i / RATE, x = i / over; let v = i < over ? raw[i] * Math.sqrt(x) + raw[n + i] * Math.sqrt(1 - x) : raw[i]; v *= .42;
    for (const [w, l, k] of chord) v += l * (.62 + .38 * Math.sin((k % 3 + 1) * turn * t + k)) * Math.sin(w * t);
    out[i] = v;
  }
  return out;
}
