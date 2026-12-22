// Lógica pura de la base de datos de Filora (sin dependencias de Netlify),
// compartida por las funciones de Vercel y Netlify y por las pruebas (node tests/api.test.mjs).


export const COLECCIONES = { peliculas: "p", series: "s", pendientes: "w" };

export const ahora = () => new Date().toISOString().slice(0, 19);

// Ids con fecha y hora: únicos aunque se añadan a la vez desde el PC y desde el móvil.
export function nuevoId(prefijo) {
  const d = new Date();
  const p = (n, l = 2) => String(n).padStart(l, "0");
  const t = `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`;
  return `${prefijo}${t}${p(Math.floor(Math.random() * 1e6), 6)}`;
}

function limpiar(db) {
  const { estado, config, ...resto } = db;
  return resto;
}

// Fusiona dos versiones: por cada elemento gana la modificación más reciente;
// los borrados (con su fecha) eliminan versiones más antiguas.
export function fusionar(base, entrante) {
  base = limpiar(base);
  entrante = limpiar(entrante);
  const borrados = { ...(base.borrados || {}) };
  for (const [id, t] of Object.entries(entrante.borrados || {})) {
    if (!borrados[id] || t > borrados[id]) borrados[id] = t;
  }
  const out = { ...entrante, ...base, borrados };
  for (const col of Object.keys(COLECCIONES)) {
    const mapa = new Map();
    for (const it of (base[col]) || []) mapa.set(it.id, it);
    for (const it of (entrante[col]) || []) {
      const actual = mapa.get(it.id);
      if (!actual || (it.mod || "") > (actual.mod || "")) mapa.set(it.id, it);
    }
    out[col] = [...mapa.values()].filter((it) => !(borrados[it.id] && borrados[it.id] >= (it.mod || "")));
  }
  // preferencias (p. ej. tus cines): gana la versión modificada más tarde
  const pb = base.preferencias, pe = entrante.preferencias;
  if (pb || pe) out.preferencias = !pb ? pe : !pe ? pb : ((pe.mod || "") > (pb.mod || "") ? pe : pb);
  out.actualizado = ahora();
  return out;
}

// solo lo que llega y bien formado: tus cines (hasta 12) y tu test de gustos ({v, w: {clave: -2…2}, fecha})
export function preferenciasValidas(b = {}) {
  const out = {};
  if (Array.isArray(b.cines)) out.cines = b.cines.filter((c) => c && c.id).slice(0, 12);
  if (Array.isArray(b.plataformas)) out.plataformas = b.plataformas.filter((x) => typeof x === "string" && /^[a-z0-9]{2,4}$/.test(x)).slice(0, 20);
  if ("gustos" in b) {
    const g = b.gustos;
    if (g === null) out.gustos = null;
    else if (g && typeof g.w === "object") {
      const w = {};
      for (const [k, x] of Object.entries(g.w).slice(0, 200)) if (typeof x === "number" && x) w[String(k).slice(0, 60)] = Math.max(-2, Math.min(2, Math.round(x)));
      out.gustos = { v: 2, w, fecha: String(g.fecha || "").slice(0, 10) };
    }
  }
  if (Array.isArray(b.listas)) out.listas = listasValidas(b.listas);
  // Personalizar con tu cuenta: {t: fecha ISO, d: {...}} (máx. 40 KB)
  const pz = b.personalizar;
  if (pz && typeof pz === "object" && pz.d && typeof pz.d === "object" && !Array.isArray(pz.d) && JSON.stringify(pz).length <= 40000) out.personalizar = { t: String(pz.t || "").slice(0, 40), d: pz.d };
  return out;
}
// tus listas (sección Listas): hasta 60, cada una con hasta 500 películas {t, a, tt, q, fa, poster, add}
export function listasValidas(L) {
  const txt = (x, n) => String(x ?? "").slice(0, n);
  const out = [];
  for (const l of L.slice(0, 60)) {
    if (!l || typeof l !== "object" || !String(l.nombre || "").trim()) continue;
    const items = [];
    for (const it of (Array.isArray(l.items) ? l.items : []).slice(0, 500)) {
      if (!it || typeof it !== "object" || !String(it.t || "").trim()) continue;
      const x = { t: txt(it.t, 200) };
      if (Number.isInteger(it.a)) x.a = it.a;
      for (const [k, n] of [["tt", 14], ["q", 14], ["fa", 10], ["poster", 400], ["add", 10], ["por", 24]]) if (it[k]) x[k] = txt(it[k], n);
      items.push(x);
    }
    const o = { id: txt(l.id, 24) || `l${out.length}`, nombre: txt(l.nombre, 80).trim(), desc: txt(l.desc, 300), items, creada: txt(l.creada, 10), mod: txt(l.mod, 25) };
    // compartida con amigos (pueden añadir y quitar) y privada (no sale en tu perfil)
    if (Array.isArray(l.colab)) { const c = [...new Set(l.colab.map((u) => String(u || "").toLowerCase()).filter((u) => /^[a-z0-9._-]{3,24}$/.test(u)))].slice(0, 20); if (c.length) o.colab = c; }
    if (l.privada) o.privada = true;
    out.push(o);
  }
  return out;
}
export function guardarPreferencias(db, datos) {
  db.preferencias = { ...(db.preferencias || {}), ...datos, mod: ahora() };
  db.actualizado = ahora();
  return db.preferencias;
}

