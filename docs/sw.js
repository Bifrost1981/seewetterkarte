/* Seewetter-Karte: hält die App selbst offline bereit. Vorhersagen verwaltet app.js in derselben Datenbank.
   IndexedDB statt Cache-Speicher, weil Seewetter und EuroHelm unter derselben Adresse fremde Caches löschen. */
const FASSUNG = '9a3cc053';  // wird von werkzeug/fassung.py gesetzt
const DATEIEN = ['app.js', 'fonts/barlow-500.woff2', 'fonts/barlow-600.woff2', 'fonts/barlow-700.woff2', 'fonts/barlow-ext-500.woff2', 'fonts/barlow-ext-600.woff2', 'fonts/barlow-ext-700.woff2', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon.svg', 'index.html', 'land/kanaren.json', 'land/w-ostsee.json', 'manifest.webmanifest', 'stil.css'];   // ebenso
const basis = new URL('./', self.location).href;

const db = () => new Promise((ok, nein) => {
  const r = indexedDB.open('seewetterkarte', 1);
  r.onupgradeneeded = () => { for (const n of ['huelle', 'daten']) if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n); };
  r.onsuccess = () => ok(r.result); r.onerror = () => nein(r.error); r.onblocked = () => nein(Error('gesperrt'));
});
async function tu(art, f) {
  const d = await db();
  try {
    return await new Promise((ok, nein) => {
      const t = d.transaction('huelle', art), q = f(t.objectStore('huelle'));
      t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => nein(t.error);
    });
  } finally { d.close(); }
}

/* Erst alle Dateien laden, dann in einem Zug ablegen: nie eine halbe Fassung */
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const neu = await Promise.all(DATEIEN.map(async (n) => {
    const r = await fetch(basis + n, { cache: 'no-cache' });
    if (!r.ok) throw Error(n + ' ' + r.status);
    return [n, { typ: r.headers.get('content-type') || '', inhalt: await r.arrayBuffer() }];
  }));
  await tu('readwrite', (s) => { for (const [n, v] of neu) s.put(v, FASSUNG + '/' + n); });
  await self.skipWaiting();
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const k = await tu('readonly', (s) => s.getAllKeys());
  await tu('readwrite', (s) => { for (const n of k) if (!String(n).startsWith(FASSUNG + '/')) s.delete(n); });
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const q = e.request, u = q.url.split(/[?#]/)[0];
  if (q.method !== 'GET' || !u.startsWith(basis)) return;
  const n = u.slice(basis.length) || 'index.html';
  if (!DATEIEN.includes(n)) return;
  e.respondWith((async () => {
    const v = await tu('readonly', (s) => s.get(FASSUNG + '/' + n)).catch(() => null);
    return v ? new Response(v.inhalt, { headers: { 'content-type': v.typ } }) : fetch(q);
  })());
});
