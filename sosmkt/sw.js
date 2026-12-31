/* sosmkt: abre siempre desde su propia copia, con o sin internet; si hay red, la renueva para la próxima vez.
   No depende del funcionamiento de la app de venta ni toca sus copias. */
const CACHE = 'sosmkt-v1';
const ARCHIVOS = ['./index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS.map(u => new Request(u, {cache: 'no-cache'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('sosmkt-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || !u.href.startsWith(self.registration.scope)) return;
  const que = e.request.mode === 'navigate' ? './index.html' : u.origin + u.pathname;
  const red = fetch(que, {cache: 'no-cache'}).then(async r => {
    if (!r.ok) return r;
    if (que !== './index.html' || (await r.clone().text()).includes('<!-- sosmkt completo -->')) await (await caches.open(CACHE)).put(que, r.clone());
    return r;
  });
  e.waitUntil(red.catch(() => {}));
  e.respondWith(caches.open(CACHE).then(c => c.match(que)).then(r => r || red));
});
