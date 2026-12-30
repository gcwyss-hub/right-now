// Everything stays in IndexedDB on this device. The site can share its origin with other sites, so the name is specific.
const DB = 'right-now-db', VERSION = 1, APP = 'right-now';
export const STORES = { kv: 'k', log: 'id', proof: 'id', future: 'id', notes: 'id' };
let opening, ready;

const wrap = req => new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error); });
function open() {
  return opening ??= new Promise((ok, no) => {
    const req = indexedDB.open(DB, VERSION);
    req.onupgradeneeded = () => { for (const [name, keyPath] of Object.entries(STORES)) if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name, { keyPath }); };
    req.onsuccess = () => {
      const drop = () => { opening = ready = null; };
      req.result.onversionchange = () => { req.result.close(); drop(); };
      req.result.onclose = drop;
      ok(ready = req.result);
    };
    req.onerror = () => { opening = ready = null; no(req.error); };
  });
}
// A connection that iOS closed in the background is dropped and opened again.
async function begin(names, mode) { const db = ready ?? await open(); try { return db.transaction(names, mode); } catch { opening = ready = null; return (await open()).transaction(names, mode); } }
// Resolves only once the transaction has committed, so "saved" on screen means saved on disk.
async function write(names, fn) {
  const tx = await begin(names, 'readwrite');
  const done = new Promise((ok, no) => { tx.oncomplete = () => ok(); tx.onabort = () => no(tx.error ?? new Error('That could not be saved.')); });
  try { fn(tx); } catch (e) { tx.abort(); await done.catch(() => {}); throw e; }
  tx.commit?.(); await done;
}
export const get = async (store, key) => wrap((await begin(store)).objectStore(store).get(key));
export const all = async store => wrap((await begin(store)).objectStore(store).getAll());
export const put = (store, value) => write([store], tx => tx.objectStore(store).put(value));
// `gone` is a list of [store, id] to delete in the same step.
export const putMany = (rows, gone = []) => write([...new Set([...rows, ...gone].map(r => r[0]))], tx => { for (const [s, id] of gone) tx.objectStore(s).delete(id); for (const [s, v] of rows) tx.objectStore(s).put(v); });
export const remove = (store, key) => write([store], tx => tx.objectStore(store).delete(key));

const to64 = buf => { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const from64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;

export async function exportAll() {
  const data = {};
  for (const name of Object.keys(STORES)) data[name] = await all(name);
  data.future = data.future.map(f => f.audio ? { ...f, audio: to64(f.audio) } : f);
  return { app: APP, version: VERSION, savedAt: new Date().toISOString(), data };
}
const obj = v => !!v && typeof v === 'object' && !Array.isArray(v), str = v => v == null || typeof v === 'string';
const SOUND = {
  kv: r => r.k !== 'me' || obj(r.v), log: r => Number.isFinite(r.at) && typeof r.moment === 'string',
  proof: r => Number.isFinite(r.at) && typeof r.text === 'string', future: r => Number.isFinite(r.at) && str(r.text) && str(r.audio) && (r.text || r.audio),
  notes: r => typeof r.text === 'string',
};
export function checkBackup(b) {
  if (b?.app !== APP || !obj(b.data)) throw new Error('This file is not a Right Now backup.');
  if (b.version > VERSION) throw new Error('This backup came from a newer version. Update the app first.');
  for (const [name, rows] of Object.entries(b.data)) {
    if (!(name in STORES) || !Array.isArray(rows) || rows.some(r => !obj(r) || typeof r[STORES[name]] !== 'string' || !SOUND[name](r))) throw new Error('This backup is damaged, so nothing was changed.');
  }
  return b;
}
// One transaction: either the whole backup goes in or nothing changes.
export async function importAll(b) {
  const { data } = checkBackup(b), rows = { ...data };
  if (rows.future) rows.future = rows.future.map(f => f.audio ? { ...f, audio: from64(f.audio) } : f);
  const names = Object.keys(rows); if (!names.length) return;
  await write(names, tx => { for (const n of names) { const s = tx.objectStore(n); s.clear(); for (const r of rows[n]) s.put(r); } });
}
export const eraseAll = () => write(Object.keys(STORES), tx => { for (const n of Object.keys(STORES)) tx.objectStore(n).clear(); });
