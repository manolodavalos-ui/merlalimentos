/* Merkalimentos: funciona sin internet y se actualiza sola cuando hay conexión */
const CACHE = 'merkalimentos-v185';
/* La app (index.html) se pide siempre con la misma dirección, './': así el navegador la baja una sola vez aunque
   al actualizar la pidan a la vez la pantalla y esta copia. Se guarda como './index.html'. */
const APP = new URL('./', self.location).href;
const pedirApp = () => fetch(APP, {cache: 'no-cache'});
const ESPERA = 6000;
const bajarApp = () => pedirApp().then(async r => {
  if (!r.ok) throw new Error('app ' + r.status);
  const todo = await r.blob(), hacer = () => new Response(todo, {headers: {'Content-Type': 'text/html; charset=utf-8'}});
  try { await (await caches.open(CACHE)).put('./index.html', hacer()); } catch (_) {}
  return hacer();
});
const ARCHIVOS = ['./manifest.webmanifest', './icon-192-v2.png', './icon-512-v2.png', './icon-maskable-512-v2.png', './apple-touch-icon-v2.png', './logo-merkalimentos.svg', './fb/fb-app.js'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all([
    c.addAll(ARCHIVOS.map(u => new Request(u, {cache: 'no-cache'}))),
    pedirApp().then(r => { if (!r.ok) throw new Error('app ' + r.status); return c.put('./index.html', r); })
  ])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;   /* mapas y otros sitios: directo a internet */
  if (url.pathname.includes('/catalogo/')) return;   /* el catálogo de clientes tiene su propio funcionamiento */
  if (url.pathname.includes('/admin/')) return;   /* el backoffice web va directo a internet (no reemplaza la copia de la app) */
  if (url.pathname.includes('/quiero/')) return;   /* página pública Quiero ser cliente: va directo a internet */
  if (url.pathname.includes('/manual/')) {   /* manual de usuario: primero internet; sin señal, su propia copia (nunca reemplaza la de la app) */
    e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c2 = r.clone(); caches.open(CACHE).then(c => c.put(e.request, c2)); } return r; })
      .catch(() => caches.match(e.request, {ignoreSearch: true})));
    return;
  }
  /* Manifiesto e íconos: primero internet para que instalar y el ícono siempre usen lo más nuevo */
  if (/\.webmanifest$|icon[^/]*\.png$|logo[^/]*\.svg$/.test(url.pathname)) {
    e.respondWith(fetch(e.request, {cache: 'no-cache'}).then(r => { if (r.ok) { const c2 = r.clone(); caches.open(CACHE).then(c => c.put(e.request, c2)); } return r; })
      .catch(() => caches.match(e.request)));
    return;
  }
  if (e.request.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/')) {
    /* La app: primero internet (versión más nueva). Se entrega solo cuando bajó completa: antes, con señal débil,
       quedaba a medias en el inicio de sesión y no respondía. Si tarda más de ESPERA o falla, abre la copia guardada */
    const esApp = url.href.split(/[?#]/)[0] === APP || url.pathname === new URL('./index.html', APP).pathname;
    if (!esApp) { e.respondWith(fetch(e.request, {cache: 'no-cache'}).catch(() => caches.match('./index.html'))); return; }
    const nueva = bajarApp();
    e.waitUntil(nueva.catch(() => {}));   /* si se abrió la copia, la versión nueva se termina de bajar para la próxima vez */
    e.respondWith(caches.match('./index.html').then(copia => copia
      ? Promise.race([nueva, new Promise(ok => setTimeout(() => ok(copia), ESPERA))]).catch(() => copia)
      : nueva));
    return;
  }
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => { const copia = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); return res; })));
});
