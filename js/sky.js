// The picture behind everything: a sky that matches the clock, and a sun (a moon at night) that lifts as you breathe in.
const KEYS = [                                                                  // hour, top, middle, horizon, disc, how dark the stars may be seen
  [0, '#090f2b', '#182252', '#34407c', '#eef1ff', 1], [4.7, '#0d1436', '#232c66', '#5a4f8c', '#eef1ff', .9],
  [6, '#24336f', '#8d5a92', '#f3a27a', '#ffd9a0', .25], [7.5, '#2b62a6', '#86a9d2', '#ffd9a6', '#fff0c4', 0],
  [12, '#1f68b4', '#63a8de', '#cfe7f3', '#fff7d6', 0], [16.5, '#2a64a3', '#83aed2', '#ffdca2', '#fff0c0', 0],
  [18.5, '#2f3f7d', '#bd6c74', '#ffb25e', '#ffd487', .05], [20, '#1a2354', '#5b4681', '#d9785f', '#ffc68a', .4],
  [21.5, '#0d1537', '#222b62', '#4a4a86', '#eef1ff', .9], [24, '#090f2b', '#182252', '#34407c', '#eef1ff', 1]];
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
export function paint(hour) {
  const i = Math.max(0, KEYS.findIndex((k, n) => n && hour <= k[0]) - 1), a = KEYS[i], b = KEYS[i + 1], t = (hour - a[0]) / (b[0] - a[0]);
  return { top: mix(a[1], b[1], t), mid: mix(a[2], b[2], t), low: mix(a[3], b[3], t), disc: mix(a[4], b[4], t), stars: a[5] + (b[5] - a[5]) * t };
}
export const isNight = hour => hour < 6 || hour >= 19;
export const clock = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };

// White words sit on the sky, so its upper part gets richer until they can be read. The hue stays, and the sun is painted on top.
const glare = c => c.reduce((n, v, i) => n + [.2126, .7152, .0722][i] * ((v / 255) <= .03928 ? v / 255 / 12.92 : ((v / 255 + .055) / 1.055) ** 2.4), 0);
export function deepen(color) {
  let c = rgb(color);
  while (glare(c) > .12) c = c.map(v => 255 * (v / 255) ** 1.1);
  return `rgb(${c.map(Math.round)})`;
}

const still = matchMedia('(prefers-reduced-motion: reduce)');
let cv, g, W = 0, H = 0, D = 1, raf = 0, last = 0;
const DOWN = -.85;                                                             // the sun out of sight, behind the hills
const s = { hour: 12, mode: 'home', lift: 0, want: 1, free: true, dim: 0, wantDim: 0, land: '#f3f6fa', t: 0 };
const wobble = n => Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1;             // the same scattered sky on every visit
export const STARS = Array.from({ length: 70 }, (_, i) => [(i * .75488 + wobble(i + 1) * .12) % 1, ((i * .56984 + wobble(i + 101) * .12) % 1) * .8, .4 + wobble(i + 201) * .9, i]);

function draw() {
  const p = paint(s.hour), home = s.mode === 'home', land = home ? document.querySelector('.top')?.offsetHeight || Math.min(H * .4, 340) : H * .8;      // where the ground starts
  const sky = g.createLinearGradient(0, 0, 0, land * 1.06);
  sky.addColorStop(0, deepen(p.top)); sky.addColorStop(home ? .72 : .5, deepen(p.mid)); sky.addColorStop(1, p.low);
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  if (p.stars > .03) for (const [x, y, r, i] of STARS) { g.globalAlpha = p.stars * (.45 + .4 * Math.sin(s.t * .7 + i)); g.fillStyle = '#fff'; g.beginPath(); g.arc(x * W, y * land, r, 0, 7); g.fill(); }
  g.globalAlpha = 1;
  const R = home ? 34 : Math.min(W * .2, H * .12), x = home ? W * .76 : W / 2;
  const y = home ? land * 1.12 - s.lift * land * (document.documentElement.dataset?.blur === undefined ? .56 : .44) : land * .8 - s.lift * land * .36, r = home ? R : R * (.78 + Math.max(0, s.lift) * .42);
  const glow = g.createRadialGradient(x, y, r * .6, x, y, r * (home ? 6 : 4.2));
  glow.addColorStop(0, p.disc + 'a6'); glow.addColorStop(.35, p.disc + '38'); glow.addColorStop(1, p.disc + '00');
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  g.fillStyle = p.disc; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  const hill = (base, amp, len, off, color) => { g.fillStyle = color; g.beginPath(); g.moveTo(0, H); for (let i = 0; i <= W + 8; i += 8) g.lineTo(i, base - amp * (Math.sin(i / len + off) + .5 * Math.sin(i / len * 2.3 + off * 2))); g.lineTo(W, H); g.fill(); };
  const ground = home ? s.land : '#0b1230';
  hill(land - 26, 11, 92, .4, mix(p.mid, ground, .3)); hill(land - 10, 9, 70, 2.2, mix(p.low, ground, .55)); hill(land + 8, 6, 120, 4, ground);
  if (s.dim > .01) { g.globalAlpha = s.dim; g.fillStyle = '#02040c'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
}
function tick(now) {
  raf = 0; const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; s.t += dt;
  if (s.free) s.lift += (s.want - s.lift) * Math.min(1, dt * 1.7);
  s.dim += (s.wantDim - s.dim) * Math.min(1, dt * 1.5);
  draw();
  // It stops once the sun has settled, to save battery.
  if (!document.hidden && !still.matches && (Math.abs(s.want - s.lift) > .002 || Math.abs(s.wantDim - s.dim) > .01)) wake();
}
function wake() { if (!raf) raf = requestAnimationFrame(tick); }
function size() { D = Math.min(3, devicePixelRatio || 1); W = cv.clientWidth || innerWidth; H = cv.clientHeight || innerHeight; cv.width = W * D; cv.height = H * D; g.setTransform(D, 0, 0, D, 0, 0); draw(); wake(); }

export function startSky(el, land) {
  cv = el; g = cv.getContext('2d'); s.hour = clock(); s.land = land; if (still.matches) s.lift = 1;
  size(); new ResizeObserver(() => { if (cv.clientWidth !== W || cv.clientHeight !== H) size(); }).observe(cv);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { s.hour = clock(); if (s.mode === 'home' && !still.matches) s.lift = .25; wake(); draw(); } });
}
export function setSky({ mode, land, dim }) {
  if (mode && mode !== s.mode) { s.mode = mode; s.free = true; s.want = mode === 'home' ? 1 : DOWN; s.lift = still.matches || mode !== 'home' ? s.want : .3; }
  if (land) s.land = land; if (dim != null) { s.wantDim = dim; if (still.matches) s.dim = dim; }
  s.hour = clock(); draw(); wake();
}
export function breath(v) { s.free = false; s.lift = Math.max(0, Math.min(1, v)); if (still.matches) draw(); else wake(); }   // 0 is empty, 1 is full
// Glides there instead. Without a number the sun goes back down and waits behind the hills.
export function drift(v = DOWN) { s.free = true; s.want = v; if (still.matches) { s.lift = v; draw(); } else wake(); }