// Cines pedidos por alguien (anónimo o con cuenta): { id: "AAAA-MM-DD" de la última vez }.
export function anotarDemanda(demanda, ids, hoy = ahora().slice(0, 10)) {
  const out = { ...(demanda || {}) };
  for (const id of ids) out[id] = hoy;
  const limite = new Date(Date.parse(hoy) - 45 * 864e5).toISOString().slice(0, 10);
  for (const [id, d] of Object.entries(out)) if (d < limite) delete out[id];
  return out;
}
export function cinesActivos(demanda, hoy = ahora().slice(0, 10), dias = 30) {
  const limite = new Date(Date.parse(hoy) - dias * 864e5).toISOString().slice(0, 10);
  return Object.entries(demanda || {}).filter(([, d]) => d >= limite).sort((a, b) => b[1].localeCompare(a[1])).map(([id]) => +id);
}
export const idsCineValidos = (ids) =>
  Array.isArray(ids) ? [...new Set(ids.map(Number).filter((n) => Number.isInteger(n) && n > 0 && n < 1e6))].slice(0, 12) : [];

export function crear(db, col, datos) {
  const item = { ...datos, id: nuevoId(COLECCIONES[col]), mod: ahora() };
  if (!item["añadido"]) item["añadido"] = item.mod;
  if (col === "peliculas") {
    item.ids = item.ids || {};
    item.taquilla = item.taquilla || {};
    item.origen = item.origen || "web";
  }
  const desde = item.desdePendiente;
  delete item.desdePendiente;
  (db[col]).push(item);
  if (col === "peliculas" && desde) borrar(db, "pendientes", desde);
  db.actualizado = ahora();
  return item;
}

export function actualizar(db, col, id, datos) {
  const item = (db[col]).find((x) => x.id === id);
  if (!item) return null;
  const { id: _ignorado, ...resto } = datos;
  Object.assign(item, resto, { mod: ahora() });
  db.actualizado = ahora();
  return item;
}

export function borrar(db, col, id) {
  db[col] = (db[col]).filter((x) => x.id !== id);
  db.borrados = { ...(db.borrados || {}), [id]: ahora() };
  db.actualizado = ahora();
}

// Comparación en tiempo constante para no dar pistas del PIN.
export function pinValido(dado, correcto) {
  if (!correcto || !dado || correcto.length < 4) return false;
  let diff = dado.length ^ correcto.length;
  for (let i = 0; i < Math.max(dado.length, correcto.length); i++) {
    diff |= (dado.charCodeAt(i) || 0) ^ (correcto.charCodeAt(i) || 0);
  }
  return diff === 0;
}
