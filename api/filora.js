// API de Filora en Vercel. Todas las colecciones son privadas:
// - Sin sesión no se ve ninguna colección (solo cartelera, estrenos y recomendaciones).
// - Con cuenta (usuario y contraseña) cada usuario lee y edita solo la suya.
// - La cuenta del dueño (OWNER_USER, por defecto "mcifu") usa su colección de siempre
//   (filora/db.json, la que sincroniza el PC con el PIN); para crearla hace falta el PIN.
// Los datos se guardan en Vercel Blob. Las cuentas y colecciones de usuario van en
// rutas con una parte aleatoria, así que sus direcciones no se pueden adivinar.
// Rutas (vercel.json): /api/<ruta> -> ?ruta=<ruta>
import { randomBytes } from "node:crypto";
import { del, get, list, put } from "@vercel/blob";
import { COLECCIONES, actualizar, anotarDemanda, borrar, cinesActivos, crear, fusionar, guardarPreferencias, listasValidas, preferenciasValidas, idsCineValidos, pinValido } from "../lib/filora.mjs";
import { leerWikimedia } from "../lib/wm.mjs";
import { plataformas, explorar, novedades } from "../lib/plataformas.mjs";
import { buscarImdb, buscarTodoImdb, notasExternas, posterImdb, taquillaImdb } from "../lib/notas.mjs";
import { claveValida, crearSesion, datosSesion, hashClave, normalizarUsuario, nuevaColeccion, verificarClave } from "../lib/cuentas.mjs";
import { amigosDe, hashCorreo, leerTokenRestablecer, normalizarCorreo, perfilDe, puedeVer, recomendacionValida, relacion, resumenDe, socialNormal, tokenRestablecer, usuarioDeToken } from "../lib/social.mjs";
import { correoActivo, correoRestablecer, enviarCorreo } from "../lib/correo.mjs";

