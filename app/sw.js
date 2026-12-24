// Service worker de Filora: la app abre sin conexión con lo último que se vio.
// - /api/*           siempre a la red (datos en vivo y edición)
// - app y datos      red primero; si no hay conexión, la copia guardada
// - carteles/fuentes caché primero (no cambian), con límite de tamaño
const V = "filora-v130";
const BASE = ["./", "index.html", "styles.css", "nube.js", "app.js", "colecciones.js", "anio.js", "inicio.js", "descubrir.js", "estad.js", "juntos.js", "cines.js", "busqueda.js", "arranque.js", "premios-iconos.js", "extras.js", "mispremios.js", "premios.js", "premios-mas.js", "ficha-wd.js", "pagina.js", "episodios.js", "seriesde.js", "fichas.js", "explorar.js", "cartel.js", "listas.js", "persona.js", "test.js", "companias.js", "compdir.js", "colfiltros.js", "social.js", "salud.js", "movil.js", "manifest.webmanifest", "icon-192.png", "icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(V).then((c) => c.addAll(BASE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => !k.startsWith(V)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

async function redPrimero(req) {
  const c = await caches.open(V);
  try {
    const r = await fetch(req);
    if (r.ok) c.put(req, r.clone());
    return r;
  } catch (e) {
    return (await c.match(req, { ignoreSearch: true })) || (req.mode === "navigate" ? c.match("index.html") : Response.error());
  }
}
// la hoja de las letras de Google: la copia al momento (bloquea el primer pintado) y se renueva por detrás
async function copiaYRenueva(e) {
  const c = await caches.open(V), hit = await c.match(e.request);
  const red = fetch(e.request).then((r) => { if (r.ok || r.type === "opaque") c.put(e.request, r.clone()); return r; });
  if (!hit) return red;
  e.waitUntil(red.catch(() => {}));
  return hit;
}
async function cachePrimero(req) {
  const c = await caches.open(V + "-img");
  const hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok || r.type === "opaque") {
    c.put(req, r.clone());
    c.keys().then((ks) => ks.length > 600 && Promise.all(ks.slice(0, ks.length - 600).map((k) => c.delete(k))));
  }
  return r;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (u.origin === location.origin && u.pathname.startsWith("/api/")) return;
  if (req.destination === "image" || req.destination === "font" || u.hostname === "fonts.gstatic.com") return e.respondWith(cachePrimero(req));
  if (u.hostname === "fonts.googleapis.com") return e.respondWith(copiaYRenueva(e));
  if (u.origin === location.origin || u.hostname === "raw.githubusercontent.com") return e.respondWith(redPrimero(req));
});
