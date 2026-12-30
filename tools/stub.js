// A tiny stand-in for the browser, so the tests can tap through real screens and break the storage on purpose.
class El extends EventTarget {
  constructor(tag) {
    super(); Object.assign(this, { tagName: tag, childNodes: [], attrs: {}, className: '', style: { setProperty() {} }, dataset: {}, own: '', parent: null });
    const names = () => this.className.split(' ').filter(Boolean);
    this.classList = { add: (...c) => { this.className = [...new Set([...names(), ...c])].join(' '); }, remove: (...c) => { this.className = names().filter(x => !c.includes(x)).join(' '); }, toggle(c, v) { v ? this.add(c) : this.remove(c); }, contains: c => names().includes(c) };
  }
  get children() { return this.childNodes; }
  get isConnected() { return true; }
  append(...kids) { for (const k of kids) { const n = k instanceof El ? k : Object.assign(new El('#text'), { own: String(k) }); n.parent = this; this.childNodes.push(n); } }
  replaceChildren(...kids) { this.childNodes = []; this.own = ''; this.append(...kids); }
  remove() { if (this.parent) this.parent.childNodes = this.parent.childNodes.filter(c => c !== this); this.parent = null; }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k.startsWith('data-')) this.dataset[k.slice(5)] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  toggleAttribute() {}
  get textContent() { return this.own + this.childNodes.map(c => c.textContent).join(''); }
  set textContent(v) { this.childNodes = []; this.own = v; }
  focus() { document.activeElement = this; } blur() {} load() {} pause() {} play() { return Promise.resolve(); }
  click() { if (!this.disabled) this.dispatchEvent(new Event('click')); }
  all() { return [this, ...this.childNodes.flatMap(c => c.all())]; }
  querySelector(q) { const want = q.split(','); return this.all().slice(1).find(n => want.some(w => w[0] === '.' ? n.classList.contains(w.slice(1)) : n.tagName === w)) ?? null; }
  getContext() { return new Proxy({}, { get: (o, k) => k in o ? o[k] : () => ({ addColorStop() {} }), set: (o, k, v) => (o[k] = v, true) }); }
  showModal() { this.open = true; } close() { this.open = false; this.dispatchEvent(new Event('close')); }
}
export const els = Object.fromEntries(['stage', 'shell', 'sky', 'view', 'tabs', 'toast'].map(id => [id, new El(id)]));
export const lock = { held: 0 }, streams = [], log = [], net = { up: true, asked: 0 };
export const nav = { language: 'en-CA', audioSession: { type: 'auto' }, mediaDevices: {}, wakeLock: { request: async () => { lock.held++; let on = true; return { release: async () => { if (on) lock.held--; on = false; } }; } } };
const doc = Object.assign(new El('document'), { hidden: false, body: new El('body'), documentElement: new El('html'), activeElement: null, createElement: t => new El(t), createElementNS: (_, t) => new El(t) });
export const hide = v => { doc.hidden = v; doc.dispatchEvent(new Event('visibilitychange')); };
let clock = 0, frames = [], n = 0; const now = Date.now.bind(Date); Date.now = () => now() + clock;
const dial = () => ({ value: 0, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
export const played = [];                                                       // every sound that was started: [when, what]
const node = () => ({ type: '', frequency: dial(), gain: dial(), connect() {}, start(at) { played.push([at, this.buffer?.name ?? (this.loop ? 'loop' : 'bell'), this]); }, stop(when) { if (when === undefined) this.off = true; } });
export function browser({ boot = false } = {}) {
  doc.getElementById = id => id === 'sky' && !boot ? null : els[id];
  Object.assign(globalThis, { document: doc, window: globalThis, matchMedia: () => ({ matches: false }), location: { protocol: 'http:', search: '' }, getComputedStyle: () => ({ fontSize: '17px' }), devicePixelRatio: 2, innerWidth: 390, innerHeight: 844,
    ResizeObserver: class { observe() {} }, requestAnimationFrame: f => { frames.push([++n, f]); return n; }, cancelAnimationFrame: id => { frames = frames.filter(x => x[0] !== id); },
    Audio: class extends El { constructor() { super('audio'); } }, fetch: async url => { const ok = net.up && /^voice\/lines\.bin\?v=[0-9a-f]{16}$/.test(url); net.asked++; return { ok, status: ok ? 200 : 404, arrayBuffer: async () => new ArrayBuffer(4e6) }; },
    // Like a real phone: starting and stopping takes a moment, and its clock stands still while it is stopped.
    AudioContext: class { state = 'suspended'; destination = {}; sum = 0; from = 0; get currentTime() { return this.sum + (this.state === 'running' ? (Date.now() - this.from) / 1000 : 0); } createGain = node; createOscillator = node; createBufferSource = node; createBuffer = (_, n, rate) => ({ duration: n / rate, copyToChannel() {} });
      decodeAudioData = async b => ({ duration: b.byteLength * 8 / 40000, name: b.byteLength });
      resume() { log.push(`resume as ${nav.audioSession.type}`); return new Promise(ok => setImmediate(() => { if (this.state !== 'running') { this.from = Date.now(); this.state = 'running'; } ok(); })); }
      suspend() { log.push('suspend'); return new Promise(ok => setImmediate(() => { this.sum = this.currentTime; this.state = 'suspended'; ok(); })); } },
    MediaRecorder: class { state = 'inactive'; mimeType = 'audio/mp4'; start() { this.state = 'recording'; } stop() { if (this.state === 'inactive') return; this.state = 'inactive'; this.ondataavailable?.({ data: new Blob(['x']) }); queueMicrotask(() => this.onstop?.()); } } });
  Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true });
  nav.mediaDevices.getUserMedia = async () => { await wait(40); const t = { live: true, stop() { this.live = false; } }; streams.push(t); return { getTracks: () => [t] }; };
}
export const wait = ms => new Promise(ok => setTimeout(ok, ms));
export const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(ok => setImmediate(ok)); };
export const later = async secs => { clock += secs * 1000; const run = frames; frames = []; for (const [, f] of run) f(0); await settle(); };      // moves the real clock on
export const button = (t, root = els.stage) => root.all().find(x => (x.tagName === 'button' || x.tagName === 'a') && (x.textContent.startsWith(t) || x.attrs['aria-label'] === t));
export const tap = async (t, root) => { const b = button(t, root); if (!b) throw new Error(`No "${t}" on: ${(root ?? els.stage).textContent}`); b.click(); await settle(); };
export const field = () => els.stage.all().find(x => x.classList.contains('field'));
export const sheets = () => doc.body.childNodes.filter(x => x.tagName === 'dialog' && x.open);

