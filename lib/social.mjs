// Filora social: correo de la cuenta, enlace para cambiar la contraseña, perfiles públicos o privados,
// seguir a otros (amigos = os seguís los dos), recomendaciones y listas compartidas.
// Funciones puras (sin Blob): las usa api/filora.js y las prueba tests/social.test.mjs.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export function normalizarCorreo(c) {
  const n = String(c || "").trim().toLowerCase();
  return n.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(n) ? n : null;
}
export const hashCorreo = (c) => createHash("sha256").update(c).digest("hex").slice(0, 40);

// ---- enlace para cambiar la contraseña: firmado, 1 hora, y vale una sola vez (lleva un trozo de la contraseña actual)
const firmaR = (datos, secreto) => createHmac("sha256", secreto + "|restablecer").update(datos).digest("base64url");
const huella = (claveHash) => createHash("sha256").update(String(claveHash)).digest("base64url").slice(0, 16);
export const MINUTOS_ENLACE = 60;
export function tokenRestablecer(usuario, claveHash, secreto, ahora = Date.now()) {
  const datos = Buffer.from(JSON.stringify({ u: usuario, h: huella(claveHash), exp: ahora + MINUTOS_ENLACE * 6e4 })).toString("base64url");
  return `${datos}.${firmaR(datos, secreto)}`;
}
// { u } si el enlace es bueno, no ha caducado y la contraseña no ha cambiado desde que se pidió
export function leerTokenRestablecer(token, claveHashActual, secreto, ahora = Date.now()) {
  const [datos, f] = String(token || "").split(".");
  if (!datos || !f) return null;
  const a = Buffer.from(f), b = Buffer.from(firmaR(datos, secreto));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const d = JSON.parse(Buffer.from(datos, "base64url").toString());
    if (!(d.exp > ahora) || (claveHashActual != null && d.h !== huella(claveHashActual))) return null;
    return { u: d.u };
  } catch (e) {
    return null;
  }
}
export const usuarioDeToken = (token) => { try { return JSON.parse(Buffer.from(String(token).split(".")[0], "base64url").toString()).u || null; } catch (e) { return null; } };

// ---- lo que otros ven de tu colección (sin dónde la viste ni datos internos)
const CAMPOS = ["titulo", "tituloOriginal", "anio", "nota", "fechaVisto", "añadido", "generos", "director", "pais", "duracion", "poster", "imdbNota", "favorita", "resena"];
export function perfilDe(db, cuenta = {}) {
  const pelis = (db.peliculas || []).map((p) => {
    const x = { id: p.id };
    for (const k of CAMPOS) if (p[k] != null && p[k] !== "" && !(Array.isArray(p[k]) && !p[k].length)) x[k] = p[k];
    const ids = {};
    for (const k of ["imdb", "wikidata", "filmaffinity"]) if (p.ids && p.ids[k]) ids[k] = p.ids[k];
    if (Object.keys(ids).length) x.ids = ids;
    if (p.notasWeb) x.notasWeb = p.notasWeb;
    return x;
  });
  const prefs = db.preferencias || {};
  return {
    usuario: cuenta.usuario, nombre: cuenta.nombre || "", publico: cuenta.publico === true, desde: (cuenta.creado || "").slice(0, 10),
    peliculas: pelis,
    series: (db.series || []).map((s) => ({ id: s.id, titulo: s.titulo, anio: s.anio, nota: s.nota, poster: s.poster })),
    pendientes: (db.pendientes || []).slice(0, 300).map((w) => ({ titulo: w.titulo, anio: w.anio, poster: w.poster, ids: w.ids })),
    listas: (prefs.listas || []).filter((l) => !l.privada),
  };
}
// Solo el nombre y las cifras (cuenta privada que no te ha aceptado)
export function resumenDe(db, cuenta = {}) {
  const notas = (db.peliculas || []).map((p) => p.nota).filter((n) => n != null);
  return { usuario: cuenta.usuario, nombre: cuenta.nombre || "", publico: cuenta.publico === true, desde: (cuenta.creado || "").slice(0, 10),
    n: (db.peliculas || []).length, media: notas.length ? Math.round((notas.reduce((a, b) => a + b, 0) / notas.length) * 10) / 10 : null };
}

// ---- seguir
export const socialVacio = () => ({ siguiendo: {}, seguidores: {}, solicitudes: {}, enviadas: {}, buzon: [], listasCon: [] });
export const socialNormal = (s) => ({ ...socialVacio(), ...(s || {}) });
export function relacion(yo, otro) {
  const sigo = !!yo.siguiendo[otro], meSigue = !!yo.seguidores[otro];
  return { sigo, meSigue, pendiente: !!yo.enviadas[otro], meLoPide: !!yo.solicitudes[otro], amigos: sigo && meSigue };
}
export const amigosDe = (s) => Object.keys(s.siguiendo).filter((u) => s.seguidores[u]);
// ¿puede `quien` ver la colección de `cuenta`? Pública: todos. Privada: ella misma y quien la sigue (aceptado).
// Las cuentas nuevas son públicas; las de antes (sin el campo) siguen privadas hasta que su dueño lo cambie.
export const puedeVer = (cuenta, socialDueno, quien) => cuenta.publico === true || quien === cuenta.usuario || !!(quien && socialDueno.seguidores[quien]);

export function recomendacionValida(b = {}) {
  const p = b.peli || {};
  const t = String(p.titulo || "").trim().slice(0, 200);
  if (!t) return null;
  const peli = { titulo: t };
  if (Number.isInteger(p.anio)) peli.anio = p.anio;
  for (const [k, n] of [["poster", 400], ["director", 120]]) if (p[k]) peli[k] = String(p[k]).slice(0, n);
  const ids = {};
  for (const k of ["imdb", "wikidata", "filmaffinity"]) if (p.ids && /^[\w]{1,14}$/.test(p.ids[k] || "")) ids[k] = p.ids[k];
  if (Object.keys(ids).length) peli.ids = ids;
  return { peli, msg: String(b.msg || "").slice(0, 500), nota: typeof b.nota === "number" ? b.nota : null };
}
