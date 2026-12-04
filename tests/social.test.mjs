// Pruebas de lo social de la API de Vercel (correo, contraseña olvidada, cuentas públicas o privadas, seguir,
// perfiles, recomendaciones y listas compartidas) con Blob y correo simulados. node tests/social.test.mjs
import assert from "node:assert/strict";
import { register } from "node:module";
import { leerTokenRestablecer, normalizarCorreo, perfilDe, tokenRestablecer } from "../lib/social.mjs";

assert.equal(normalizarCorreo(" Ana@Correo.ES "), "ana@correo.es");
assert.equal(normalizarCorreo("ana@correo"), null);
const tk0 = tokenRestablecer("ana", "hash1", "s", 0);
assert.deepEqual(leerTokenRestablecer(tk0, "hash1", "s", 1000), { u: "ana" });
assert.equal(leerTokenRestablecer(tk0, "hash2", "s", 1000), null, "ya se usó (la contraseña cambió)");
assert.equal(leerTokenRestablecer(tk0, "hash1", "s", 61 * 6e4), null, "caducado");
assert.equal(leerTokenRestablecer(tk0, "hash1", "otro", 1000), null);
const pf = perfilDe({ peliculas: [{ id: "p1", titulo: "Amélie", nota: 9, lugar: "Casa", ids: { imdb: "tt0211915" }, taquilla: {} }] }, { usuario: "ana", publico: true });
assert.deepEqual(pf.peliculas[0], { id: "p1", titulo: "Amélie", nota: 9, ids: { imdb: "tt0211915" } }, "sin dónde la viste ni datos internos");

register("data:text/javascript," + encodeURIComponent(`
export async function resolve(s, c, next) {
  if (s === "@vercel/blob") return { url: new URL("./blob-falso.mjs", ${JSON.stringify(import.meta.url)}).href, shortCircuit: true };
  return next(s, c);
}`));
process.env.BLOB_READ_WRITE_TOKEN = "falso";
process.env.EDIT_PIN = "4321";
process.env.RESEND_API_KEY = "falsa";
process.env.CORREO_DE = "Filora <hola@filora.test>";
const { almacen } = await import("./blob-falso.mjs");
const correos = [];
const real = globalThis.fetch;
globalThis.fetch = async (u, o) => {
  const s = String(u);
  if (s === "https://api.resend.com/emails") { correos.push(JSON.parse(o.body)); return new Response("{}"); }
  if (s.startsWith("https://blob.test/")) {
    const v = almacen.get(decodeURIComponent(s.slice(18).split("?")[0]));
    return v == null ? new Response("", { status: 404 }) : new Response(v);
  }
  return real(u, o);
};
const { GET } = await import("../api/filora.js");
const ll = async (metodo, ruta, o = {}) => {
  const req = new Request(`https://filora.test/api/filora?ruta=${ruta}`, { method: metodo, headers: { "Content-Type": "application/json", ...(o.token ? { Authorization: `Bearer ${o.token}` } : {}) }, body: o.cuerpo ? JSON.stringify(o.cuerpo) : undefined });
  const r = await GET(req);
  return { status: r.status, j: await r.json() };
};

// ---- registro con correo; entrar con usuario o correo
let r = await ll("POST", "registro", { cuerpo: { usuario: "ana", clave: "palomitas" } });
assert.equal(r.status, 400, "sin correo no");
r = await ll("POST", "registro", { cuerpo: { usuario: "ana", correo: "Ana@correo.es", clave: "palomitas" } });
assert.equal(r.status, 201);
let ana = r.j.token;
r = await ll("POST", "registro", { cuerpo: { usuario: "ana2", correo: "ana@correo.es", clave: "palomitas" } });
assert.equal(r.status, 409, "correo repetido");
r = await ll("POST", "entrar", { cuerpo: { usuario: "ANA@correo.es", clave: "palomitas" } });
assert.equal(r.status, 200, "entra con el correo");
r = await ll("GET", "cuenta", { token: ana });
assert.deepEqual([r.j.correo, r.j.publico], ["ana@correo.es", true], "las cuentas nuevas son públicas");

