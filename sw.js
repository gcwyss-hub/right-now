// Opens with no signal, and never mixes files from two versions.
// tools/stamp.mjs fills in the list. Every file must match its hash before a new version is used, because
// GitHub Pages can keep serving an old copy for about ten minutes after a push.
const FILES = {"css/app.css":"6a1ef4888c6acbea","icons/icon-180.png":"2c793a4c7b8cdbeb","icons/icon-192.png":"380cd7ec1dd5fb87","icons/icon-512.png":"b80a7598644d0095","index.html":"bc04ae252e41b5de","js/flows.js":"6c11b5254f7aecba","js/library.js":"fd44c86c1ce9551c","js/main.js":"d2c563f45b4df69c","js/me.js":"bfd7cdcf09bc4899","js/now.js":"f3700d30d69b16ac","js/person.js":"b354ddfeaa9fc3a1","js/protocols.js":"a8e6ea9f48a5151e","js/session.js":"586c478bddcbe10c","js/sky.js":"da2602965b16748a","js/sound.js":"490a79637eb5ac8a","js/store.js":"b3479156a923c917","js/tones.js":"d365f2aa4942ff07","js/ui.js":"515b619b448ad755","js/voice.js":"2f501031fdf4d2a2","manifest.webmanifest":"3be52186f575115b","voice/lines.bin":"4bdf71538983ee89"};
const VERSION = 'eed377364103f005'; /*version*/
const PREFIX = 'right-now-', BOX = PREFIX + VERSION;

const sha = async buf => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16);

self.addEventListener('install', e => e.waitUntil((async () => {
  const had = await caches.has(BOX), box = await caches.open(BOX);
  try {
    await Promise.all(Object.entries(FILES).map(async ([path, hash]) => {
      const res = await fetch(new Request(path, { cache: 'reload' }));
      if (!res.ok) throw new Error(`${path}: ${res.status}`);
      if (await sha(await res.clone().arrayBuffer()) !== hash) throw new Error(`${path}: not the new version yet`);
      await box.put(path, res);
    }));
  } catch (err) { if (!had) await caches.delete(BOX); throw err; }                                          // the same name means the same files, so it may be the copy in use
})()));

// Other sites share this origin, so only this app's own caches are ever removed.
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== BOX) await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('message', e => { if (e.data === 'update-now') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), scope = new URL(self.registration.scope);
  if (e.request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const key = e.request.mode === 'navigate' ? scope.href + 'index.html' : url.origin + url.pathname;
  e.respondWith(caches.open(BOX).then(b => b.match(key)).then(hit => hit || fetch(e.request)));
});