const CLAVE = "filora/db.json";
const DUENO = (process.env.OWNER_USER || "mcifu").toLowerCase();
// Vercel conecta el almacenamiento con OIDC (BLOB_STORE_ID) o, en proyectos antiguos, con un token.
const hayAlmacen = () => !!(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// Lee un archivo que cambia (colecciones, cines pedidos) sin pasar por la caché de Vercel:
// así nunca se parte de una versión vieja al guardar (dos cambios seguidos no se pisan).
async function leerFresco(ruta) {
  const r = await get(ruta, { access: "public", useCache: false });
  if (!r || r.statusCode !== 200 || !r.stream) return null;
  return JSON.parse(await new Response(r.stream).text());
}

const leerJSON = async (url) => {
  const r = await fetch(`${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}`, { cache: "no-store" });
  return r.ok ? r.json() : null;
};

// Colección del dueño: la guardada en Blob (la sube el PC al sincronizar o se importa
// desde la web). El repositorio no contiene ninguna colección.
// Si el almacenamiento falla al leer, el error se propaga (respuesta 500) en vez de devolver
// una colección vacía que luego se guardaría encima de la buena.
async function cargar() {
  if (hayAlmacen()) {
    const db = await leerFresco(CLAVE); // null solo si aún no hay nada guardado
    if (db) return db;
  }
  return nuevaColeccion();
}

const guardar = (db, ruta = CLAVE) =>
  put(ruta, JSON.stringify(db), { access: "public", addRandomSuffix: false, allowOverwrite: true, contentType: "application/json", cacheControlMaxAge: 60 });

// ---------------------------------------------------------------- cuentas
// Se guarda en memoria mientras la función siga activa: menos operaciones de Blob (el plan gratis tiene un cupo).
let SECRETO = null;
async function secreto() {
  return (SECRETO ||= await leerSecreto());
}
async function leerSecreto() {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  const { blobs } = await list({ prefix: "filora/privado/secreto" });
  if (blobs[0]) return (await leerJSON(blobs[0].url)).s;
  const s = randomBytes(32).toString("base64url");
  await put("filora/privado/secreto.json", JSON.stringify({ s }), { access: "public", addRandomSuffix: true, contentType: "application/json" });
  return s;
}

// (en memoria un minuto: los perfiles y amigos leen muchas cuentas y «list» gasta cupo de Blob)
const CUENTAS = new Map();
async function leerCuenta(usuario, fresca = false) {
  const c = CUENTAS.get(usuario);
  if (c && !fresca && Date.now() - c.t < 60e3) return c.v;
  const { blobs } = await list({ prefix: `filora/usuarios/${usuario}/cuenta` });
  const v = blobs[0] ? await leerJSON(blobs[0].url) : null;
  CUENTAS.set(usuario, { t: Date.now(), v });
  return v;
}
// la cuenta va en un archivo con nombre aleatorio (no se puede adivinar): se escribe uno nuevo y se borra el anterior
async function escribirCuenta(c) {
  const { blobs } = await list({ prefix: `filora/usuarios/${c.usuario}/cuenta` });
  await put(`filora/usuarios/${c.usuario}/cuenta.json`, JSON.stringify(c), { access: "public", addRandomSuffix: true, contentType: "application/json" });
  if (blobs.length) await del(blobs.map((b) => b.url)).catch(() => {});
  CUENTAS.set(c.usuario, { t: Date.now(), v: c });
}
const rutaCorreo = (correo) => `filora/correos/${hashCorreo(correo)}.json`;
const leerCorreo = async (correo) => (await leerFresco(rutaCorreo(correo)).catch(() => null))?.usuario || null;
const guardarCorreo = (correo, usuario) => put(rutaCorreo(correo), JSON.stringify({ usuario }), { access: "public", addRandomSuffix: false, allowOverwrite: true, contentType: "application/json", cacheControlMaxAge: 60 });

const rutaDatos = (c) => (c.dueno ? CLAVE : `filora/usuarios/${c.usuario}/${c.carpeta}/datos.json`);

async function cargarUsuario(c) {
  if (c.dueno) return cargar();
  return (await leerFresco(rutaDatos(c))) || nuevaColeccion();
}

async function cuentaDeSesion(req) {
  const m = /^Bearer (.+)$/.exec(req.headers.get("authorization") || "");
  if (!m) return null;
  const d = datosSesion(m[1], await secreto());
  if (!d) return null;
  if (d.c) return { usuario: d.u, carpeta: d.c, dueno: !!d.d }; // la sesión ya dice dónde están sus datos
  return leerCuenta(d.u); // sesiones antiguas
}

async function registroOEntrada(req, accion) {
  const b = await req.json().catch(() => ({}));
  // para entrar vale el usuario o el correo
  const porCorreo = accion === "entrar" && String(b.usuario || "").includes("@") ? normalizarCorreo(b.usuario) : null;
  const usuario = porCorreo ? await leerCorreo(porCorreo) : normalizarUsuario(b.usuario);
  if (!usuario && porCorreo) { await espera(800); return json({ error: "Usuario o contraseña incorrectos." }, 401); }
  if (!usuario) return json({ error: "El usuario debe tener de 3 a 24 letras, números, puntos o guiones (sin espacios)." }, 400);
  if (!claveValida(b.clave)) return json({ error: "La contraseña debe tener al menos 6 caracteres." }, 400);
  const cuenta = await leerCuenta(usuario, true);
  if (accion === "registro") {
    const correo = normalizarCorreo(b.correo);
    if (!correo) return json({ error: "Escribe un correo válido: sirve para recuperar la contraseña si la olvidas." }, 400);
    if (cuenta) return json({ error: "Ese usuario ya existe. Prueba con otro o entra con tu contraseña." }, 409);
    if (await leerCorreo(correo)) return json({ error: "Ya hay una cuenta con ese correo. Entra con ella o usa «¿Has olvidado tu contraseña?»." }, 409);
    const dueno = usuario === DUENO;
    if (dueno && !pinValido(String(b.pin || ""), process.env.EDIT_PIN)) {
      await espera(800);
      return json({ error: "Este usuario es el del dueño: escribe también tu PIN para crearlo.", pedirPin: true }, 403);
    }
    const nueva = { usuario, correo, publico: b.publico !== false, clave: hashClave(b.clave), carpeta: randomBytes(12).toString("hex"), creado: new Date().toISOString(), ...(dueno ? { dueno: true } : {}) };
    await put(`filora/usuarios/${usuario}/cuenta.json`, JSON.stringify(nueva), { access: "public", addRandomSuffix: true, contentType: "application/json" });
    CUENTAS.set(usuario, { t: Date.now(), v: nueva });
    await guardarCorreo(correo, usuario);
    if (!dueno) await guardar(nuevaColeccion(), rutaDatos(nueva));
    return json({ usuario, token: crearSesion(usuario, await secreto(), Date.now(), { c: nueva.carpeta, ...(dueno ? { d: 1 } : {}) }) }, 201);
  }
  if (!cuenta || !verificarClave(b.clave, cuenta.clave)) {
    await espera(800); // frena intentos a ciegas
    return json({ error: "Usuario o contraseña incorrectos." }, 401);
  }
  return json({ usuario, token: crearSesion(usuario, await secreto(), Date.now(), { c: cuenta.carpeta, ...(cuenta.dueno ? { d: 1 } : {}) }) });
}

// ---------------------------------------------------------------- cines pedidos
// Lista pública de ids de cine que alguien ha elegido: el robot diario descarga sus sesiones.
const DEMANDA = "filora/demanda.json";

// Si hay clave de GitHub (GH_DISPATCH_TOKEN, permiso «Actions: write» solo en este repositorio),
// un cine que nadie había pedido lanza la descarga al momento en vez de esperar al turno.
async function lanzarDescarga(cines = []) {
  const token = process.env.GH_DISPATCH_TOKEN;
  if (!token) return false;
  const repo = process.env.GH_REPO || "MCIFU/Filora";
  const r = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/cartelera.yml/dispatches`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "Filora", "Content-Type": "application/json" },
    body: JSON.stringify({ ref: "main", inputs: { cines: cines.join(",") } }), // los nuevos van directos: la lista guardada tarda en verse
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!r || !r.ok) console.error("No se pudo lanzar la descarga", r && r.status);
  return !!(r && r.ok);
}

// Solo cines que existen en el catálogo publicado (evita pedir descargas de ids inventados).
async function enCatalogo(req, ids) {
  try {
    const r = await fetch(new URL("/data/cines_es.json", req.url));
    const validos = new Set((await r.json()).cines.map((c) => c.id));
    return ids.filter((id) => validos.has(id));
  } catch (e) {
    return ids;
  }
}
async function leerDemanda() {
  try {
    return (await leerFresco(DEMANDA)) || {};
  } catch (e) {
    return {};
  }
}

// Aplica una operación (crear, editar, borrar, sincronizar) sobre una colección y la guarda.
async function operar(req, partes, db, guardarEn) {
  if (req.method === "PUT" && partes[0] === "preferencias") {
    const b = await req.json().catch(() => ({}));
    const prefs = guardarPreferencias(db, preferenciasValidas(b));
    await guardarEn(db);
    return json(prefs);
  }
  if (req.method === "POST" && partes[0] === "sync") {
    const entrante = await req.json();
    if (!Array.isArray(entrante?.peliculas)) return json({ error: "Datos no válidos" }, 400);
    const fusion = fusionar(db, entrante);
    await guardarEn(fusion);
    return json(fusion);
  }
  const col = partes[0];
  if (!COLECCIONES[col]) return json({ error: "No encontrado" }, 404);
  if (req.method === "POST" && partes.length === 1) {
    const item = crear(db, col, await req.json());
    await guardarEn(db);
    return json(item, 201);
  }
  if (req.method === "PUT" && partes.length === 2) {
    const item = actualizar(db, col, partes[1], await req.json());
    if (!item) return json({ error: "No existe" }, 404);
    await guardarEn(db);
    return json(item);
  }
  if (req.method === "DELETE" && partes.length === 2) {
    borrar(db, col, partes[1]);
    await guardarEn(db);
    return json({ ok: true });
  }
  return json({ error: "No encontrado" }, 404);
}

async function manejar(req) {
  const url = new URL(req.url);
  const partes = (url.searchParams.get("ruta") || "").split("/").filter(Boolean);
  try {
    // ---- notas de una película en otras webs (pública; Vercel la guarda en caché un día por película)
    if (req.method === "GET" && partes[0] === "notas") {
      const q = Object.fromEntries(["fa", "lb", "ac", "mc", "tm"].map((k) => [k, url.searchParams.get(k)]));
      const { completo, ...notas } = await notasExternas(q);
      // si alguna web no respondió, se vuelve a intentar pronto en vez de guardar un día la respuesta incompleta
      const cache = completo ? "public, s-maxage=86400, stale-while-revalidate=604800" : "public, s-maxage=300";
      return new Response(JSON.stringify(notas), {
        headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": cache, "Access-Control-Allow-Origin": "*" },
      });
    }
    // ---- dónde verla en España (JustWatch; caché 1 día)
    if (req.method === "GET" && partes[0] === "plataformas") {
      const r = await plataformas(url.searchParams.get("t"), url.searchParams.get("y"), !!url.searchParams.get("serie")).catch(() => null);
      return new Response(JSON.stringify(r || []), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": r ? "public, s-maxage=86400" : "no-store" } });
    }
    // ---- catálogo de las plataformas y novedades (Colección · Por ver; caché 6 horas)
    if (req.method === "GET" && (partes[0] === "explorar" || partes[0] === "novedades")) {
      const q = Object.fromEntries(url.searchParams);
      const r = await (partes[0] === "explorar" ? explorar(q) : novedades(q.pk, q.dias)).catch(() => null);
      return new Response(JSON.stringify(r || (partes[0] === "explorar" ? { total: 0, tras: null, items: [] } : [])), { headers: { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*", "Cache-Control": r ? "public, s-maxage=21600" : "no-store" } });
    }
    // ---- Wikidata y Wikipedia a través de Vercel (caché 7 días; si Wikimedia falla, no se guarda)
    if (req.method === "GET" && partes[0] === "wm") {
      const r = await leerWikimedia(url.searchParams.get("u") || "").catch(() => ({ status: 502, body: "{}" }));
      return new Response(r.body, { status: r.status, headers: { "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": r.status === 200 ? "public, s-maxage=604800, stale-while-revalidate=2592000" : "no-store" } });
    }
    // ---- buscador de películas en IMDb (público; caché 1 día)
    if (req.method === "GET" && partes[0] === "imdb") {
      const todo = url.searchParams.get("todo");
      const r = await (todo ? buscarTodoImdb(url.searchParams.get("q")) : buscarImdb(url.searchParams.get("q"))).catch(() => (todo ? { pelis: [], personas: [] } : []));
      return new Response(JSON.stringify(r), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, s-maxage=86400" } });
    }
    // ---- taquilla de una película (Box Office Mojo; caché 7 días)
    if (req.method === "GET" && partes[0] === "taquilla") {
      const r = await taquillaImdb(url.searchParams.get("imdb")).catch(() => null);
      return new Response(JSON.stringify(r || {}), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": r ? "public, s-maxage=604800" : "no-store" } });
    }
    // ---- póster de una película (pública; caché 30 días)
    if (req.method === "GET" && partes[0] === "poster") {
      const r = await posterImdb({ imdb: url.searchParams.get("imdb"), titulo: url.searchParams.get("t"), anio: url.searchParams.get("y") }).catch(() => ({}));
      return new Response(JSON.stringify(r), {
        headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": r.poster ? "public, s-maxage=2592000" : "public, s-maxage=3600" },
      });
    }
    // ---- cines elegidos (anónimo): alimenta la descarga diaria de sesiones
    if (partes[0] === "demanda") {
      if (req.method === "GET") return json({ cines: hayAlmacen() ? cinesActivos(await leerDemanda()) : [] });
      if (req.method === "POST") {
        if (!hayAlmacen()) return json({ ok: false }, 503);
        const ids = await enCatalogo(req, idsCineValidos((await req.json().catch(() => ({}))).cines));
        if (!ids.length) return json({ error: "Sin cines" }, 400);
        const antes = await leerDemanda();
        const nuevos = ids.filter((id) => !antes[id]);
        await guardar(anotarDemanda(antes, ids), DEMANDA);
        const descargando = nuevos.length ? await lanzarDescarga(nuevos) : false;
        return json({ ok: true, nuevos, descargando });
      }
    }
    // ---- social: contraseña olvidada, tu cuenta, perfiles, seguir, recomendaciones y listas compartidas
    if (SOCIAL.has(partes[0])) {
      if (!hayAlmacen()) return json({ error: "Las cuentas aún no están activadas: falta conectar el almacenamiento Blob en Vercel." }, 503);
      return await social(req, partes, url);
    }
    // ---- cuentas de usuario
    if (req.method === "POST" && (partes[0] === "registro" || partes[0] === "entrar")) {
      if (!hayAlmacen()) return json({ error: "Las cuentas aún no están activadas: falta conectar el almacenamiento Blob en Vercel." }, 503);
      return await registroOEntrada(req, partes[0]);
    }
    if (req.headers.get("authorization")) {
      if (!hayAlmacen()) return json({ error: "Falta conectar el almacenamiento Blob en Vercel." }, 503);
      const cuenta = await cuentaDeSesion(req);
      if (!cuenta) return json({ error: "Tu sesión ha caducado. Vuelve a entrar." }, 401);
      const db = await cargarUsuario(cuenta);
      if (req.method === "GET" && partes[0] === "db") return json({ ...db, estado: { web: true, edicion: true, usuario: cuenta.usuario } });
      return await operar(req, partes, db, (d) => guardar(d, rutaDatos(cuenta)));
    }

    // ---- sin cuenta: ninguna colección (es privada); el PC del dueño entra con el PIN
    const pinCorrecto = process.env.EDIT_PIN;
    if (req.method === "GET" && partes[0] === "db" && !req.headers.get("x-pin")) {
      return json({ ...nuevaColeccion(), estado: { web: true, privada: true, cuentas: hayAlmacen() } });
    }
    if (!pinCorrecto) return json({ error: "La edición no está activada: falta la variable EDIT_PIN en Vercel." }, 403);
    if (!pinValido(req.headers.get("x-pin"), pinCorrecto)) {
      await espera(800); // frena intentos a ciegas
      return json({ error: "PIN incorrecto" }, 401);
    }
    if (!hayAlmacen()) return json({ error: "Falta conectar el almacenamiento: en Vercel, Storage → Create → Blob." }, 503);
    if (req.method === "POST" && partes[0] === "login") return json({ ok: true });
    if (req.method === "GET" && partes[0] === "db") return json({ ...(await cargar()), estado: { web: true, edicion: true } });
    return await operar(req, partes, await cargar(), (d) => guardar(d));
  } catch (e) {
    console.error(e);
    return json({ error: e instanceof Error ? e.message : "Error" }, 500);
  }
}

// ---------------------------------------------------------------- social
const SOCIAL = new Set(["olvide", "restablecer", "cuenta", "social", "gente", "sugerencias", "seguir", "solicitud", "seguidor", "perfil", "recomendar", "buzon", "lista-compartir", "lista"]);
const rutaSocial = (c) => `filora/usuarios/${c.usuario}/${c.carpeta}/social.json`;
const leerSocial = async (c) => socialNormal(await leerFresco(rutaSocial(c)).catch(() => null));
const guardarSocial = (c, s) => guardar(s, rutaSocial(c));
const hoyISO = () => new Date().toISOString().slice(0, 19);
// cambia el social de una cuenta leyéndolo justo antes (dos cambios seguidos no se pisan)
async function cambiarSocial(c, fn) { const s = await leerSocial(c); const r = fn(s); await guardarSocial(c, s); return r; }

async function social(req, partes, url) {
  const b = req.method === "GET" || req.method === "DELETE" ? {} : await req.json().catch(() => ({}));
  // ---- olvidé mi contraseña: si el correo es de una cuenta, le llega un enlace (la respuesta es la misma en los dos casos)
  if (partes[0] === "olvide" && req.method === "POST") {
    if (!correoActivo()) return json({ error: "El envío de correos aún no está activado en esta web. Escribe al dueño de Filora." }, 503);
    const correo = normalizarCorreo(b.correo);
    if (!correo) return json({ error: "Escribe el correo de tu cuenta." }, 400);
    const usuario = await leerCorreo(correo);
    const c = usuario && (await leerCuenta(usuario, true));
    if (c && c.correo === correo) {
      // el enlace siempre lleva a esta misma web (nunca a una dirección que mande quien lo pide)
      const enlace = `${url.origin}/#/restablecer?t=${tokenRestablecer(usuario, c.clave, await secreto())}`;
      try { await enviarCorreo({ a: correo, ...correoRestablecer(usuario, enlace) }); } catch (e) { console.error("correo", e); return json({ error: "No se ha podido enviar el correo. Inténtalo dentro de un rato." }, 502); }
    } else await espera(600);
    return json({ ok: true });
  }
  if (partes[0] === "restablecer" && req.method === "POST") {
    const correo = normalizarCorreo(b.correo), u = usuarioDeToken(b.token);
    if (!claveValida(b.clave)) return json({ error: "La contraseña debe tener al menos 6 caracteres." }, 400);
    const c = u && normalizarUsuario(u) && (await leerCuenta(normalizarUsuario(u), true));
    if (!c || !leerTokenRestablecer(b.token, c.clave, await secreto())) return json({ error: "El enlace ha caducado o ya se ha usado. Pide otro." }, 400);
    if (!correo || correo !== c.correo) { await espera(800); return json({ error: "Ese no es el correo de la cuenta." }, 400); }
    const nueva = { ...c, clave: hashClave(b.clave) };
    await escribirCuenta(nueva);
    return json({ usuario: c.usuario, token: crearSesion(c.usuario, await secreto(), Date.now(), { c: c.carpeta, ...(c.dueno ? { d: 1 } : {}) }) });
  }
  // ---- el resto: con sesión (salvo ver un perfil público)
  const ses = req.headers.get("authorization") ? await cuentaDeSesion(req) : null;
  if (req.headers.get("authorization") && !ses) return json({ error: "Tu sesión ha caducado. Vuelve a entrar." }, 401);
  const yo = ses && (await leerCuenta(ses.usuario));
  if (partes[0] === "perfil" && req.method === "GET") return perfil(normalizarUsuario(partes[1]), yo);
  if (!yo) return json({ error: "Entra con tu cuenta." }, 401);

  // ---- tu cuenta: correo, pública o privada, nombre y contraseña
  if (partes[0] === "cuenta") {
    if (req.method === "GET") return json({ usuario: yo.usuario, correo: yo.correo || "", publico: yo.publico === true, nombre: yo.nombre || "", correoActivo: correoActivo() });
    if (req.method === "PUT") {
      const nueva = { ...yo };
      if (b.correo !== undefined) {
        const correo = normalizarCorreo(b.correo);
        if (!correo) return json({ error: "Ese correo no es válido." }, 400);
        if (correo !== yo.correo) {
          const de = await leerCorreo(correo);
          if (de && de !== yo.usuario) return json({ error: "Ya hay otra cuenta con ese correo." }, 409);
          nueva.correo = correo;
        }
      }
      if (typeof b.publico === "boolean") nueva.publico = b.publico;
      if (typeof b.nombre === "string") nueva.nombre = b.nombre.trim().slice(0, 40);
      if (b.claveNueva !== undefined) {
        if (!verificarClave(b.claveActual, yo.clave)) { await espera(800); return json({ error: "La contraseña actual no es correcta." }, 401); }
        if (!claveValida(b.claveNueva)) return json({ error: "La contraseña nueva debe tener al menos 6 caracteres." }, 400);
        nueva.clave = hashClave(b.claveNueva);
      }
      await escribirCuenta(nueva);
      if (nueva.correo && nueva.correo !== yo.correo) {
        await guardarCorreo(nueva.correo, yo.usuario);
        if (yo.correo) await del((await list({ prefix: rutaCorreo(yo.correo) })).blobs.map((x) => x.url)).catch(() => {});
      }
      // al hacerse pública, quien lo había pedido pasa a seguirte
      if (nueva.publico && !yo.publico) {
        const s = await leerSocial(yo);
        for (const u of Object.keys(s.solicitudes)) await aceptar(yo, s, u);
        await guardarSocial(yo, s);
      }
      return json({ usuario: nueva.usuario, correo: nueva.correo || "", publico: nueva.publico === true, nombre: nueva.nombre || "" });
    }
  }
  // ---- tu red: a quién sigues, quién te sigue, amigos, solicitudes, recomendaciones recibidas y listas compartidas contigo
  if (partes[0] === "social" && req.method === "GET") {
    const s = await leerSocial(yo);
    return json({ ...s, amigos: amigosDe(s), publico: yo.publico === true });
  }
  // ---- buscar gente por usuario (empieza por…)
  if (partes[0] === "gente" && req.method === "GET") {
    const q = String(url.searchParams.get("q") || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
    if (q.length < 2) return json([]);
    const { blobs } = await list({ prefix: `filora/usuarios/${q}` });
    const nombres = [...new Set(blobs.map((x) => x.pathname.split("/")[2]))].filter((u) => u !== yo.usuario).slice(0, 12);
    const s = await leerSocial(yo);
    const out = [];
    for (const u of nombres) { const c = await leerCuenta(u); if (c) out.push({ usuario: u, nombre: c.nombre || "", publico: c.publico === true, ...relacion(s, u) }); }
    return json(out);
  }
  // ---- gente que quizá conozcas: te siguen y tú no, y amigos de tus amigos
  if (partes[0] === "sugerencias" && req.method === "GET") {
    const s = await leerSocial(yo), cuenta = new Map();
    for (const u of Object.keys(s.seguidores)) if (!s.siguiendo[u]) cuenta.set(u, { usuario: u, teSigue: true, comunes: 0 });
    for (const a of amigosDe(s).slice(0, 15)) {
      const ca = await leerCuenta(a); if (!ca) continue;
      const sa = await leerSocial(ca);
      for (const u of amigosDe(sa)) if (u !== yo.usuario && !s.siguiendo[u] && !s.enviadas[u]) { const x = cuenta.get(u) || { usuario: u, comunes: 0 }; x.comunes++; cuenta.set(u, x); }
    }
    const L = [...cuenta.values()].sort((a, b) => (b.teSigue ? 1 : 0) - (a.teSigue ? 1 : 0) || b.comunes - a.comunes).slice(0, 12);
    for (const x of L) { const c = await leerCuenta(x.usuario); x.publico = !!(c && c.publico === true); x.nombre = (c && c.nombre) || ""; }
    return json(L);
  }
  const otro = normalizarUsuario(partes[1]);
  const cOtro = otro && otro !== yo.usuario ? await leerCuenta(otro) : null;
  // ---- seguir / dejar de seguir (a una cuenta privada se le pide y decide ella)
  if (partes[0] === "seguir") {
    if (!cOtro) return json({ error: "No existe esa cuenta." }, 404);
    const sY = await leerSocial(yo), sO = await leerSocial(cOtro), t = hoyISO();
    if (req.method === "POST") {
      if (cOtro.publico === true || sO.siguiendo[yo.usuario]) { sY.siguiendo[otro] = t; sO.seguidores[yo.usuario] = t; delete sY.enviadas[otro]; delete sO.solicitudes[yo.usuario]; }
      else { sY.enviadas[otro] = t; sO.solicitudes[yo.usuario] = t; }
    } else if (req.method === "DELETE") {
      delete sY.siguiendo[otro]; delete sY.enviadas[otro]; delete sO.seguidores[yo.usuario]; delete sO.solicitudes[yo.usuario];
    } else return json({ error: "No encontrado" }, 404);
    await guardarSocial(yo, sY); await guardarSocial(cOtro, sO);
    return json(relacion(sY, otro));
  }
  // ---- aceptar o rechazar a quien te lo pide; quitar a un seguidor
  if (partes[0] === "solicitud" && req.method === "POST") {
    if (!cOtro) return json({ error: "No existe esa cuenta." }, 404);
    const s = await leerSocial(yo);
    if (!s.solicitudes[otro]) return json({ error: "No hay solicitud." }, 404);
    if (b.aceptar) await aceptar(yo, s, otro); else { delete s.solicitudes[otro]; await cambiarSocial(cOtro, (so) => { delete so.enviadas[yo.usuario]; }); }
    if (b.aceptar && b.seguirTambien && !s.siguiendo[otro]) { s.siguiendo[otro] = hoyISO(); await cambiarSocial(cOtro, (so) => { so.seguidores[yo.usuario] = hoyISO(); }); }
    await guardarSocial(yo, s);
    return json(relacion(s, otro));
  }
  if (partes[0] === "seguidor" && req.method === "DELETE") {
    if (!cOtro) return json({ error: "No existe esa cuenta." }, 404);
    const s = await cambiarSocial(yo, (x) => { delete x.seguidores[otro]; return x; });
    await cambiarSocial(cOtro, (so) => { delete so.siguiendo[yo.usuario]; });
    return json(relacion(s, otro));
  }
  // ---- recomendar una película a un amigo (le llega a su buzón)
  if (partes[0] === "recomendar" && req.method === "POST") {
    if (!cOtro) return json({ error: "No existe esa cuenta." }, 404);
    const sY = await leerSocial(yo);
    if (!relacion(sY, otro).amigos) return json({ error: "Solo puedes recomendar películas a tus amigos (os seguís los dos)." }, 403);
    const r = recomendacionValida(b);
    if (!r) return json({ error: "Falta la película." }, 400);
    const item = { id: randomBytes(6).toString("hex"), de: yo.usuario, fecha: hoyISO(), ...r };
    await cambiarSocial(cOtro, (so) => { so.buzon = [item, ...so.buzon].slice(0, 200); });
    return json(item, 201);
  }
  if (partes[0] === "buzon" && partes[1]) {
    const s = await leerSocial(yo), i = s.buzon.findIndex((x) => x.id === partes[1]);
    if (i < 0) return json({ error: "No existe" }, 404);
    if (req.method === "DELETE") s.buzon.splice(i, 1);
    else if (req.method === "PUT") s.buzon[i] = { ...s.buzon[i], leido: b.leido !== false };
    await guardarSocial(yo, s);
    return json({ ok: true });
  }
  // ---- listas compartidas: tu lista con amigos que pueden añadir y quitar películas
  if (partes[0] === "lista-compartir" && req.method === "POST") {
    const db = await cargarUsuario(yo), L = (db.preferencias && db.preferencias.listas) || [], l = L.find((x) => x.id === b.id);
    if (!l) return json({ error: "No existe esa lista." }, 404);
    const sY = await leerSocial(yo), amigos = new Set(amigosDe(sY));
    const con = [...new Set((b.con || []).map(normalizarUsuario).filter((u) => u && amigos.has(u)))].slice(0, 20);
    const antes = l.colab || [];
    l.colab = con; l.mod = hoyISO();
    if (!con.length) delete l.colab;
    guardarPreferencias(db, { listas: listasValidas(L) });
    await guardar(db, rutaDatos(yo));
    for (const u of new Set([...antes, ...con])) {
      const c = await leerCuenta(u); if (!c) continue;
      await cambiarSocial(c, (so) => { so.listasCon = so.listasCon.filter((x) => !(x.de === yo.usuario && x.id === l.id)); if (con.includes(u)) so.listasCon.push({ de: yo.usuario, id: l.id, nombre: l.nombre }); });
    }
    return json({ ok: true, colab: con });
  }
  if (partes[0] === "lista" && req.method === "POST") {
    if (!cOtro) return json({ error: "No existe esa cuenta." }, 404);
    const db = await cargarUsuario(cOtro), L = (db.preferencias && db.preferencias.listas) || [], l = L.find((x) => x.id === partes[2]);
    if (!l || !(l.colab || []).includes(yo.usuario)) return json({ error: "Esa lista no está compartida contigo." }, 403);
    if (b.accion === "salir") {
      l.colab = l.colab.filter((u) => u !== yo.usuario);
      await cambiarSocial(yo, (s) => { s.listasCon = s.listasCon.filter((x) => !(x.de === otro && x.id === l.id)); });
    } else {
      const it = listasValidas([{ nombre: "x", items: [b.item || {}] }])[0]?.items[0];
      if (!it) return json({ error: "Falta la película." }, 400);
      const igual = (x) => (it.tt && x.tt === it.tt) || (it.q && x.q === it.q) || (x.t === it.t && (x.a || 0) === (it.a || 0));
      if (b.accion === "quitar") l.items = l.items.filter((x) => !igual(x));
      else if (!l.items.some(igual)) l.items.push({ ...it, add: hoyISO().slice(0, 10), por: yo.usuario });
    }
    l.mod = hoyISO();
    guardarPreferencias(db, { listas: listasValidas(L) });
    await guardar(db, rutaDatos(cOtro));
    return json(l);
  }
  return json({ error: "No encontrado" }, 404);
}
async function aceptar(yo, s, otro) {
  const t = hoyISO();
  delete s.solicitudes[otro];
  s.seguidores[otro] = t;
  const c = await leerCuenta(otro);
  if (c) await cambiarSocial(c, (so) => { delete so.enviadas[yo.usuario]; so.siguiendo[yo.usuario] = t; });
}
// el perfil de alguien: todo si es pública, si eres tú o si le sigues (aceptado); si no, solo el nombre y las cifras
async function perfil(usuario, yo) {
  const c = usuario && (await leerCuenta(usuario));
  if (!c) return json({ error: "No existe esa cuenta." }, 404);
  const s = await leerSocial(c), quien = yo && yo.usuario;
  const db = await cargarUsuario(c);
  const rel = quien && quien !== usuario ? relacion(await leerSocial(yo), usuario) : null;
  const cifras = { seguidores: Object.keys(s.seguidores).length, siguiendo: Object.keys(s.siguiendo).length, amigos: amigosDe(s).length };
  if (!puedeVer(c, s, quien)) return json({ ...resumenDe(db, c), privado: true, relacion: rel, ...cifras });
  const p = perfilDe(db, c);
  // las listas compartidas con quien mira también salen aunque sean privadas
  if (quien) p.listas = ((db.preferencias && db.preferencias.listas) || []).filter((l) => !l.privada || (l.colab || []).includes(quien));
  return json({ ...p, relacion: rel, yo: quien === usuario, ...cifras });
}

// CORS: la web también puede estar publicada en otro sitio (DeployHub, otro dominio) y usar esta API.
// La sesión va en la cabecera Authorization (no en cookies), así que permitir cualquier origen no expone nada.
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS", "Access-Control-Allow-Headers": "Authorization, X-Pin, Content-Type", "Access-Control-Max-Age": "86400" };
async function conCors(req) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const r = await manejar(req);
  const h = new Headers(r.headers);
  for (const [k, v] of Object.entries(CORS)) h.set(k, v);
  return new Response(r.body, { status: r.status, headers: h });
}
export const GET = conCors;
export const POST = conCors;
export const PUT = conCors;
export const DELETE = conCors;
export const OPTIONS = conCors;
