/* Merkalimentos: funciona sin internet y se actualiza sola cuando hay conexión */
const CACHE = 'merkalimentos-v186';
/* La app (index.html) se pide siempre con la misma dirección, './': así el navegador la baja una sola vez aunque
   al actualizar la pidan a la vez la pantalla y esta copia. Se guarda como './index.html'. */
const APP = new URL('./', self.location).href;
const pedirApp = () => fetch(APP, {cache: 'no-cache'});
const ESPERA = 6000;
/* sosmkt: cada versión que llega se guarda aparte (VERS), para poder regresar sin internet. Este guardado nunca debe
   impedir que la app abra: si falla, se sigue igual. "fija" = versión elegida en sosmkt; mientras exista, no se actualiza. */
const VERS = 'mkt-versiones';
const clave = x => new URL('./__v/' + x, self.location).href;
const leerV = async (k, d) => { try { const r = await (await caches.open(VERS)).match(clave(k)); return r ? await r.json() : d; } catch (_) { return d; } };
const html = b => new Response(b, {headers: {'Content-Type': 'text/html; charset=utf-8'}});
let filaV = Promise.resolve();
const enFila = fn => (filaV = filaV.then(fn).catch(() => {}));
/* resp: la app completa; de: nombre de la copia de donde salen sus archivos; uso: se acaba de abrir */
const guardarVersion = (resp, de, uso) => enFila(async () => {
  const b = await resp.blob(), t = await b.text(), v = (t.match(/const APP_VERSION = '([\d.]+)'/) || [])[1];
  if (!v || !/<\/html>\s*$/.test(t)) return;   /* incompleta o de otra cosa: no se guarda */
  const c = await caches.open(VERS), hoy = new Date().toISOString(), dia = new Date().toLocaleDateString('sv'), ya = await c.match(clave(v));
  if (!ya || (await ya.blob()).size !== b.size) {
    await c.put(clave(v), html(b));
    const fb = await (await caches.open(de)).match('./fb/fb-app.js'); if (fb) await c.put(clave(v + '/fb-app.js'), fb);
  }
  let ls = await leerV('lista', []), x = ls.find(y => y.v === v);
  if (!x) ls.push(x = {v, f: hoy, dias: 0});
  if (uso && x.dia !== dia) { x.dia = dia; x.dias++; }
  /* Se conservan las 3 últimas que llegaron, la que más días se ha usado y la fija */
  const fija = await leerV('fija', null), nuevas = [...ls].sort((p, q) => q.f.localeCompare(p.f)).slice(0, 3), firme = [...ls].sort((p, q) => q.dias - p.dias)[0];
  const sobra = ls.filter(y => !nuevas.includes(y) && y !== firme && y.v !== (fija && fija.v)); ls = ls.filter(y => !sobra.includes(y));
  await c.put(clave('lista'), new Response(JSON.stringify(ls)));
  for (const y of sobra) { await c.delete(clave(y.v)); await c.delete(clave(y.v + '/fb-app.js')); }
});
const versionFija = async archivo => { try { const f = await leerV('fija', null); return f ? await (await caches.open(VERS)).match(clave(f.v + archivo)) : null; } catch (_) { return null; } };
const bajarApp = () => pedirApp().then(async r => {
  if (!r.ok) throw new Error('app ' + r.status);
  const todo = await r.blob(), hacer = () => new Response(todo, {headers: {'Content-Type': 'text/html; charset=utf-8'}});
  try { await (await caches.open(CACHE)).put('./index.html', hacer()); } catch (_) {}
  guardarVersion(hacer(), CACHE);
  return hacer();
});
const ARCHIVOS = ['./manifest.webmanifest', './icon-192-v2.png', './icon-512-v2.png', './icon-maskable-512-v2.png', './apple-touch-icon-v2.png', './logo-merkalimentos.svg', './fb/fb-app.js'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all([
    c.addAll(ARCHIVOS.map(u => new Request(u, {cache: 'no-cache'}))),
    pedirApp().then(r => { if (!r.ok) throw new Error('app ' + r.status); return c.put('./index.html', r); })
  ])).then(async () => {
    /* antes de reemplazar: se guarda la versión que ya tenía este celular, y también la nueva */
    try { for (const k of (await caches.keys()).filter(k => k.startsWith('merkalimentos-v') && k !== CACHE).concat(CACHE)) { const r = await (await caches.open(k)).match('./index.html'); if (r) await guardarVersion(r, k); } } catch (_) {}
  }).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('merkalimentos-v') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
/* sosmkt pregunta si esta copia ya sabe guardar y fijar versiones */
self.addEventListener('message', e => { if (e.data && e.data.sos === 'estado' && e.ports[0]) e.ports[0].postMessage({sos: 1, cache: CACHE}); });
async function abrirApp(e) {
  const usada = r => { try { e.waitUntil(guardarVersion(r.clone(), CACHE, true)); } catch (_) {} return r; };
  const f = await versionFija(''); if (f) return usada(f);
  const nueva = bajarApp();
  e.waitUntil(nueva.catch(() => {}));   /* si se abrió la copia, la versión nueva se termina de bajar para la próxima vez */
  const copia = await caches.match('./index.html');
  return usada(await (copia ? Promise.race([nueva, new Promise(ok => setTimeout(() => ok(copia), ESPERA))]).catch(() => copia) : nueva));
}
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;   /* mapas y otros sitios: directo a internet */
  if (url.pathname.includes('/catalogo/')) return;   /* el catálogo de clientes tiene su propio funcionamiento */
  if (url.pathname.includes('/admin/')) return;   /* el backoffice web va directo a internet (no reemplaza la copia de la app) */
  if (url.pathname.includes('/sosmkt/')) return;   /* sosmkt tiene su propio funcionamiento: debe abrir aunque la app falle */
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
    e.respondWith(abrirApp(e));
    return;
  }
  const deFija = url.pathname.endsWith('/fb/fb-app.js') ? versionFija('/fb-app.js') : Promise.resolve(null);
  e.respondWith(deFija.then(f => f || caches.match(e.request)).then(r => r || fetch(e.request).then(res => { const copia = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); return res; })));
});