// Storage in memory, failing in the same order a real one does.
export const disk = {}, fail = { open: 0, dead: 0, full: false }; const soon = f => setTimeout(f, 0);
export function storage() {
  let made = false;
  const db = { objectStoreNames: { contains: x => x in disk }, close() {}, createObjectStore: (name, { keyPath }) => { disk[name] = { keyPath, rows: new Map() }; },
    transaction() {
      if (fail.dead > 0) { fail.dead--; throw new DOMException('closing', 'InvalidStateError'); }
      const tx = { error: null, todo: [], waiting: 0, off: false, commit() {}, abort() { tx.off = true; soon(() => tx.onabort?.()); } };
      const ask = fn => { const q = {}; tx.waiting++; soon(() => {
        if (tx.off) return;
        try { q.result = fn(); q.onsuccess?.(); } catch (e) { q.error = e; q.onerror?.(); tx.onerror?.(); tx.off = true; tx.error = e; soon(() => tx.onabort?.()); return; }
        if (!--tx.waiting) soon(() => { if (!tx.waiting && !tx.off) { tx.todo.forEach(f => f()); tx.oncomplete?.(); } });
      }); return q; };
      tx.objectStore = s => ({ get: k => ask(() => structuredClone(disk[s].rows.get(k))), getAll: () => ask(() => [...disk[s].rows.values()].map(v => structuredClone(v))), clear: () => ask(() => { tx.todo.push(() => disk[s].rows.clear()); }), delete: k => ask(() => { tx.todo.push(() => disk[s].rows.delete(k)); }),
        put: v => { v = structuredClone(v); return ask(() => { if (fail.full) throw new DOMException('full', 'QuotaExceededError'); tx.todo.push(() => disk[s].rows.set(v[disk[s].keyPath], v)); }); } });
      return tx;
    } };
  globalThis.indexedDB = { open() { const q = {}; soon(() => { if (fail.open > 0) { fail.open--; q.error = new DOMException('lost', 'UnknownError'); q.onerror?.(); return; } q.result = db; if (!made) { made = true; q.onupgradeneeded?.(); } q.onsuccess?.(); }); return q; } };
}