// ---- olvidé mi contraseña: correo con enlace a esta web; con el correo y la contraseña nueva
r = await ll("POST", "olvide", { cuerpo: { correo: "nadie@correo.es" } });
assert.equal(r.status, 200); assert.equal(correos.length, 0, "a un correo sin cuenta no se envía nada (y no se dice)");
r = await ll("POST", "olvide", { cuerpo: { correo: "ana@correo.es" } });
assert.equal(correos.length, 1);
assert.deepEqual(correos[0].to, ["ana@correo.es"]);
const token = /#\/restablecer\?t=([\w.-]+)/.exec(correos[0].text)[1];
assert.match(correos[0].text, /https:\/\/filora\.test\/#\/restablecer/);
r = await ll("POST", "restablecer", { cuerpo: { token, correo: "otra@correo.es", clave: "nueva-clave" } });
assert.equal(r.status, 400, "otro correo no");
r = await ll("POST", "restablecer", { cuerpo: { token, correo: "ana@correo.es", clave: "nueva-clave" } });
assert.equal(r.status, 200); ana = r.j.token;
r = await ll("POST", "restablecer", { cuerpo: { token, correo: "ana@correo.es", clave: "otra-mas" } });
assert.equal(r.status, 400, "el enlace vale una vez");
assert.equal((await ll("POST", "entrar", { cuerpo: { usuario: "ana", clave: "palomitas" } })).status, 401);
assert.equal((await ll("POST", "entrar", { cuerpo: { usuario: "ana", clave: "nueva-clave" } })).status, 200);
assert.equal([...almacen.keys()].filter((k) => k.startsWith("filora/usuarios/ana/cuenta")).length, 1, "una sola cuenta guardada");

// ---- cambiar contraseña, correo y privacidad desde tu cuenta
r = await ll("PUT", "cuenta", { token: ana, cuerpo: { claveActual: "mal", claveNueva: "otra-otra" } });
assert.equal(r.status, 401);
r = await ll("PUT", "cuenta", { token: ana, cuerpo: { claveActual: "nueva-clave", claveNueva: "definitiva", nombre: "Ana G." } });
assert.equal(r.status, 200);
assert.equal((await ll("POST", "entrar", { cuerpo: { usuario: "ana", clave: "definitiva" } })).status, 200);

// ---- Luis (público) y Bea (privada)
const luis = (await ll("POST", "registro", { cuerpo: { usuario: "luis", correo: "luis@correo.es", clave: "secreto1" } })).j.token;
const bea = (await ll("POST", "registro", { cuerpo: { usuario: "bea", correo: "bea@correo.es", clave: "secreto1", publico: false } })).j.token;
await ll("POST", "peliculas", { token: luis, cuerpo: { titulo: "Amélie", anio: 2001, nota: 9, lugar: "Cine", resena: "Preciosa", ids: { imdb: "tt0211915" } } });
await ll("POST", "peliculas", { token: bea, cuerpo: { titulo: "Alien", anio: 1979, nota: 8 } });

r = await ll("GET", "perfil/luis");
assert.equal(r.status, 200, "un perfil público se ve sin cuenta");
assert.equal(r.j.peliculas[0].titulo, "Amélie"); assert.equal(r.j.peliculas[0].resena, "Preciosa"); assert.equal(r.j.peliculas[0].lugar, undefined);
r = await ll("GET", "perfil/bea", { token: ana });
assert.ok(r.j.privado); assert.equal(r.j.n, 1); assert.equal(r.j.peliculas, undefined, "privada: solo cifras");

r = await ll("GET", "gente&q=be", { token: ana });
assert.deepEqual(r.j.map((x) => [x.usuario, x.publico]), [["bea", false]]);

// seguir a una pública es inmediato; a una privada, solicitud
r = await ll("POST", "seguir/luis", { token: ana });
assert.equal(r.j.sigo, true);
r = await ll("POST", "seguir/bea", { token: ana });
assert.deepEqual([r.j.sigo, r.j.pendiente], [false, true]);
r = await ll("GET", "social", { token: bea });
assert.ok(r.j.solicitudes.ana);
r = await ll("POST", "solicitud/ana", { token: bea, cuerpo: { aceptar: true, seguirTambien: true } });
assert.equal(r.j.amigos, true, "aceptar y seguir también = amigas");
r = await ll("GET", "perfil/bea", { token: ana });
assert.equal(r.j.peliculas[0].titulo, "Alien", "ya la ve");
assert.equal(r.j.relacion.amigos, true);

// recomendar: solo a amigos
r = await ll("POST", "recomendar/luis", { token: ana, cuerpo: { peli: { titulo: "Paterson", anio: 2016 } } });
assert.equal(r.status, 403, "Luis aún no la sigue");
await ll("POST", "seguir/ana", { token: luis });
r = await ll("POST", "recomendar/luis", { token: ana, cuerpo: { peli: { titulo: "Paterson", anio: 2016, ids: { imdb: "tt5247022" } }, msg: "Te va a encantar" } });
assert.equal(r.status, 201);
r = await ll("GET", "social", { token: luis });
assert.equal(r.j.buzon[0].peli.titulo, "Paterson"); assert.equal(r.j.buzon[0].de, "ana");
assert.deepEqual(r.j.amigos, ["ana"]);
await ll("PUT", `buzon/${r.j.buzon[0].id}`, { token: luis, cuerpo: { leido: true } });
assert.equal((await ll("GET", "social", { token: luis })).j.buzon[0].leido, true);

// sugerencias: Bea es amiga de Ana, que es amiga de Luis
r = await ll("GET", "sugerencias", { token: luis });
assert.deepEqual(r.j.map((x) => x.usuario), ["bea"]);

// listas compartidas
await ll("PUT", "preferencias", { token: ana, cuerpo: { listas: [{ id: "l1", nombre: "Para ver juntos", items: [{ t: "Amélie", a: 2001 }] }] } });
r = await ll("POST", "lista-compartir", { token: ana, cuerpo: { id: "l1", con: ["luis", "nadie"] } });
assert.deepEqual(r.j.colab, ["luis"], "solo amigos");
r = await ll("GET", "social", { token: luis });
assert.deepEqual(r.j.listasCon, [{ de: "ana", id: "l1", nombre: "Para ver juntos" }]);
r = await ll("POST", "lista/ana/l1", { token: luis, cuerpo: { accion: "add", item: { t: "Paterson", a: 2016, tt: "tt5247022" } } });
assert.equal(r.j.items.length, 2); assert.equal(r.j.items[1].por, "luis");
r = await ll("POST", "lista/ana/l1", { token: bea, cuerpo: { accion: "add", item: { t: "Alien" } } });
assert.equal(r.status, 403, "no compartida con Bea");
r = await ll("GET", "db", { token: ana });
assert.equal(r.j.preferencias.listas[0].items[1].t, "Paterson", "está en la colección de Ana");

// hacerse pública acepta a quien lo había pedido
const carlos = (await ll("POST", "registro", { cuerpo: { usuario: "carlos", correo: "c@correo.es", clave: "secreto1" } })).j.token;
await ll("PUT", "cuenta", { token: bea, cuerpo: { publico: false } });
r = await ll("POST", "seguir/bea", { token: carlos });
assert.equal(r.j.pendiente, true);
await ll("PUT", "cuenta", { token: bea, cuerpo: { publico: true } });
r = await ll("GET", "social", { token: carlos });
assert.ok(r.j.siguiendo.bea, "aceptado al hacerse pública");
// dejar de seguir
r = await ll("DELETE", "seguir/bea", { token: carlos });
assert.equal(r.j.sigo, false);

console.log("✓ Social: correo, contraseña olvidada, cuentas públicas y privadas, seguir, perfiles, recomendaciones y listas compartidas");
