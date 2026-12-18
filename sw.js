// Prvo mreža, pa keš: kad ima interneta dete uvek dobija najnovija pitanja,
// a kad nema, radi ono što je ranije skinuto.
const KES = 'skolica-v4';
const OSNOVA = [
  './', 'index.html', 'style.css', 'logika.js', 'app.js',
  'manifest.webmanifest', 'ikonice/ikonica-180.png', 'ikonice/ikonica-512.png', 'data/index.json',
  'fonts/andika-400-cyrillic.woff2', 'fonts/andika-700-cyrillic.woff2', 'fonts/andika-400i-cyrillic.woff2',
  'fonts/andika-400-latin.woff2', 'fonts/andika-700-latin.woff2', 'fonts/andika-400i-latin.woff2',
  'fonts/andika-400-latin-ext.woff2', 'fonts/andika-700-latin-ext.woff2', 'fonts/andika-400i-latin-ext.woff2',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(KES).then((c) => c.addAll(OSNOVA)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((k) => Promise.all(k.filter((x) => x !== KES).map((x) => caches.delete(x))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then((odg) => {
        if (odg.ok) {
          const kopija = odg.clone();
          caches.open(KES).then((c) => c.put(req.url.split('?')[0], kopija));
        }
        return odg;
      })
      .catch(() => caches.match(req.url.split('?')[0], { ignoreSearch: true })
        .then((r) => r || (req.mode === 'navigate' ? caches.match('index.html') : Response.error()))),
  );
});
