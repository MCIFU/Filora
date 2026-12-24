// Pruebas de la web en un navegador de verdad (Chromium), sin red: IMDb, Wikidata, Box Office Mojo,
// JustWatch y la API de Vercel se sustituyen por datos fijos. node tests/web.test.mjs
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const APP = fileURLToPath(new URL("../app/", import.meta.url));
const TIPOS = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };
const servidor = createServer(async (req, res) => {
  const ruta = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^([/\\])+/, "") || "index.html";
  try { const b = await readFile(join(APP, ruta)); res.writeHead(200, { "Content-Type": TIPOS[extname(ruta)] || "application/octet-stream" }); res.end(b); }
  catch (e) { res.writeHead(404); res.end(); }
}).listen(0);
const BASE = `http://127.0.0.1:${servidor.address().port}`;

// ---------------------------------------------------------------- datos de prueba
const hoy = new Date().toISOString().slice(0, 10), anio = +hoy.slice(0, 4);
const POSTER = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='2' height='3'/%3E";
const peli = (id, titulo, extra = {}) => ({ id, titulo, anio: 2012, duracion: 114, director: "J. A. Bayona", pais: "España", generos: ["Drama"], nota: 8, ids: {}, taquilla: {}, fechaVisto: `${anio}-03-0${id.length % 9 + 1}`, lugar: "Netflix", ...extra });
const db0 = () => ({
  peliculas: [
    peli("p1", "Lo imposible", { ids: { imdb: "tt1649419", wikidata: "Q20" }, poster: POSTER, reparto: [{ n: "Naomi Watts", q: "Q30" }], tituloEn: "The Impossible", completado: hoy,
      taquilla: { mundial: 198087212, domestica: 19019882, internacional: 179067330, consultado: hoy }, presupuesto: 45000000 }),
    peli("p22", "El orfanato", { anio: 2007, nota: 7.5, lugar: "Yelmo Ocimax" }),
  ],
  series: [], pendientes: [{ id: "w1", titulo: "Dune: Parte Tres", anio: 2026 }, { id: "w2", titulo: "La sociedad de la nieve", anio: 2023 }],
  preferencias: { cines: [{ id: 402, nombre: "Yelmo Ocimax", ciudad: "Gijón" }] },
  estado: { web: true, edicion: true },
});
const ESTRENOS = [{ fecha: `${anio + 1}-12-17`, titulo: "Vengadores: Doomsday", original: "Avengers: Doomsday", director: "Anthony Russo, Joe Russo", generos: ["Acción"], pais: "Estados Unidos",
  reparto: "Robert Downey Jr., Chris Hemsworth", sinopsis: "Los Vengadores se enfrentan a Doctor Doom.", fa: 777, poster: POSTER }];
const CATALOGO = [
  { titulo: "El laberinto del fauno", tituloOriginal: "El laberinto del fauno", anio: 2006, director: "Guillermo del Toro", pais: "España", generos: ["Drama", "Fantasía"], prestigio: 9.0, imdb: [8.2, 700000], ids: { wikidata: "Q50", imdb: "tt0457430" }, poster: POSTER },
  { titulo: "Mar adentro", tituloOriginal: "Mar adentro", anio: 2004, director: "Alejandro Amenábar", pais: "España", generos: ["Drama"], prestigio: 8.6, imdb: [8.0, 90000], ids: { wikidata: "Q51" }, poster: POSTER },
  { titulo: "Torrente 5", tituloOriginal: "Torrente 5", anio: 2014, director: "Santiago Segura", pais: "España", generos: ["Comedia"], prestigio: 5.5, imdb: [4.6, 9000], ids: { wikidata: "Q52" }, poster: POSTER },
];
const CARTELERA = { actualizado: hoy, cines: [{ id: "402", nombre: "Yelmo Ocimax", peliculas: [{ titulo: "Dune: Parte Tres", anio: 2026, versiones: [] }] }] };
const IMDB = { pelis: [{ imdb: "tt1673434", titulo: "The Twilight Saga: Breaking Dawn - Part 2", anio: 2012, reparto: "Kristen Stewart, Robert Pattinson", poster: POSTER }],
  personas: [{ imdb: "nm1291105", nombre: "J.A. Bayona", desc: "Dirección · Society of the Snow (2023)", foto: POSTER }],
  series: [{ imdb: "tt0903747", titulo: "Breaking Bad", anios: "2008–2013", tipo: "Serie", reparto: "Bryan Cranston", poster: POSTER },
    { imdb: "tt3032476", titulo: "Better Call Saul", anios: "2015–2022", tipo: "Serie", reparto: "Bob Odenkirk", poster: POSTER }] };
const it = (id) => ({ "entity-type": "item", id });
const cl = (o) => Object.fromEntries(Object.entries(o).map(([p, vs]) => [p, vs.map((v) => ({ rank: "normal", mainsnak: { datavalue: { value: typeof v === "string" && /^Q\d+$/.test(v) ? it(v) : v } } }))]));
const L = (t) => ({ es: { value: t }, en: { value: t } });
const WD = {
  Q1: { labels: { es: { value: "Crepúsculo: Amanecer parte 2" }, en: { value: "The Twilight Saga: Breaking Dawn – Part 2" } }, sitelinks: { enwiki: { title: "The Twilight Saga: Breaking Dawn – Part 2" } },
    claims: cl({ P31: ["Q11424"], P57: ["Q2"], P161: ["Q3", "Q4"], P495: ["Q5"], P136: ["Q6"], P345: ["tt1673434"], P480: ["400700"], P272: ["Q710"], P750: ["Q711"], P577: [{ time: "+2012-11-16T00:00:00Z" }], P2047: [{ amount: "+115" }] }) },
  Q2: { labels: L("Bill Condon"), claims: cl({ P31: ["Q5"], P345: ["nm0174374"], P569: [{ time: "+1955-10-22T00:00:00Z" }], P106: ["Q7"] }) },
  Q3: { labels: L("Kristen Stewart") }, Q4: { labels: L("Robert Pattinson") }, Q5: { labels: L("Estados Unidos") },
  Q20: { labels: L("Lo imposible"), sitelinks: { eswiki: { title: "Lo imposible" } },
    claims: { ...cl({ P31: ["Q11424"], P1651: ["abc123XYZ"] }), P161: [{ rank: "normal", mainsnak: { datavalue: { value: it("Q30") } }, qualifiers: { P453: [{ datavalue: { value: it("Q31") } }] } }] } },
  Q40: { labels: L("Resident Evil"), claims: cl({ P31: ["Q11424"], P57: ["Q41"], P161: ["Q42"], P136: ["Q6"], P345: ["tt0120804"], P577: [{ time: "+2002-03-15T00:00:00Z" }], P2047: [{ amount: "+100" }] }) },
  Q50: { labels: L("El regreso"), claims: cl({ P31: ["Q11424"], P577: [{ time: `+${new Date().getFullYear() + 2}-05-01T00:00:00Z` }] }) },
  Q60: { labels: L("Breaking Bad"), claims: cl({ P31: ["Q5398426"], P345: ["tt0903747"], P480: ["489970"], P1712: ["tv/breaking-bad"], P4983: ["1396"], P1267: ["3517"], P170: ["Q61"], P449: ["Q62"], P161: ["Q63"],
    P580: [{ time: "+2008-01-20T00:00:00Z" }], P582: [{ time: "+2013-09-29T00:00:00Z" }], P2437: [{ amount: "+5" }], P1113: [{ amount: "+62" }], P2047: [{ amount: "+47" }] }) },
  Q61: { labels: L("Vince Gilligan") }, Q62: { labels: L("AMC") }, Q63: { labels: L("Bryan Cranston") },
  Q710: { labels: L("Summit Entertainment") }, Q711: { labels: L("Lionsgate") },
  Q41: { labels: L("Paul W. S. Anderson") }, Q42: { labels: L("Milla Jovovich") },
  Q30: { labels: L("Naomi Watts") }, Q31: { labels: L("María Bennett") },
  Q6: { labels: { es: { value: "cine fantástico" }, en: { value: "fantasy film" } } }, Q7: { labels: L("director de cine") },
};

async function preparar(pagina, estado) {
  pagina.on("pageerror", (e) => estado.errores.push(e.message));
  await pagina.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.fulfill({ status: 404, body: "" })); // nada sale a internet
  await pagina.route("https://www.wikidata.org/**", (r) => {
    const a = new URL(r.request().url()).searchParams;
    if (a.get("action") === "wbgetentities") return r.fulfill({ json: { entities: Object.fromEntries(a.get("ids").split("|").map((i) => [i, { id: i, labels: {}, claims: {}, ...(WD[i] || {}) }])) } });
    if (a.get("list") === "search") return r.fulfill({ json: { query: { search: /tt1673434/.test(a.get("srsearch")) ? [{ title: "Q1" }] : /tt0120804/.test(a.get("srsearch")) ? [{ title: "Q40" }] : /nm1291105|nm0174374/.test(a.get("srsearch")) ? [{ title: "Q2" }] : /tt0903747/.test(a.get("srsearch")) ? [{ title: "Q60" }] : [] } } });
    if (a.get("action") === "wbsearchentities") return r.fulfill({ json: { search: [] } });
    return r.fulfill({ json: {} });
  });
  await pagina.route("https://es.wikipedia.org/w/api.php**", (r) => r.fulfill({ json: { query: { pages: { 1: { extract: "Lo imposible es una película de 2012.\n\n== Argumento ==\nUna familia pasa las vacaciones de Navidad en Tailandia cuando el tsunami de 2004 arrasa la costa y los separa. María, malherida, y su hijo mayor luchan por sobrevivir mientras el padre busca al resto.\n\n== Reparto ==\nNaomi Watts" } } } } }));
  await pagina.route("https://query.wikidata.org/**", (r) => r.fulfill({ json: { results: { bindings: [] } } }));
  await pagina.route(`${BASE}/data/**`, (r) => { const u = r.request().url();
    r.fulfill({ json: /cartelera/.test(u) ? CARTELERA : /estrenos/.test(u) ? { estrenos: ESTRENOS } : /catalogo/.test(u) ? CATALOGO : /cines_es/.test(u) ? [{ id: 402, nombre: "Yelmo Ocimax", ciudad: "Gijón" }] : {} }); });
  await pagina.route(`${BASE}/api/**`, async (r) => {
    if (r.request().method() !== "GET" && !/\/api\/demanda/.test(r.request().url())) { estado.vuelo = (estado.vuelo || 0) + 1; estado.maxVuelo = Math.max(estado.maxVuelo || 0, estado.vuelo); if (estado.lentoEscribir) await new Promise((ok) => setTimeout(ok, 300)); estado.vuelo--; }
    const u = new URL(r.request().url()), q = u.searchParams, m = r.request().method(), ruta = u.pathname.slice(5);
    if (ruta === "wm") return r.fulfill({ status: 502, body: "{}" }); // la pasarela «falla»: se usa Wikidata directo
    if (ruta === "imdb" && /resident/i.test(q.get("q"))) return r.fulfill({ json: [
      { imdb: "tt35538033", titulo: "Resident Evil", anio: anio + 1, reparto: "Austin Abrams", poster: POSTER + "#2026" },
      { imdb: "tt0120804", titulo: "Resident Evil", anio: 2002, reparto: "Milla Jovovich, Michelle Rodriguez", poster: POSTER + "#2002" }] });
    if (ruta === "imdb" && q.get("q") === "tt99999") return r.fulfill({ json: { pelis: [{ imdb: "tt99999", titulo: "Avengers: Doomsday", anio: anio + 1, reparto: "Robert Downey Jr.", poster: POSTER }], personas: [] } });
    if (ruta === "imdb") return r.fulfill({ json: q.get("todo") ? IMDB : IMDB.pelis });
    if (ruta === "reparto") { estado.reparto = (estado.reparto || 0) + 1; return r.fulfill({ json: { reparto: q.get("imdb") === "tt1649419" ? [{ n: "Naomi Watts", p: "María Bennett" }, { n: "Actriz De Tmdb", p: "La vecina" }] : [] } }); }
    if (ruta === "poster") return r.fulfill({ json: { poster: POSTER, imdb: q.get("imdb") || "tt1673434" } });
    if (ruta === "taquilla") return r.fulfill({ json: { mundial: 888875751, domestica: 293144686, internacional: 595731065, presupuesto: 120000000, ...(q.get("detalle") ? {
      apertura: 141067634, distribuidora: "Lionsgate", cinesMax: 4070, enCartel: ["2012-11-16", "2013-02-21"],
      paises: [{ p: "United Kingdom", region: "EMEA", total: 40000000 }, { p: "Spain", region: "EMEA", total: 21000000 }, { p: "Brazil", region: "LATAM", total: 30000000 }],
      semanas: [{ f: "Nov 16-18", puesto: 1, bruto: 141067634, cines: 4070, media: 34660, acum: 141067634, n: 1 }, { f: "Nov 23-25", puesto: 1, bruto: 43000000, cambio: "-69.5%", cines: 4070, media: 10565, acum: 227000000, n: 2 }],
      mercados: [{ p: "Spain", fecha: "2012-11-16", apertura: 5000000, total: 21000000 }] } : {}) } });
    if (ruta === "explorar") { estado.explorar = [...(estado.explorar || []), Object.fromEntries(q)]; return r.fulfill({ json: { total: 2, tras: null, items: [
      { t: "Prisoners", o: "Prisoners", a: 2013, d: 153, g: ["trl", "crm"], c: ["US"], dir: ["Denis Villeneuve"], tt: "tt1392214", i: [8.2, 800000], pl: [{ k: "nfx", t: "suscripcion" }], p: POSTER },
      { t: "Comedia ligera", o: "Light Comedy", a: 2021, d: 95, g: ["cmy"], c: ["ES"], dir: ["Alguien"], tt: "tt9999001", i: [5.1, 2000], pl: [{ k: "prv", t: "suscripcion" }], p: POSTER }] } }); }
    if (ruta === "novedades") return r.fulfill({ json: [{ t: "Recién llegada", a: 2025, d: 110, g: ["drm"], tt: "tt9999002", i: [7.0, 9000], pl: [{ k: "nfx", t: "suscripcion" }], p: POSTER, nueva: "2026-12-01" }] });
    if (ruta === "plataformas") return r.fulfill({ json: /sociedad/i.test(q.get("t")) ? [{ plataforma: "Netflix", tipo: "suscripcion" }]
      : q.get("serie") && /breaking bad/i.test(q.get("t")) ? [{ plataforma: "Movistar Plus+", tipo: "suscripcion" }] : [] }); // una serie solo se encuentra si se pide como serie
    if (ruta === "episodios") { estado.episodios = Object.fromEntries(q); const ep = (e, v, t) => ({ e, v, n: 20000 + e, tt: `tt9${e}`, ...(t ? { t } : {}) });
      return r.fulfill({ json: { tm: "tv:1396", temporadas: [{ n: 1, eps: [ep(1, 9.0, "Piloto"), ep(2, 8.6), ep(3, 8.7)] }, { n: 2, eps: [ep(1, 9.3), ep(2, 9.9, "Ozymandias"), ep(3, 9.1), ep(4, 8.2)] }] } }); }
    if (ruta === "notas" && q.get("serie")) { estado.notasSerie = Object.fromEntries(q); return r.fulfill({ json: { fa: { v: 8.8, n: 108455 }, sc: { usuarios: 4.7 }, mc: { v: 87, n: 98 }, tm: { v: 8.9, n: 15000 } } }); }
    if (ruta.startsWith("series/") && m === "PUT") { const id = ruta.split("/")[1], x = estado.db.series.find((y) => y.id === id); Object.assign(x, JSON.parse(r.request().postData())); estado.putSerie = x; return r.fulfill({ json: x }); }
    if (ruta === "notas") return r.fulfill({ json: q.get("fa") === "400700" ? { fa: { v: 5.3, n: 40000 }, lb: { v: 2.9, n: 90000 } } : {} });
    if (ruta === "demanda") return r.fulfill({ json: { ok: true } });
    if (ruta === "salud") { if (m === "POST") estado.saludPost = (estado.saludPost || 0) + 1; return r.fulfill({ json: estado.salud || { comprobado: "2026-12-08T10:00:00", fuentes: [], problemas: 0, avisos: 0 } }); }
    if (ruta === "db") return estado.lento ? setTimeout(() => r.fulfill({ json: estado.db }), 3000) : r.fulfill({ json: estado.db });
    if (ruta === "peliculas" && m === "POST") { const b = JSON.parse(r.request().postData()); estado.post = b; const p = { ...b, id: "p9", "añadido": new Date().toISOString() }; estado.db.peliculas.push(p); return r.fulfill({ json: p }); }
    if (ruta === "sync" && m === "POST") { const b = JSON.parse(r.request().postData()); for (const col of ["peliculas", "series", "pendientes"]) for (const it of b[col] || []) { const i = estado.db[col].findIndex((x) => x.id === it.id); if (i >= 0) estado.db[col][i] = it; else estado.db[col].push(it); } estado.syncs = (estado.syncs || 0) + 1; return r.fulfill({ json: estado.db }); }
    if (ruta === "preferencias" && m === "PUT") { const b = JSON.parse(r.request().postData()); estado.db.preferencias = { ...(estado.db.preferencias || {}), ...(Array.isArray(b.cines) ? { cines: b.cines } : {}), ...("gustos" in b ? { gustos: b.gustos } : {}), ...(Array.isArray(b.listas) ? { listas: b.listas } : {}), ...(b.personalizar ? { personalizar: b.personalizar } : {}), mod: new Date().toISOString() }; return r.fulfill({ json: estado.db.preferencias }); }
    if (ruta === "series" && m === "POST") { const b = { ...JSON.parse(r.request().postData()), id: "s" + (estado.db.series.length + 9) }; estado.db.series.push(b); estado.serie = b; return r.fulfill({ json: b }); }
    if (ruta === "pendientes" && m === "POST") { const w = { ...JSON.parse(r.request().postData()), id: "w" + (estado.db.pendientes.length + 9) }; estado.db.pendientes.push(w); return r.fulfill({ json: w }); }
    if (ruta.startsWith("pendientes/") && m === "DELETE") { const id = ruta.split("/")[1]; estado.db.pendientes = estado.db.pendientes.filter((x) => x.id !== id); return r.fulfill({ json: { ok: true } }); }
    if (ruta.startsWith("pendientes/") && m === "PUT") { const id = ruta.split("/")[1], w = estado.db.pendientes.find((x) => x.id === id); if (!w) return r.fulfill({ status: 404, json: { error: "No existe" } }); Object.assign(w, JSON.parse(r.request().postData())); return r.fulfill({ json: w }); }
    if (ruta.startsWith("peliculas/") && m === "PUT") { const id = ruta.split("/")[1], b = JSON.parse(r.request().postData()); estado.puts.push([id, b]);
      const p = estado.db.peliculas.find((x) => x.id === id); Object.assign(p, b); return r.fulfill({ json: p }); }
    return r.fulfill({ json: {} });
  });
  await pagina.addInitScript(() => localStorage.setItem("cine.pin", "1234"));
}

const navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
let fallos = 0;
let turno = 0;
async function prueba(nombre, fn, ancho = 1280) {
  if (process.env.SOLO && !nombre.includes(process.env.SOLO)) return; // una sola prueba: SOLO="parte del nombre"
  if (process.env.PARTE) { const [n, de] = process.env.PARTE.split("/").map(Number); if (turno++ % de !== n - 1) return; } // repartidas entre varios procesos: PARTE=1/3
  const estado = { db: db0(), errores: [], puts: [], post: null };
  const pagina = await navegador.newPage({ viewport: { width: ancho, height: 900 } });
  await preparar(pagina, estado);
  try {
    await fn(pagina, estado);
    if (process.env.CAPTURAS) await pagina.screenshot({ path: join(process.env.CAPTURAS, nombre.split(":")[0].replace(/\W+/g, "_") + ".png"), fullPage: true });
    assert.deepEqual(estado.errores, [], "errores de JavaScript");
    console.log(`✓ ${nombre}`);
  } catch (e) {
    fallos++;
    console.log(`✗ ${nombre}\n  ${e.message.split("\n").join("\n  ")}`);
  }
  await pagina.close();
}
const ir = (p, hash) => p.goto(`${BASE}/?vitrina${hash}`);

await prueba("Añadir: reconoce un título aproximado y guarda cartel, géneros, reparto y taquilla", async (p, e) => {
  await ir(p, "#/anadir");
  await p.fill("#rg_titulo", "crepusculo amanecer parte 2");
  await p.click("#rgMas summary");
  await p.fill("#rg_anio", "2012");
  await p.fill("#rg_nota", "6");
  await p.fill("#rg_fecha", "2026-11-01");
  await p.fill("#rg_lugar", "Yelmo Ocimax");
  await p.fill("#rg_resena", "Más entretenida de lo que esperaba");
  await p.waitForSelector(".rg-info .rg-t", { timeout: 8000 });
  assert.match(await p.textContent(".rg-t"), /Amanecer parte 2/i);
  assert.equal(await p.inputValue("#rg_duracion"), "115", "rellena la duración");
  await p.click("#rgSave");
  await p.waitForFunction(() => !document.querySelector(".xl-guardando"), null, { timeout: 8000 });
  const b = e.post;
  assert.ok(b, "se ha guardado");
  assert.equal(b.titulo, "Crepúsculo: Amanecer parte 2");
  assert.equal(b.nota, 6);
  assert.equal(b.fechaVisto, "2026-11-01", "fecha en que la viste");
  assert.equal(b.lugar, "Yelmo Ocimax", "dónde la viste");
  assert.equal(b.resena, "Más entretenida de lo que esperaba", "reseña rápida");
  assert.ok(b.poster, "cartel");
  assert.ok(b.generos.length, "géneros");
  assert.equal(b.ids.wikidata, "Q1");
  assert.deepEqual(b.reparto.map((x) => x.n), ["Kristen Stewart", "Robert Pattinson"]);
  assert.equal(b.taquilla.mundial, 888875751);
  assert.equal(b.presupuesto, 120000000);
  assert.ok(b.tituloEn);
});

await prueba("Ficha: créditos, reparto y taquilla", async (p) => {
  await ir(p, "#/coleccion?ficha=p1");
  await p.waitForSelector(".fd .fd-creditos", { timeout: 8000 });
  assert.match(await p.textContent(".fd .fd-creditos"), /1 h 54 min/);
  assert.equal(await p.textContent(".fd-tipo"), "Ficha rápida");
  await p.waitForSelector("#fReparto .pe-n", { timeout: 8000 });
  assert.match(await p.textContent("#fReparto"), /Naomi Watts/);
  assert.match(await p.textContent("#fTaquilla"), /198,1 M/);
  assert.ok(await p.$(".tq-c.tq-dom"));
  assert.ok(!(await p.$(".tq-sello")), "4,4 veces su presupuesto: buena taquilla, pero no taquillazo");
  await p.waitForSelector("#fReparto .pe-r", { timeout: 8000 });
  assert.match(await p.textContent("#fReparto"), /María Bennett/, "personaje junto al actor");
  await p.waitForSelector("#fTrama .sinopsis", { timeout: 8000 });
  assert.doesNotMatch(await p.textContent(".fc"), /Fuente:/);
  assert.match(await p.textContent("#fTrama"), /tsunami de 2004/);
  assert.ok(await p.$('#fTrailer a[href*="watch?v=abc123XYZ"]'), "tráiler oficial");
  assert.ok(await p.$('#fTrailer a[href*="espa%C3%B1ol"]'), "tráiler en español");
  assert.doesNotMatch(await p.textContent(".fc"), /Rotten Tomatoes/);
});

await prueba("Seis webs: Metacritic y TMDb con su logo, en la nota de las webs y con la sinopsis en español", async (p, e) => {
  e.db.peliculas[0] = { ...e.db.peliculas[0], ids: { ...(e.db.peliculas[0].ids || {}), filmaffinity: "900900", letterboxd: "the-impossible", allocine: "190000", metacritic: "movie/the-impossible", tmdb: "80278" } };
  const pedidas = [];
  await p.route(`${BASE}/api/notas**`, (r) => { const q = new URL(r.request().url()).searchParams; pedidas.push(Object.fromEntries(q));
    return r.fulfill({ json: { fa: { v: 6.8, n: 70000 }, lb: { v: 3.6, n: 200000 }, sc: { prensa: 3.8, usuarios: 4.1 }, mc: { v: 73, n: 40 }, tm: { v: 7.4, n: 5000 },
      sinopsis: "Una familia de vacaciones en Tailandia se separa por el tsunami de 2004. Cada uno lucha por sobrevivir y volver a encontrarse. La madre, herida, se aferra a su hijo mayor mientras el padre busca a los pequeños entre el caos de los hospitales y los campamentos. Basada en una historia real que conmovió al mundo entero y que se contó en todas partes durante años. Y una frase más para que haya que recortar la sinopsis en la ficha rápida." } }); });
  await ir(p, `#/coleccion?ficha=${e.db.peliculas[0].id}`);
  await p.waitForFunction(() => document.querySelectorAll("#fNotas .nw:not(.nw-sin)").length === 5, null, { timeout: 8000 }); // IMDb no viene en este simulacro
  const txt = await p.textContent("#fNotas");
  assert.match(txt, /73\s*\/100/, "Metascore sobre 100");
  assert.match(txt, /7,4\s*\/10/, "TMDb sobre 10");
  assert.ok(await p.$('#fNotas img[src$="metacritic.png"]') && await p.$('#fNotas img[src$="tmdb.png"]'), "con sus logotipos");
  const q = pedidas[0];
  assert.equal(q.mc, "movie/the-impossible"); assert.equal(q.tm, "80278");
  await p.waitForFunction(() => /Tailandia se separa/.test(document.querySelector("#fTrama")?.textContent || ""), null, { timeout: 8000 });
  const sin = await p.textContent("#fTrama .sinopsis");
  assert.ok(sin.length <= 1150 && /\.$/.test(sin.trim()), `sinopsis en frases completas (${sin.length})`);
  // la ficha rápida la recorta a líneas enteras para que quepa sin desplazarse (se abre al tocarla)
  assert.ok(await p.$eval("#fTrama .sinopsis", (e) => e.scrollHeight <= e.clientHeight + 2 || e.classList.contains("recortada")), "la ficha rápida recorta");
  const m = await p.evaluate(() => mediaWebs({ fa: { v: 6.8 }, lb: { v: 3.6 }, sc: { prensa: 3.8, usuarios: 4.1 }, mc: { v: 73 }, tm: { v: 7.4, n: 5000 } }));
  assert.deepEqual({ v: m.v, n: m.n }, { v: 7.3, n: 5 }, "Metacritic sobre 100 y TMDb cuentan en la media");
  assert.equal(await p.evaluate(() => mediaWebs({ tm: { v: 9.9, n: 3 } })), null, "TMDb con menos de 20 votos no cuenta");
  assert.equal(await p.evaluate(() => WEBS_FINAL.length), 6, "las 6 en la nota final de Personalizar");
});

await prueba("Ficha incompleta: se completa sola al abrirla", async (p, e) => {
  e.db.peliculas[1] = { ...e.db.peliculas[1], titulo: "crepusculo amanecer parte 2", anio: 2012 };
  await ir(p, "#/coleccion?ficha=p22");
  await p.waitForFunction(() => document.querySelector("#fTaquilla")?.textContent.includes("888,9"), null, { timeout: 10000 });
  const cambios = Object.assign({}, ...e.puts.filter(([id]) => id === "p22").map(([, b]) => b));
  assert.ok(cambios.poster && cambios.reparto && cambios.tituloEn && cambios.completado, JSON.stringify(Object.keys(cambios)));
});

await prueba("Al abrir la web se completan solas las últimas añadidas (Resident Evil sin año: la de 2002)", async (p, e) => {
  e.db.peliculas.push({ id: "p30", titulo: "Resident Evil", nota: 6, ids: {}, taquilla: {}, generos: [], "añadido": new Date().toISOString() });
  await ir(p, "#/coleccion");
  await p.waitForFunction(() => document.querySelector("#toast") && /completada/.test(document.querySelector("#toast").textContent), null, { timeout: 15000 });
  const x = e.db.peliculas.find((y) => y.id === "p30");
  assert.equal(x.ids.imdb, "tt0120804");
  assert.equal(x.director, "Paul W. S. Anderson");
  assert.ok(x.poster && x.generos.length && x.reparto.length && x.taquilla.consultado);
});

await prueba("Buscador: tu colección al instante y personas y películas de IMDb", async (p) => {
  await ir(p, "#/buscar");
  const t0 = Date.now();
  await p.fill("#bq", "bayona");
  await p.waitForSelector("#bqRes .pcard", { timeout: 3000 });
  await p.waitForSelector(".bq-pers .pe-pers", { timeout: 5000 });
  assert.ok(Date.now() - t0 < 3000, `tarda ${Date.now() - t0} ms`);
  assert.match(await p.textContent("#bqRes"), /En tu colección · 2/);
  assert.match(await p.textContent(".bq-pers"), /J\.A\. Bayona/);
});

await prueba("Buscador: también series (las tuyas y las de IMDb, que se apuntan con un clic)", async (p, e) => {
  e.db.series = [{ id: "s1", titulo: "Breaking Bad", anios: "2008–2013", tipo: "Serie", nota: 9.5 }];
  await ir(p, "#/buscar?q=breaking");
  await p.waitForFunction(() => /Tus series · 1/.test(document.querySelector("#bqRes")?.textContent || ""), null, { timeout: 5000 });
  await p.waitForSelector(".bq-serie", { timeout: 5000 });
  const nombres = await p.$$eval(".bq-serie .t", (L) => L.map((x) => x.textContent));
  assert.deepEqual(nombres, ["Better Call Saul"], "la que ya tienes no se repite");
  await p.click(".bq-serie [data-bqserie]");
  await p.waitForSelector("#ssave", { timeout: 3000 });
  assert.equal(await p.inputValue('#modal [name="titulo"]'), "Better Call Saul");
  await p.click("#ssave");
  await p.waitForFunction(() => document.querySelector("#toast")?.textContent.includes("Serie guardada"), null, { timeout: 5000 });
  assert.equal(e.serie.titulo, "Better Call Saul");
  assert.equal(e.serie.ids.imdb, "tt3032476");
  assert.equal(e.serie.anios, "2015–2022");
});

await prueba("Series: tu serie abre su ficha completa con las notas de las webs", async (p, e) => {
  e.db.series = [{ id: "s1", titulo: "Breaking Bad", anios: "2008–2013", tipo: "Serie", nota: 9.5, resena: "La mejor." },
    { id: "s2", titulo: "Lost", anios: "2004–2010", tipo: "Serie", nota: 7, notasWeb: { t: "2026-12-01", fa: [7.4, 90000], tm: [7.9, 4000] } }];
  await ir(p, "#/coleccion?t=series");
  await p.waitForSelector('[data-serie="s1"]', { timeout: 5000 });
  await p.$eval('[data-serie="s1"]', (b) => b.click());
  await p.waitForSelector("#fdRapida .fd-creditos", { timeout: 8000 });
  const t = await p.textContent("#fdRapida");
  assert.match(t, /Vince Gilligan/); assert.match(t, /AMC/); assert.match(t, /Temporadas\s*5/); assert.match(t, /Episodios\s*62/); assert.match(t, /Tu nota/); assert.match(t, /La mejor\./);
  await p.waitForFunction(() => /8,8/.test(document.querySelector("#fdRapida #fNotas")?.textContent || ""), null, { timeout: 8000 });
  const notas = await p.textContent("#fdRapida #fNotas");
  assert.match(notas, /87/, "Metacritic"); assert.doesNotMatch(notas, /Letterboxd/, "Letterboxd no tiene series");
  assert.equal(e.notasSerie.ac, "s3517"); assert.equal(e.notasSerie.tm, "tv:1396"); assert.equal(e.notasSerie.mc, "tv/breaking-bad");
  assert.equal(e.putSerie && e.putSerie.ids.imdb, "tt0903747", "guarda su id de IMDb para la próxima vez");
  assert.equal(await p.$("#fdRapida #pePred"), null, "sin predicción de película");
  // nota final (mitad tuya, mitad webs), guardada en tu serie como en las películas
  await p.waitForFunction(() => /Nota final/.test(document.querySelector("#fdRapida #fdFinal")?.textContent || ""), null, { timeout: 8000 });
  await p.waitForFunction(() => S.db.series[0].notasWeb && S.db.series[0].notasWeb.fa, null, { timeout: 8000 });
  assert.equal(e.putSerie.notasWeb.fa[0], 8.8, "las notas de las webs se guardan en tu serie");
  assert.equal(e.putSerie.notasWeb.mc[0], 87);
  const fin = await p.evaluate(() => notaFinal(S.db.series[0]));
  assert.ok(fin > 8.9 && fin < 9.5, String(fin));
  assert.match(await p.textContent("#fdRapida"), /Tu serie favorita de las 2/);
  assert.match(await p.textContent("#fdRapida"), /Otras series que te gustaron/);
  assert.match(await p.evaluate(() => serieCard(S.db.series[1])), /Nota final/, "las carátulas llevan la nota final");
  assert.equal(await p.evaluate(() => (S.collS.sort = "nota", seriesFiltradas().map((x) => x.id).join())), "s1,s2");
  // la página completa: sin pestaña de taquilla
  await ir(p, "#/pelicula?q=Q60");
  await p.waitForSelector(".pgc-tabs", { timeout: 8000 });
  const tabs = await p.$$eval(".pgc-tabs button", (L) => L.map((x) => x.dataset.pgt));
  assert.ok(!tabs.includes("taquilla") && tabs.includes("notas"), tabs.join());
  assert.match(await p.textContent(".fd-tipo"), /Página de la serie/);
  // episodios (nota de IMDb de cada uno, como SeriesGraph): resumen en el Resumen y pestaña propia
  await p.waitForSelector(".pgc-res .ep-res .ep-barra", { timeout: 8000 });
  const res = await p.textContent(".pgc-res .ep-res");
  assert.match(res, /2 temporadas · 7 episodios/); assert.match(res, /Mejor episodio.*T2·E2 «Ozymandias»/);
  assert.equal(await p.getAttribute(".ep-res .ep-sg", "href"), "https://seriesgraph.com/show/1396");
  assert.equal(e.episodios.tt, "tt0903747"); assert.equal(e.episodios.tm, "tv:1396");
  assert.ok(tabs.includes("episodios"), "pestaña Episodios");
  await p.click('[data-pgt="episodios"]');
  await p.waitForSelector(".ep-rej", { timeout: 8000 });
  assert.equal(await p.$$eval(".ep-rej tbody .ep-c", (L) => L.length), 7, "una casilla por episodio");
  assert.equal(await p.$$eval(".ep-rej tbody tr", (L) => L.length), 4, "tantas filas como episodios tiene la temporada más larga");
  assert.match(await p.textContent(".ep-cifras"), /Mejor temporadaT2/); assert.match(await p.textContent(".ep-cifras"), /Peor episodio8,2/);
  assert.equal(await p.$$eval(".ep-graf circle", (L) => L.length), 7);
  assert.match(await p.textContent(".ep-top li:first-child"), /Ozymandias/);
  assert.deepEqual(e.errores, []);
});

await prueba("Países escritos siempre igual («Estados unidos» = «Estados Unidos»)", async (p, e) => {
  e.db.peliculas[0] = { ...e.db.peliculas[0], pais: "Estados unidos" };
  await ir(p, "#/coleccion");
  await p.waitForFunction(() => typeof S !== "undefined" && S.db && S.db.peliculas && S.db.peliculas.length, null, { timeout: 5000 });
  assert.equal(await p.evaluate(() => S.db.peliculas[0].pais), "Estados Unidos");
  assert.deepEqual(await p.evaluate(() => ["EE. UU.", "USA", "Reino unido, Estados unidos", "Corea del sur", "España"].map(paisBonito)),
    ["Estados Unidos", "Estados Unidos", "Reino Unido, Estados Unidos", "Corea del Sur", "España"]);
});

await prueba("Página de película (desde el id de IMDb)", async (p) => {
  await ir(p, "#/pelicula?imdb=tt1673434");
  await p.waitForSelector(".pgc .fd", { timeout: 8000 });
  assert.match(await p.textContent("h1"), /Amanecer parte 2/i);
  assert.match(await p.textContent(".pgc .fd-creditos"), /Bill Condon/);
  assert.match(await p.textContent(".pgc-res"), /Kristen Stewart/);
  await p.waitForSelector("#peTaquilla .tq-cifra", { timeout: 8000 });
});

await prueba("Página de la película: pestañas de reparto, taquilla, premios, notas y datos", async (p) => {
  await ir(p, "#/pelicula?q=Q1&tab=reparto"); // se puede llegar directamente a una pestaña
  await p.waitForSelector(".pgr-rej .pgr-a", { timeout: 8000 });
  assert.match(await p.textContent(".pgr-rej"), /Kristen Stewart/);
  assert.match(await p.textContent(".pgr-eq"), /Dirección.*Bill Condon/);
  assert.ok(await p.isHidden('[data-panel="resumen"]'), "solo se ve la pestaña elegida");
  await p.fill("#pgrQ", "pattinson");
  assert.ok(await p.isHidden('.pgr-a[href="#/persona?q=Q3"]'), "el buscador del reparto filtra");
  await p.click('[data-pgt="taquilla"]');
  await p.waitForSelector(".pgq-total", { timeout: 8000 });
  assert.match(await p.evaluate(() => location.hash), /&tab=taquilla$/);
  assert.match(await p.textContent(".pgq-total"), /888,9 M/);
  assert.match(await p.textContent(".pgq-total"), /Taquillazo/, "7,4 veces el presupuesto");
  assert.match(await p.textContent(".pgq-paises"), /España/, "países en español");
  assert.ok(await p.$(".pgq-graf rect"), "gráfico de los fines de semana");
  assert.match(await p.textContent(".pgq-es"), /España/);
  await p.click('[data-pgt="premios"]');
  await p.waitForSelector(".pgc-premios .empty", { timeout: 8000 });
  await p.click('[data-pgt="notas"]');
  await p.waitForSelector(".pgn-web", { timeout: 8000 });
  assert.match(await p.textContent(".pgn-webs"), /FilmAffinity\s*5,3/);
  await p.click('[data-pgt="datos"]');
  await p.waitForSelector(".pgd", { timeout: 8000 });
  assert.match(await p.textContent(".pgd"), /Wikidata\s*Q1/);
  assert.match(await p.textContent(".pgd"), /Bill Condon|Estados Unidos/);
  await p.click('[data-pgt="resumen"]');
  assert.doesNotMatch(await p.evaluate(() => location.hash), /tab=/);
  await p.waitForSelector("#pgEmp.pg-emp", { timeout: 8000 });
  assert.match(await p.textContent("#pgEmp"), /Producción\s*Summit Entertainment.*Distribución\s*Lionsgate/s, "productoras y distribuidoras");
  assert.ok(await p.$('#pgEmp a[href="#/compania?q=Q710"]'), "las compañías llevan a su página");
  await p.click('.pgc-ir[data-ir="reparto"]');
  assert.ok(await p.isVisible('[data-panel="reparto"]'), "«Todo el reparto» lleva a su pestaña");
  assert.ok(await p.$('.pgr-eq a[href="#/compania?q=Q711"]'), "en Reparto y equipo, las empresas enlazan");
});

await prueba("Página de la película: En España (ICAA) con lo guardado en tu colección", async (p, e) => {
  e.db.peliculas[0].espana = { id: 7, estreno: "2012-10-11", esp: 6123456, rec: 41000000, dist: ["Warner Bros Entertainment España"], prod: [["Apaches Entertainment", 30]] };
  await ir(p, "#/pelicula?q=Q20&pagina=1&tab=taquilla");
  await p.waitForSelector(".pges", { timeout: 8000 });
  assert.match(await p.textContent(".pges"), /6\.123\.456.*41 M€.*Warner Bros Entertainment España/s);
  assert.ok(await p.$('.pges a[href="#/compania?n=Warner%20Bros%20Entertainment%20Espa%C3%B1a"]'), "la distribuidora lleva a su página");
  await p.click('[data-pgt="resumen"]');
  await p.waitForSelector("#pgEmp.pg-emp", { timeout: 8000 });
  assert.match(await p.textContent("#pgEmp"), /En España\s*Warner Bros Entertainment España\s*· 6\.123\.456 espectadores/);
});

await prueba("Página de persona «Ficha»: datos, filmografía, series, colaboradores, biografía y tú", async (p, e) => {
  e.db.series = [{ id: "s1", titulo: "Breaking Bad", anios: "2008–2013", tipo: "Serie", nota: 9.5, ids: { imdb: "tt0903747" } }];
  const ent = (q) => ({ value: "http://www.wikidata.org/entity/" + q });
  await p.route("https://query.wikidata.org/**", (r) => {
    const q = new URL(r.request().url()).searchParams.get("query") || "";
    // sus premios: los de broma o de fans (Razzie, MTV) no salen y los menores (Saturn) no suman
    const PR = [["Q901", "Premio Feroz a la mejor dirección", "g", "Q20"], ["Q902", "Premio Golden Raspberry al peor director", "g", "Q1"], ["Q903", "MTV Movie Award a la mejor pelea", "g", "Q1"],
      ["Q904", "Premio Saturn a la mejor película de fantasía", "n", "Q1"], ["Q905", "Premio del Sindicato de Directores de Estados Unidos al mejor director", "n", "Q20"]]
      .map(([c, n, t, o]) => ({ premio: ent(c), premioLabel: { value: n }, tipo: { value: t }, fecha: { value: "2013-01-01T00:00:00Z" }, obra: ent(o), obraLabel: { value: o === "Q20" ? "Lo imposible" : "Crepúsculo" } }));
    if (/pq:P1686/.test(q)) return r.fulfill({ json: { results: { bindings: PR } } });
    // sus series (seriesde.js): en dos, como creador y en el reparto
    if (/\?f \?prop wd:Q2 \. \?f wdt:P31 \?t/.test(q)) return r.fulfill({ json: { results: { bindings: [["Q60", "Creación", 90], ["Q60", "Reparto", 90], ["Q64", "Reparto", 20]].map(([f, rol, sl]) => ({ f: ent(f), rol: { value: rol }, sl: { value: String(sl) } })) } } });
    if (/AS \?desde/.test(q)) return r.fulfill({ json: { results: { bindings: [{ f: ent("Q60"), tes: { value: "Breaking Bad" }, desde: { value: "2008" }, hasta: { value: "2013" }, imdb: { value: "tt0903747" }, temps: { value: "5" } },
      { f: ent("Q64"), tes: { value: "La miniserie" }, desde: { value: "2020" }, esMini: { value: "1" } }] } } });
    const B = /\?f \?prop wd:Q2 \}/.test(q) ? [["Q1", "Dirección"], ["Q40", "Dirección"], ["Q20", "Reparto"], ["Q20", "Producción"], ["Q50", "Reparto"]].map(([f, rol]) => ({ f: ent(f), rol: { value: rol } }))
      : /SAMPLE\(\?ok\)/.test(q) ? [["Q1", 2012, "tt1673434", 60], ["Q40", 2002, "tt0120804", 50], ["Q20", 2012, "tt1649419", 40], ["Q50", new Date().getFullYear() + 2, "tt9999901", 5]].map(([f, a, i, n]) => ({ f: ent(f), anio: { value: String(a) }, imdb: { value: i }, n: { value: String(n) }, peli: { value: "1" } }))
      : /VALUES \(\?prop \?rol\)/.test(q) ? [{ p: ent("Q3"), rol: { value: "rep" }, n: { value: "2" }, nes: { value: "Kristen Stewart" }, nm: { value: "nm0829576" }, fs: { value: "Q1 Q40" } }]
      : /wdt:P136/.test(q) ? [{ g: ent("Q6"), n: { value: "2" }, nes: { value: "cine fantástico" } }] : [];
    return r.fulfill({ json: { results: { bindings: B } } });
  });
  await ir(p, "#/persona?imdb=nm1291105&n=J.A.%20Bayona");
  await p.waitForSelector(".pz-nombre", { timeout: 8000 });
  assert.match(await p.textContent(".pz-nombre"), /Bill Condon/);
  assert.ok(await p.$(".pz-foto img"), "foto (de IMDb si Wikidata no tiene)");
  assert.ok(!(await p.$("[data-pzd]")), "ya no hay selector de diseños");
  await p.waitForSelector('[data-pzt="series"]', { timeout: 8000 });
  assert.deepEqual(await p.$$eval("[data-pzt]", (b) => b.map((x) => x.dataset.pzt)), ["pelis", "series", "premios", "colab", "bio"], "sus series, aparte de las películas");
  // Películas: filmografía (con la que has visto marcada), tú, géneros y cifras
  await p.waitForFunction(() => document.querySelectorAll(".pz-filmo tbody tr:not(.pz-dec)").length === 4, null, { timeout: 8000 });
  assert.equal((await p.$$(".pz-filmo tr.vista")).length, 1, "Lo imposible: ya la has visto");
  assert.match(await p.textContent(".pb-ffil .seg"), /Dirección · 2[\s\S]*Reparto · 2[\s\S]*Producción · 1/, "todos sus papeles, no solo dirección, reparto y guion");
  assert.match(await p.textContent('.pz-filmo tr:has-text("Lo imposible") small'), /Producción/, "lo que además hizo en esa película");
  assert.deepEqual(await p.$$eval(".pz-filmo thead th", (t) => t.map((x) => x.textContent)), ["Año", "", "Título", "Webs", "Tú"], "nota de las webs, no solo IMDb");
  assert.ok(await p.$(".pz-filmo .ex-web[data-nwtt]"), "cada película pide la nota de las webs");
  assert.ok(!(await p.$(".pz-disp, .pz-disp-caja")), "sin el gráfico «Su carrera en IMDb»");
  assert.match(await p.textContent(".pz-tu"), /Has visto 1 de sus 4 películas/);
  await p.waitForFunction(() => /Fantástico/.test(document.querySelector(".pzb-lado")?.textContent || ""), null, { timeout: 8000 });
  assert.match(await p.textContent(".pz-cifras"), /4\s*películas[\s\S]*1\/4\s*vistas por ti/);
  assert.ok(!(await p.$(".pzb-main .pz-bio-c, .pzb-lema")), "la biografía no se repite arriba");
  // solo cuentan los premios de referencia: Feroz (ganado) y Sindicato de Directores (candidatura)
  await p.waitForFunction(() => /premio/.test(document.querySelector(".pz-cifras")?.textContent || ""), null, { timeout: 8000 });
  assert.match(await p.textContent(".pz-cifras"), /1\s*premio(?!s)[\s\S]*2\s*candidaturas/);
  assert.doesNotMatch(await p.textContent(".pz-estante"), /Saturn|Otros premios|Raspberry|MTV/);
  await p.click('[data-pzt="premios"]');
  await p.waitForSelector(".pb-pfam", { timeout: 8000 });
  const txtPr = await p.textContent(".pzb-main");
  assert.doesNotMatch(txtPr, /Raspberry|MTV/, "Razzie y MTV ni aparecen");
  assert.match(await p.textContent(".pb-pfam"), /Otros premios[\s\S]*no suman/);
  assert.doesNotMatch(await p.textContent(".pb-anios"), /Saturn/, "los menores, solo con su botón");
  await p.click('[data-pfam="menor"]');
  assert.match(await p.textContent(".pb-anios"), /Saturn/);
  await p.click('[data-pzt="pelis"]');
  // la siguiente para ti, a pendientes (una vez y sin abrir la película)
  const antes = e.db.pendientes.length;
  await p.click(".pz-tu [data-pzpend]");
  await p.waitForSelector(".pz-tu .pz-ya", { timeout: 8000 });
  assert.equal(e.db.pendientes.length, antes + 1);
  assert.match(e.db.pendientes.at(-1).titulo, /Crepúsculo|Resident Evil/);
  assert.match(await p.evaluate(() => location.hash), /persona/, "sigue en la página de la persona");
  // próximamente: la de dentro de dos años, aparte y fuera de «Conocido por»
  assert.deepEqual(await p.$$eval(".pz-prox .pz-px-n", (x) => x.map((y) => y.textContent)), ["El regreso"]);
  assert.ok(!/El regreso/.test(await p.textContent(".pz-tira")), "una por estrenar no es «conocido por»");
  // tocar una que no has visto abre su FICHA RÁPIDA (ventana) y te quedas en la persona
  await p.click('.pz-filmo tr:has-text("Resident Evil") b');
  await p.waitForSelector("#modal:not([hidden]) .fd-rapida .fd-t", { timeout: 8000 });
  assert.match(await p.textContent("#modal .fd-tipo"), /Ficha rápida/);
  assert.match(await p.textContent("#modal .fd-t"), /Resident Evil/);
  assert.ok(await p.$('#modal a[data-pagina][href="#/pelicula?q=Q40"]'), "con «Página completa»");
  assert.match(await p.evaluate(() => location.hash), /persona/, "sin salir de la persona");
  await p.keyboard.press("Escape");
  await p.waitForSelector("#modal[hidden]", { state: "attached", timeout: 4000 });
  // colaboradores y biografía
  await p.click('[data-pzt="colab"]');
  await p.waitForFunction(() => /Kristen Stewart[\s\S]*2 películas/.test(document.querySelector(".pz-panel")?.textContent || ""), null, { timeout: 8000 });
  await p.click('[data-pzt="bio"]');
  await p.waitForSelector(".pz-panel .pz-bio, .pz-panel .dim", { timeout: 8000 });
  // sus series: la tuya marcada con tu nota, papeles y filtros; tocarla abre su ficha rápida
  await p.click('[data-pzt="series"]');
  await p.waitForSelector(".sd-rej .sd-carta", { timeout: 8000 });
  assert.match(await p.textContent(".sd-linea"), /2 series · has visto 1 · tu media 9,5/);
  assert.match(await p.textContent(".sd-rej"), /Breaking Bad\s*2008–2013 · 5 temporadas · Creación · Reparto/);
  assert.match(await p.textContent(".sd-rej"), /La miniserie\s*2020– · Miniserie · Reparto/);
  assert.ok(await p.$('.sd-mia[href="#/pelicula?q=Q60&serie=s1"]'), "la tuya, con tu serie");
  // la que no has visto, a pendientes (sin abrir su ficha)
  assert.ok(!(await p.$('.sd-mia [data-sdpend]')), "las vistas no llevan el botón");
  await p.click('[data-sdpend="Q64"]');
  await p.waitForFunction(() => S.db.pendientes.some((w) => w.serie && w.titulo === "La miniserie" && w.ids.wikidata === "Q64" && !String(w.id).startsWith("tmp")), null, { timeout: 5000 });
  assert.ok(await p.$('[data-sdpend="Q64"].on'));
  assert.ok(await p.$("#modal[hidden]"), "no abre la ficha");
  await p.click('[data-sd="rol:Creación"]');
  assert.equal(await p.$$eval(".sd-rej .sd-carta", (L) => L.length), 1);
  await p.click('[data-sd="ver:faltan"]');
  assert.match(await p.textContent(".pz-panel"), /Ninguna con estos filtros/);
});

await prueba("Película sin estrenar (FilmAffinity): página con cuenta atrás y guardar en pendientes", async (p, e) => {
  await ir(p, "#/pelicula?fa=777");
  await p.waitForSelector(".px-cuenta", { timeout: 8000 });
  assert.match(await p.textContent(".px-cuenta"), new RegExp(`17 de diciembre ${anio + 1}`));
  assert.match(await p.textContent(".pg .fd"), /Doctor Doom/);
  assert.ok(!(await p.$("#peVista")), "sin «La he visto»");
  await p.click("#pxPend");
  await p.waitForFunction(() => /Ya está en tus pendientes/.test(document.querySelector(".fd-acts")?.textContent || ""), null, { timeout: 8000 });
  const w = e.db.pendientes.at(-1);
  assert.equal(w.estreno, `${anio + 1}-12-17`);
  assert.ok(w.poster);
  await ir(p, "#/pendientes");
  await p.waitForSelector(".pd3 .aviso-estreno", { timeout: 8000 });
});

await prueba("Película anunciada que Wikidata no tiene (desde el buscador)", async (p) => {
  await ir(p, "#/pelicula?imdb=tt99999");
  await p.waitForSelector(".px-cuenta", { timeout: 8000 });
  assert.match(await p.textContent("h1"), /Vengadores: Doomsday/, "cruza con el estreno de FilmAffinity");
  assert.ok(await p.$("#pxPend"));
});

await prueba("Arranque instantáneo con la copia guardada", async (p, e) => {
  await ir(p, "#/coleccion");
  await p.waitForSelector(".pcard", { timeout: 8000 });
  await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  e.lento = true;
  const t0 = Date.now();
  await p.reload();
  await p.waitForSelector(".pcard", { timeout: 8000 });
  assert.ok(Date.now() - t0 < 1500, `${Date.now() - t0} ms`);
});

await prueba("Para ti: película para hoy y bloques que abren su ficha, ordenados por lo que te gustará", async (p) => {
  await ir(p, "#/recomendaciones");
  await p.waitForSelector(".rec-hoy", { timeout: 8000 });
  const hoy = await p.textContent(".rec-hoy-t");
  assert.doesNotMatch(hoy, /Torrente/, "la peor no es la de hoy");
  assert.match(await p.getAttribute(".rec-hoy-t", "href"), /#\/pelicula\?q=Q5[01]/);
  assert.match(await p.textContent(".rec-hoy"), /% de que te guste/);
});

await prueba("Película no vista ya estrenada: nota de las webs (sin la tuya)", async (p) => {
  await ir(p, "#/pelicula?q=Q1");
  await p.waitForFunction(() => /Nota de las webs/.test(document.querySelector("#fdWebs")?.textContent || ""), null, { timeout: 8000 });
  assert.match(await p.textContent("#fdWebs"), /5,6/, "media de FilmAffinity 5,3 y Letterboxd 2,9×2");
  assert.ok(!(await p.$("#fdFinal")), "sin tu nota no hay nota final");
});

await prueba("Cartelera con pestaña de estrenos; los estrenos y las sesiones abren su ficha", async (p) => {
  await ir(p, "#/estrenos");
  await p.waitForSelector(".pestanas a.on", { timeout: 8000 });
  assert.match(await p.textContent(".pestanas a.on"), /Próximos estrenos/);
  await p.click(".tke-e[data-href]");
  await p.waitForSelector(".px-cuenta", { timeout: 8000 });
  await ir(p, "#/cartelera");
  await p.waitForSelector(".pestanas", { timeout: 8000 });
});

await prueba("Estadísticas: Tu ficha de cinéfilo (con lo de Mis gustos) y Tu año", async (p, e) => {
  coleccionGrande(e);
  await ir(p, "#/estadisticas");
  await p.waitForSelector(".es-a .es-mosaico", { timeout: 8000 });
  assert.match(await p.textContent(".pestanas a.on"), /Tu ficha/);
  assert.equal(await p.$$eval(".pestanas a", (x) => x.length), 2, "Resumen y Mis gustos van juntos");
  assert.ok(await p.$(".es-adn a[href*='genre=']"), "los géneros llevan a tu colección");
  assert.ok(await p.$(".es-mapa circle"), "mapa de países");
  assert.match(await p.textContent(".es-retrato"), /Eres un espectador/);
  assert.equal(await p.$$eval(".es-olimpo .es-ol", (x) => x.length), 10, "tu Olimpo");
  assert.match(await p.textContent(".es-ideal"), /Una película de/);
  assert.match(await p.textContent(".es-a"), /Dónde la ves[\s\S]*(Netflix|Yelmo)/);
  assert.ok(await p.$(".es-anios a[href*='t=anio']"), "año a año lleva a Tu año en cine");
  await p.click(".es-carta .es-plus > summary");
  assert.ok(await p.$(".es-plus[open] .es-rank li"), "ver más directores");
  await ir(p, "#/gustos");
  await p.waitForSelector(".es-a", { timeout: 8000 });
  assert.match(p.url(), /#\/estadisticas$/);
  await ir(p, "#/estadisticas?t=anio");
  await p.waitForFunction(() => /Tu año/.test(document.querySelector(".pestanas a.on")?.textContent || ""), null, { timeout: 8000 });
});

await prueba("Colección: panel lateral con Películas y Series, filtros y buscador", async (p, e) => {
  e.db.series.push({ id: "s1", titulo: "Breaking Bad", anios: "2008–2013", tipo: "Serie", pais: "Estados Unidos", nota: 9.5 }, { id: "s2", titulo: "Planeta Tierra", anios: "2006", tipo: "Documental", pais: "Reino Unido", nota: 9 });
  e.db.peliculas[1].generos = ["Terror"];
  await ir(p, "#/coleccion");
  await p.waitForSelector(".col-pest a.on", { timeout: 8000 });
  assert.match(await p.textContent(".col-pest a.on"), /Películas\s*2/);
  assert.equal(await p.$$eval("#collRes .pcard", (x) => x.length), 2);
  await p.selectOption("#fgenero", "Terror");
  assert.equal(await p.$$eval("#collRes .pcard", (x) => x.length), 1);
  await p.click('[data-quita="g"]');
  assert.equal(await p.$$eval("#collRes .pcard", (x) => x.length), 2);
  await p.selectOption("#fmin", "8");
  assert.equal(await p.$$eval("#collRes .pcard", (x) => x.length), 1, "nota final mínima");
  await p.click('.col-pest a[href="#/coleccion?t=series"]');
  await p.waitForSelector('[data-serie="s1"]', { timeout: 8000 });
  assert.equal(await p.$$eval("#collRes .pcard", (x) => x.length), 2);
  await p.fill("#fq", "breaking");
  await p.waitForFunction(() => document.querySelectorAll("#collRes .pcard").length === 1, null, { timeout: 3000 });
  await ir(p, "#/series");
  await p.waitForFunction(() => location.hash === "#/coleccion?t=series", null, { timeout: 3000 });
});

await prueba("Los guardados van de uno en uno y no se pierde tu nota mientras se completa la colección", async (p, e) => {
  e.lentoEscribir = true;
  for (let i = 0; i < 6; i++) e.db.peliculas.push({ id: "px" + i, titulo: "crepusculo amanecer parte 2", anio: 2012, nota: 5, ids: {}, taquilla: {}, generos: [] });
  await ir(p, "#/coleccion");
  await p.click("#completarGo", { timeout: 8000 });
  await p.evaluate(() => openForm(S.db.peliculas.find((x) => x.id === "p1")));
  await p.evaluate(() => { const r = document.querySelector("#fnota"); r.value = "9.7"; r.dispatchEvent(new Event("input")); });
  await p.click("#fsave");
  assert.match(await p.textContent('[data-open="p1"]'), /9,7|9,4|9,/, "la nota nueva se ve al momento");
  await p.waitForFunction(() => !document.querySelector(".completar") && !document.querySelector("#completarGo"), null, { timeout: 30000 });
  await p.waitForTimeout(800);
  assert.equal(e.maxVuelo, 1, "nunca dos guardados a la vez");
  assert.equal(e.db.peliculas.find((x) => x.id === "p1").nota, 9.7, "tu nota se ha guardado");
  assert.ok(e.db.peliculas.filter((x) => x.id.startsWith("px")).every((x) => x.poster && x.taquilla.consultado), "y las completadas también");
  assert.ok(e.syncs >= 1 && e.syncs <= 2, `por lotes: ${e.syncs} escrituras`);
});

await prueba("La ficha abierta no cambia sola a otra película", async (p, e) => {
  e.db.peliculas[1] = { ...e.db.peliculas[1], titulo: "crepusculo amanecer parte 2", anio: 2012, poster: null, reparto: null, ids: {} };
  await ir(p, "#/coleccion?ficha=p1");
  await p.waitForSelector(".fc .fd-t", { timeout: 8000 });
  await p.waitForTimeout(7000); // se completa la otra por detrás
  assert.match(await p.textContent(".fc .fd-t"), /Lo imposible/);
  assert.match(await p.textContent("#fTaquilla"), /198,1/);
});

await prueba("Pendientes: añadir con el buscador y quitar, al momento", async (p, e) => {
  await ir(p, "#/pendientes");
  await p.fill("#wT", "amanecer");
  await p.waitForSelector("#wAc .ac-item", { timeout: 8000 });
  await p.click("#wAc .ac-item");
  await p.waitForFunction(() => /Breaking Dawn/.test(document.querySelector(".pd3-grid")?.textContent || ""), null, { timeout: 3000 });
  await p.waitForFunction(() => !document.querySelector(".pd3.guardando"), null, { timeout: 5000 });
  assert.ok(e.db.pendientes.some((w) => /Breaking Dawn/.test(w.titulo) && w.poster && w.ids.imdb), "guardada con cartel");
  const antes = await p.$$eval(".pd3", (x) => x.length);
  await p.locator(".pd3", { hasText: "Breaking Dawn" }).locator("[data-wdel]").click();
  assert.equal(await p.$$eval(".pd3", (x) => x.length), antes - 1);
  await p.waitForTimeout(500);
  assert.ok(!e.db.pendientes.some((w) => /Breaking Dawn/.test(w.titulo)), "quitada en el servidor");
});

await prueba("Pendientes: series aparte, con dónde verlas, desde el buscador y «La he visto»", async (p, e) => {
  await ir(p, "#/pendientes?t=series");
  await p.waitForSelector(".pd-tipo a.on", { timeout: 8000 });
  assert.match(await p.textContent(".pd-tipo a.on"), /Series\s*0/);
  assert.match(await p.textContent(".pd-tipo"), /Películas\s*2/);
  assert.match(await p.textContent(".empty"), /No tienes series pendientes/);
  assert.match(await p.getAttribute("#wT", "placeholder"), /serie/);
  // el buscador del formulario propone series (no películas)
  await p.fill("#wT", "breaking");
  await p.waitForSelector("#wAc .ac-item", { timeout: 8000 });
  assert.match(await p.textContent("#wAc"), /Breaking Bad\s*2008–2013/);
  await p.click("#wAc .ac-item");
  await p.waitForFunction(() => !document.querySelector(".pd3.guardando") && /Breaking Bad/.test(document.querySelector(".pd3-grid")?.textContent || ""), null, { timeout: 5000 });
  const w = e.db.pendientes.find((x) => x.titulo === "Breaking Bad");
  assert.ok(w && w.serie && w.ids.imdb === "tt0903747" && w.anios === "2008–2013" && w.anio === 2008, "guardada como serie");
  assert.match(await p.textContent(".pd3-s"), /2008–2013/);
  // dónde verla: JustWatch preguntado como serie
  await p.evaluate(() => calcularAvisos());
  await p.waitForSelector(`[data-pq-pend="${w.id}"] .aviso-plataforma`, { timeout: 8000 });
  assert.match(await p.textContent(`[data-pq-pend="${w.id}"]`), /Movistar Plus\+/);
  // en Películas no sale
  await p.click('.pd-tipo a[href="#/pendientes?t=pelis"]');
  await p.waitForFunction(() => /Películas/.test(document.querySelector(".pd-tipo a.on")?.textContent || ""), null, { timeout: 5000 });
  assert.equal(await p.$$eval(".pd3", (x) => x.length), 2);
  assert.doesNotMatch(await p.textContent(".pd3-grid"), /Breaking Bad/);
  // desde el buscador general, otra serie a pendientes
  await ir(p, "#/buscar?q=breaking");
  await p.waitForSelector('[data-bqspend="tt3032476"]', { timeout: 8000 });
  await p.click('[data-bqspend="tt3032476"]');
  await p.waitForFunction(() => S.db.pendientes.some((x) => x.titulo === "Better Call Saul" && x.serie && !String(x.id).startsWith("tmp")), null, { timeout: 5000 });
  assert.ok(await p.$('[data-bqspend="tt0903747"].on'), "Breaking Bad ya marcada como pendiente");
  // la he visto: abre el formulario de series y la quita de pendientes
  await ir(p, "#/pendientes?t=series");
  await p.waitForSelector(`[data-wseen="${w.id}"]`, { timeout: 8000 });
  await p.click(`[data-wseen="${w.id}"]`);
  await p.waitForSelector("#ssave", { timeout: 5000 });
  assert.equal(await p.inputValue('#modal [name="titulo"]'), "Breaking Bad");
  assert.equal(await p.inputValue('#modal [name="anios"]'), "2008–2013");
  await p.click("#ssave");
  await p.waitForFunction(() => S.db.series.some((x) => x.titulo === "Breaking Bad"), null, { timeout: 8000 });
  assert.ok(!e.db.pendientes.some((x) => x.id === w.id), "quitada de pendientes");
  assert.equal(e.db.series.find((x) => x.titulo === "Breaking Bad").ids.imdb, "tt0903747");
});

await prueba("Publicada en otro dominio: usa la API de Vercel", async (p, e) => {
  const remota = [];
  await p.route("http://filora.ejemplo.es/**", (r) => /\/data\//.test(r.request().url())
    ? r.fulfill({ json: /cartelera/.test(r.request().url()) ? CARTELERA : /estrenos/.test(r.request().url()) ? { estrenos: ESTRENOS } : /catalogo/.test(r.request().url()) ? CATALOGO : {} })
    : r.continue({ url: r.request().url().replace("http://filora.ejemplo.es", BASE) }));
  await p.route("https://filora-umber.vercel.app/api/**", (r) => { remota.push(new URL(r.request().url()).pathname);
    const ruta = new URL(r.request().url()).pathname.slice(5);
    return r.fulfill({ json: ruta === "db" ? e.db : ruta === "imdb" ? IMDB : {}, headers: { "Access-Control-Allow-Origin": "*" } }); });
  await p.addInitScript(() => localStorage.setItem("cine.pin", "1234"));
  await p.goto("http://filora.ejemplo.es/#/coleccion");
  await p.waitForSelector("#collRes .pcard", { timeout: 8000 });
  assert.ok(remota.includes("/api/db"), "pide la colección a Vercel");
});

await prueba("Añadir: propuestas con cartel mientras escribes; Intro sin elegir añade tal cual", async (p, e) => {
  await ir(p, "#/anadir");
  await p.fill("#rg_titulo", "amanecer");
  await p.waitForSelector("#rgAc .ac-item img", { timeout: 8000 });
  await p.keyboard.press("ArrowDown");
  await p.keyboard.press("Enter");
  assert.match(await p.inputValue("#rg_titulo"), /Breaking Dawn/);
  assert.equal(await p.inputValue("#rg_anio"), "2012");
  await p.fill("#rg_titulo", "Mi película casera");
  await p.evaluate(() => { document.querySelector("#rgMas").open = true; });
  await p.fill("#rg_anio", "");
  await p.press("#rg_titulo", "Enter");
  await p.waitForFunction(() => S.db.peliculas.some((x) => x.titulo === "Mi película casera"), null, { timeout: 8000 });
});

await prueba("Tu año en cine", async (p) => {
  await ir(p, "#/estadisticas?t=anio");
  await p.waitForSelector(".ya-cab", { timeout: 8000 });
  assert.match(await p.textContent(".ya-y"), new RegExp(String(anio)));
  assert.match(await p.textContent(".ya-cif"), /2\s*películas/);
  assert.equal(await p.$$eval(".ya-meses [data-mesp]", (x) => x.length), 12);
  assert.match(await p.textContent(".ya-res"), new RegExp(`Tu ${anio} en resumen`));
  assert.match(await p.textContent(".ya-cos"), /Tus costumbres/);
});

await prueba("La viste: día, solo mes o solo año, y Tu año en cine las coloca", async (p, e) => {
  await ir(p, "#/estadisticas?t=anio");
  await p.waitForSelector(".ya-cab", { timeout: 8000 });
  // solo el mes
  await p.evaluate(() => openForm(S.db.peliculas.find((x) => x.id === "p1")));
  await p.click('#modal [data-fvm="mes"]');
  assert.ok(await p.isVisible("#modal .fv-m") && !(await p.isVisible("#modal .fv-dia")), "con «Mes» se elige mes y año");
  await p.selectOption("#modal .fv-m", "5");
  await p.fill("#modal .fv-a", String(anio));
  await p.click("#fsave");
  await p.waitForFunction((a) => S.db.peliculas.find((x) => x.id === "p1").fechaVisto === `${a}-05`, anio, { timeout: 8000 });
  await p.waitForTimeout(400);
  assert.equal(e.db.peliculas.find((x) => x.id === "p1").fechaVisto, `${anio}-05`);
  // solo el año
  await p.evaluate(() => openForm(S.db.peliculas.find((x) => x.id === "p22")));
  await p.click('#modal [data-fvm="anio"]');
  assert.ok(!(await p.isVisible("#modal .fv-m")), "con «Solo año» no se pide el mes");
  await p.fill("#modal .fv-a", String(anio));
  await p.click("#fsave");
  await p.waitForFunction((a) => S.db.peliculas.find((x) => x.id === "p22").fechaVisto === String(a), anio, { timeout: 8000 });
  // al volver a abrir, el formulario recuerda el modo
  await p.evaluate(() => openForm(S.db.peliculas.find((x) => x.id === "p1")));
  assert.equal(await p.$eval("#modal .fv", (x) => x.dataset.modo), "mes");
  await p.evaluate(() => closeModal());
  await ir(p, `#/estadisticas?t=anio&a=${anio}&m=5`);
  await p.waitForSelector("#yaPanel .ya-p", { timeout: 8000 });
  assert.match(await p.textContent("#yaPanel"), /sin día/);
  assert.match(await p.textContent(".ya-cal-ley"), /sin día exacto/);
  assert.ok(await p.$('.ya-meses [data-mesp="12"]'), "pestaña «Sin mes»");
  await p.click('.ya-meses [data-mesp="12"]');
  assert.match(await p.textContent("#yaPanel h3"), new RegExp(`algún momento de ${anio}`));
  assert.equal(await p.$$eval("#yaPanel .ya-p", (x) => x.length), 1);
  assert.equal(await p.$$eval(".ya-k.si", (x) => x.length), 0, "sin día exacto no se pintan en el calendario");
});

await prueba("Pendientes: avisa si está en tus cines o en una plataforma, con cartel y filtros", async (p, e) => {
  await ir(p, "#/pendientes");
  await p.waitForSelector('[data-pq-pend="w1"] .aviso-cine', { timeout: 8000 });
  await p.waitForSelector('[data-pq-pend="w2"] .aviso-plataforma', { timeout: 8000 });
  assert.match(await p.textContent('[data-pq-pend="w2"]'), /Netflix/);
  await p.waitForFunction(() => document.querySelectorAll(".pd3-cartel img").length === 2, null, { timeout: 8000 });
  assert.ok(e.db.pendientes.every((w) => w.poster), "carteles guardados");
  await p.click('[data-pf="plataforma"]');
  assert.equal(await p.$$eval(".pd3", (x) => x.length), 1);
  assert.match(await p.textContent(".pd3-grid"), /sociedad de la nieve/i);
  assert.ok(await p.$('.pd3-grid a.pd3-t[href^="#/pelicula"]'), "el título abre su ficha");
  // con un filtro puesto, lo que añades se ve igual (se quita el filtro), aunque se recargue la colección mientras se guarda
  e.lentoEscribir = true;
  await p.fill("#wT", "Una que me recomendaron");
  await p.press("#wT", "Enter");
  await p.evaluate(() => comprobarCambios());
  await p.waitForFunction(() => document.querySelector(".pd3-grid")?.textContent.includes("Una que me recomendaron"), null, { timeout: 5000 });
  await p.waitForFunction(() => !document.querySelector(".pd3.guardando"), null, { timeout: 5000 });
  await p.evaluate(() => comprobarCambios());
  await p.waitForTimeout(400);
  assert.match(await p.textContent(".pd3-grid"), /Una que me recomendaron/);
  assert.equal(await p.$$eval(".pd3", (x) => x.length), 3);
  // ordenar por título
  await p.selectOption("#pOrden", "titulo");
  const titulos = await p.$$eval(".pd3-t", (x) => x.map((a) => a.textContent));
  assert.deepEqual(titulos, [...titulos].sort((a, b) => a.localeCompare(b, "es")));
});

await prueba("Completar mi colección", async (p, e) => {
  e.db.peliculas[1] = { ...e.db.peliculas[1], titulo: "crepusculo amanecer parte 2", anio: 2012 };
  await ir(p, "#/coleccion");
  await p.click("#completarGo", { timeout: 8000 });
  await p.waitForFunction(() => !document.querySelector(".completar") && !document.querySelector("#completarGo"), null, { timeout: 20000 });
  const pel = e.db.peliculas.find((x) => x.id === "p22");
  assert.ok(pel.poster && pel.reparto && pel.taquilla.consultado);
});

await prueba("Compañías: directorio con tus compañías y página de una productora (películas, directores, premios y España)", async (p, e) => {
  e.db.peliculas[0].espana = { id: 1, esp: 6000000, rec: 41000000, dist: ["Warner Bros Entertainment España"], prod: [["Apaches Entertainment", 30], ["Telecinco Cinema", 70]] };
  const ent = (q) => ({ value: "http://www.wikidata.org/entity/" + q }), v = (x) => ({ value: String(x) });
  await p.route("https://query.wikidata.org/**", (r) => {
    const q = new URL(r.request().url()).searchParams.get("query") || "";
    const B = /wdt:P154 \?l/.test(q) ? []
      : /\?f \?c \?rol/.test(q) ? [{ f: ent("Q20"), c: ent("Q700"), rol: v("p") }]
      : /\?v wdt:P749 wd:Q700/.test(q) ? [{ v: ent("Q63"), a: v("Apaches Distribución") }]
      : /VALUES \?p \{ wdt:P571/.test(q) ? [{ p: ent("P571"), v: v("2002-01-01T00:00:00Z") }, { p: ent("P17"), v: ent("Q5"), a: v("España") }, { p: ent("P159"), v: ent("Q61"), a: v("Madrid") }, { p: ent("P749"), v: ent("Q62"), a: v("Mediaset España") }]
      : /schema:description/.test(q) ? [{ a: v("Apaches Entertainment"), d1: v("productora de cine española"), w1: v("Apaches Entertainment") }]
      : /wdt:P449 "Emisión"/.test(q) ? [{ f: ent("Q60"), rol: v("Producción"), sl: v(90) }] // sus series (seriesde.js)
      : /AS \?desde/.test(q) ? [{ f: ent("Q60"), tes: v("Breaking Bad"), desde: v(2008), hasta: v(2013), imdb: v("tt0903747"), temps: v(5) }]
      : /wikibase:sitelinks/.test(q) ? [["Q20", 60], ["Q21", 50], ["Q22", 40]].map(([f, sl]) => ({ f: ent(f), rol: v("p"), sl: v(sl) }))
      : /GROUP_CONCAT\(DISTINCT \?dd/.test(q) ? [["Q20", "Lo imposible", 2012, "tt1649419"], ["Q21", "El orfanato", 2007, "tt0464141"], ["Q22", "Un monstruo viene a verme", 2016, "tt3416532"]]
        .map(([f, t, a, i]) => ({ f: ent(f), tes: v(t), anio: v(a), imdb: v(i), dirs: v("Q60=J. A. Bayona") }))
      : /wdt:P1411/.test(q) ? [["Q20", "Q901", 1], ["Q22", "Q901", 1], ["Q22", "Q903", 0], ["Q21", "Q902", 1]].map(([f, pr, g]) => ({ f: ent(f), pr: ent(pr), g: v(g) }))
      : /AS \?c\)/.test(q) ? [{ x: ent("Q700"), a: v("Apaches Entertainment") }]
      : /VALUES \?x/.test(q) ? [{ x: ent("Q901"), a: v("Premio Goya a la mejor dirección") }, { x: ent("Q902"), a: v("Premio Golden Raspberry a la peor película") }, { x: ent("Q903"), a: v("Óscar a la mejor película"), b: v("Academy Award for Best Picture") }]
      : [];
    return r.fulfill({ json: { results: { bindings: B } } });
  });
  await ir(p, "#/companias");
  await p.waitForSelector(".cd-lg", { timeout: 8000 });
  await p.waitForFunction(() => /Quién te las trajo a España.*Warner Bros Entertainment España/s.test((document.querySelector(".cd-tres") || {}).textContent || ""), null, { timeout: 8000 });
  assert.ok(await p.$('.cd-lg[href="#/compania?q=Q16248298"]'), "A24 en el directorio");
  const nTodas = await p.$$eval(".cd-lg", (L) => L.length);
  await p.click('[data-cdg="prodES"]');
  const nEs = await p.$$eval(".cd-lg", (L) => L.length);
  assert.ok(nEs > 0 && nEs < nTodas, "el filtro por grupo deja solo ese grupo");
  await p.click('[data-cdg=""]');
  // plegados: quién es dueño de qué y la línea del tiempo
  await p.click('[data-cdplg="fam"]');
  await p.waitForSelector("details.cd-plg[open] .cd-fam", { timeout: 4000 });
  await p.click('[data-cdplg="siglo"]');
  await p.waitForSelector(".cd-hito", { timeout: 4000 });
  // todas las tuyas, con Apaches (2 películas) en la lista completa
  await p.waitForFunction(() => /Apaches Entertainment/.test(document.querySelector(".cd-a").textContent), null, { timeout: 8000 });
  if (await p.$("[data-cdtodas]")) await p.click("[data-cdtodas]");
  await p.click('.cd-a a[href="#/compania?q=Q700"]');
  await p.waitForSelector(".pz-rej .pz-pc", { timeout: 8000 });
  assert.match(await p.textContent(".pz-nombre"), /Apaches Entertainment/);
  assert.match(await p.textContent(".pzb-dl"), /2002.*Madrid.*España.*Mediaset España/s);
  await p.waitForFunction(() => /Has visto\s*2\s*de sus\s*3/.test((document.querySelector(".pz-tu") || {}).textContent || ""), null, { timeout: 8000 });
  assert.match(await p.textContent(".pz-tu"), /siguiente para ti\s*Un monstruo viene a verme/i);
  await p.click('[data-cpst="ver"][data-v="faltan"]');
  assert.deepEqual(await p.$$eval(".pz-rej .pz-pc > b", (L) => L.map((b) => b.textContent)), ["Un monstruo viene a verme"]);
  await p.click('[data-cptab="dirs"]');
  assert.match(await p.textContent(".cp-dirs"), /J\. A\. Bayona\s*3 películas · has visto 2/);
  await p.click('[data-cptab="premios"]');
  await p.waitForSelector(".cpb .pz-estante", { timeout: 8000 });
  const est = await p.textContent(".pz-estante");
  assert.match(est, /2\s*Goya/, "dos Goya (el Razzie no cuenta)");
  assert.match(est, /Óscar/);
  assert.doesNotMatch(est, /Raspberry|Frambuesa/);
  assert.match(await p.textContent(".cp-oscar"), /Un monstruo viene a verme/);
  await p.click('[data-cptab="espana"]');
  assert.match(await p.textContent(".cp-es"), /Lo imposible.*Producción 30 %.*6\.000\.000/s, "su parte en tus películas según el ICAA");
  await p.click('[data-cptab="sobre"]');
  await p.waitForSelector(".cp-fam", { timeout: 8000 });
  assert.match(await p.textContent(".cp-fam"), /Apaches Distribución/);
  // también sus series, en su pestaña
  await p.click('[data-cptab="series"]');
  await p.waitForSelector(".sd-rej .sd-carta", { timeout: 8000 });
  assert.match(await p.textContent(".sd-rej"), /Breaking Bad\s*2008–2013 · 5 temporadas · Producción/);
  assert.match(await p.textContent(".sd-linea"), /^1 serie/);
});

await prueba("Compañías: las 60 más conocidas salen antes y el resto llega después", async (p) => {
  const ent = (q) => ({ value: "http://www.wikidata.org/entity/" + q }), v = (x) => ({ value: String(x) });
  await p.route("https://query.wikidata.org/**", async (r) => {
    const q = new URL(r.request().url()).searchParams.get("query") || "";
    if (/wikibase:sitelinks/.test(q)) return r.fulfill({ json: { results: { bindings: Array.from({ length: 130 }, (_, i) => ({ f: ent("Q" + (5000 + i)), rol: v("d"), sl: v(200 - i) })) } } });
    if (/GROUP_CONCAT\(DISTINCT \?dd/.test(q)) {
      const ids = [...q.matchAll(/wd:(Q\d+)/g)].map((m) => m[1]);
      if (!ids.includes("Q5000")) await new Promise((ok) => setTimeout(ok, 2500)); // el resto tarda
      return r.fulfill({ json: { results: { bindings: ids.map((f) => ({ f: ent(f), tes: v("Película " + f), anio: v(2000 + (+f.slice(1) % 20)) })) } } });
    }
    if (/schema:description/.test(q)) return r.fulfill({ json: { results: { bindings: [{ a: v("Distribuidora Grande") }] } } });
    return r.fulfill({ json: { results: { bindings: [] } } });
  });
  await ir(p, "#/compania?q=Q4999");
  await p.waitForSelector(".pz-rej .pz-pc", { timeout: 8000 });
  assert.match(await p.textContent(".pz-nombre"), /Distribuidora Grande/);
  assert.match(await p.textContent(".cpb"), /Cargando el resto de sus películas/, "avisa de que faltan");
  assert.equal(await p.$$eval(".pz-rej .pz-pc", (L) => L.length), 60);
  assert.match(await p.textContent(".pz-cifras"), /130\s*Películas/, "el total ya se sabe");
  await p.waitForFunction(() => !/Cargando el resto/.test(document.querySelector(".cpb").textContent), null, { timeout: 8000 });
  assert.match(await p.textContent(".pz-ver"), /quedan 70/);
});

await prueba("Todas las secciones abren sin errores", async (p) => {
  for (const h of ["#/inicio", "#/coleccion", "#/estrenos", "#/cartelera", "#/recomendaciones", "#/gustos", "#/estadisticas", "#/series", "#/premios", "#/companias"]) {
    await ir(p, h);
    await p.waitForTimeout(700);
    assert.ok(!(await p.$(".cargando .bobina")) || h === "#/premios", `${h} se queda cargando`);
    if (process.env.CAPTURAS) await p.screenshot({ path: join(process.env.CAPTURAS, "sec_" + h.slice(2) + ".png"), fullPage: true });
  }
});

await prueba("Móvil: añadir y ficha sin desbordar el ancho", async (p) => {
  for (const h of ["#/anadir", "#/coleccion?ficha=p1", "#/anio", "#/buscar?q=bayona"]) {
    await ir(p, h);
    await p.waitForTimeout(1200);
    const w = await p.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(w <= 420, `${h}: ${w}px de ancho`);
  }
}, 400);

await prueba("Cartelera: «Fin de semana» junta las sesiones del sábado y el domingo", async (p) => {
  const iso = (d) => d.toISOString().slice(0, 10);
  const sab = new Date(); sab.setUTCHours(12); sab.setUTCDate(sab.getUTCDate() + ((6 - sab.getUTCDay() + 7) % 7 || 7));
  const dom = new Date(sab); dom.setUTCDate(sab.getUTCDate() + 1);
  const ses = (h) => [{ hora: h, url: "https://example.com" }];
  const cart = { actualizado: hoy, cines: [{ id: "402", nombre: "Yelmo Ocimax", peliculas: [
    { titulo: "Solo el sábado", anio: anio, versiones: [{ nombre: "Castellano", dias: { [iso(sab)]: ses("18:00") } }] },
    { titulo: "Solo el domingo", anio: anio, versiones: [{ nombre: "Castellano", dias: { [iso(dom)]: ses("20:30") } }] }] }] };
  await p.route(`${BASE}/data/cartelera.json*`, (r) => r.fulfill({ json: cart }));
  await ir(p, "#/cartelera");
  await p.waitForSelector('[data-cday="finde"]', { timeout: 8000 });
  await p.click('[data-cday="finde"]');
  await p.waitForFunction(() => document.querySelectorAll(".tke").length === 2, null, { timeout: 8000 });
  const txt = await p.textContent("#view");
  assert.match(txt, /este fin de semana/);
  assert.match(txt, /18:00/); assert.match(txt, /20:30/);
});

await prueba("Ver con alguien: con su código propone películas para los dos", async (p) => {
  await ir(p, "#/juntos");
  await p.waitForSelector("#jtCopiar", { timeout: 8000 });
  const codigo = await p.evaluate(() => codigoMio("Ana"));
  assert.match(codigo, /^FJ1/);
  const vuelta = await p.evaluate((c) => leerCodigo(c), codigo);
  assert.equal(vuelta.nombre, "Ana");
  assert.equal(vuelta.P.length, 2, "lleva las notas");
  await p.fill("#jtNombre", "Ana");
  await p.fill("#jtCodigo", codigo);
  await p.click("#jtAdd");
  await p.waitForSelector(".jt-pcts", { timeout: 8000 });
  assert.match(await p.textContent("#jtRes"), /Para ver con Ana/);
  assert.match(await p.textContent(".jt-pcts"), /tú[\s\S]*Ana/);
});

await prueba("Para ti: filmografías por completar (has visto 3 de 5 de Bayona)", async (p, e) => {
  const mk = (id, titulo, anio, nota, director) => ({ id, titulo, anio, nota, director, pais: "España", generos: ["Drama"], ids: {}, origen: "app" });
  e.db.peliculas = [mk("b1", "El orfanato", 2007, 8.6, "J. A. Bayona"), mk("b2", "Lo imposible", 2012, 8.8, "J. A. Bayona"), mk("b3", "Un monstruo viene a verme", 2016, 8.4, "J. A. Bayona"),
    mk("o1", "Otra 1", 2010, 5.5, "Otro"), mk("o2", "Otra 2", 2011, 6, "Otro"), mk("o3", "Otra 3", 2013, 5, "Otra")];
  await ir(p, "#/inicio");
  await p.waitForSelector(".hero, .ini-sala", { timeout: 8000 });
  await p.evaluate(() => {
    window.resolverPersona = async () => "Q1";
    window.filmografiaRapida = async () => [["El orfanato", 2007], ["Lo imposible", 2012], ["Un monstruo viene a verme", 2016], ["Jurassic World: El reino caído", 2018], ["La sociedad de la nieve", 2023]]
      .map(([t, anio], i) => ({ t, anio, q: "Q9" + i, roles: new Set(["Dirección"]) }));
    window.cartelesWiki = async () => ({});
    // Inicio ya calculó las filmografías antes de simular Wikidata: se olvida lo guardado
    for (const k of Object.keys(localStorage)) if (k.includes("filmdir1.")) localStorage.removeItem(k);
  });
  await p.evaluate(() => { location.hash = "#/recomendaciones"; });
  await p.waitForSelector(".fl-dir", { timeout: 8000 });
  const txt = await p.textContent(".fl-dir");
  assert.match(txt, /J\. A\. Bayona/);
  assert.match(txt, /Has visto 3 de 5/);
  assert.match(txt, /Jurassic World/); assert.match(txt, /sociedad de la nieve/);
  assert.equal(await p.$$eval(".fl-dir .rm", (x) => x.length), 2);
});

await prueba("Atajos de teclado: / busca, n añade, ? enseña la ayuda y Esc cierra", async (p) => {
  await ir(p, "#/inicio");
  await p.waitForSelector(".hero, .ini-sala", { timeout: 8000 });
  await p.keyboard.press("/");
  await p.waitForFunction(() => location.hash === "#/buscar" && document.activeElement?.id === "bq", null, { timeout: 5000 });
  await p.keyboard.press("Escape");
  await p.keyboard.press("n");
  await p.waitForFunction(() => location.hash === "#/anadir" && document.activeElement?.id === "rg_titulo", null, { timeout: 5000 });
  await p.keyboard.press("Escape");
  assert.notEqual(await p.evaluate(() => document.activeElement?.id), "rg_titulo", "Esc sale del campo");
  await p.keyboard.press("?");
  await p.waitForSelector(".atajos kbd", { timeout: 5000 });
  await p.keyboard.press("Escape");
  await p.waitForFunction(() => document.querySelector("#modal").hidden, null, { timeout: 5000 });
});

await prueba("Tu año en una imagen vertical para compartir", async (p) => {
  await ir(p, "#/anio");
  await p.waitForSelector("#anCompartir", { timeout: 8000 });
  const [descarga] = await Promise.all([p.waitForEvent("download", { timeout: 15000 }), p.click("#anCompartir")]);
  assert.match(descarga.suggestedFilename(), new RegExp(`filora-${anio}\\.png`));
  const ruta = await descarga.path();
  const { readFileSync } = await import("node:fs");
  const png = readFileSync(ruta);
  assert.equal(png.readUInt32BE(16), 1080, "ancho"); assert.equal(png.readUInt32BE(20), 1920, "alto");
  if (process.env.CAPTURAS) await descarga.saveAs(join(process.env.CAPTURAS, "imagen_anio.png"));
});

await prueba("Sin Vercel: la web lee y guarda tu colección en tu repositorio privado de GitHub", async (p, e) => {
  const remoto = { peliculas: [{ id: "g1", titulo: "Guardada en GitHub", anio: 2020, nota: 8, director: "Alguien", generos: ["Drama"], ids: {}, mod: "2026-11-01T00:00:00" }],
    series: [], pendientes: [], borrados: {}, preferencias: { cines: [{ id: 402, nombre: "Yelmo Ocimax" }], mod: "2026-11-01T00:00:00" } };
  let sha = "s0"; const puts = [], vercel = [];
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64");
  await p.route("https://filora-umber.vercel.app/**", (r) => { vercel.push(r.request().url()); return r.fulfill({ status: 503, body: "" }); });
  await p.route("https://api.github.com/**", (r) => {
    const u = r.request().url(), m = r.request().method(), h = { "Access-Control-Allow-Origin": "*" };
    if (/filora-datos$/.test(u)) return r.fulfill({ json: { private: true }, headers: h });
    if (/filora-datos\/contents\/db\.json/.test(u)) {
      if (m === "GET") return r.fulfill({ json: { content: b64(remoto), sha }, headers: h });
      const b = JSON.parse(r.request().postData());
      if (b.sha !== sha) return r.fulfill({ status: 409, json: {}, headers: h });
      Object.assign(remoto, JSON.parse(Buffer.from(b.content, "base64").toString())); sha = "s" + (puts.length + 1); puts.push(b);
      return r.fulfill({ json: { content: { sha } }, headers: h });
    }
    return r.fulfill({ status: 404, json: {}, headers: h });
  });
  await p.addInitScript(() => { localStorage.removeItem("cine.pin"); localStorage.setItem("filora.github", JSON.stringify({ repo: "MCIFU/filora-datos", token: "github_pat_prueba" })); });
  await p.goto(`${BASE}/?vitrina#/coleccion`);
  await p.waitForFunction(() => document.querySelector("#collRes")?.textContent.includes("Guardada en GitHub"), null, { timeout: 8000 });
  assert.equal(await p.evaluate(() => ro()), false, "con GitHub se puede editar");
  await p.evaluate(() => api("pendientes", { method: "POST", body: { titulo: "Añadida desde el móvil" } }));
  assert.ok(remoto.pendientes.some((w) => w.titulo === "Añadida desde el móvil"), "se guarda en GitHub");
  sha = "otro"; // otro dispositivo guardó entretanto: se relee y se repite
  await p.evaluate(() => api("peliculas/g1", { method: "PUT", body: { nota: 9 } }));
  assert.equal(remoto.peliculas[0].nota, 9);
  assert.ok(!vercel.some((u) => /\/api\/(db|pendientes|peliculas|sync)/.test(u)), "la colección no pasa por Vercel");
});

await prueba("Ficha pequeña: «Página completa» abre la página grande de la película", async (p) => {
  await ir(p, "#/coleccion?ficha=p1");
  await p.waitForSelector(".fc-pagina", { timeout: 8000 });
  await p.click(".fc-pagina");
  await p.waitForFunction(() => location.hash.startsWith("#/pelicula") && document.querySelector("#modal").hidden, null, { timeout: 5000 });
  await p.waitForSelector(".pgc .fd-t", { timeout: 8000 });
  assert.match(await p.textContent(".pgc .fd-t"), /Lo imposible/i);
  assert.match(await p.textContent(".pgc .fd-acts"), /La has visto/);
});

await prueba("Ficha: «Dónde verla» con logotipos, notas de las webs arriba y sello de taquillazo", async (p) => {
  await ir(p, "#/coleccion");
  await p.waitForFunction(() => typeof S !== "undefined" && S.db && S.db.peliculas.length, null, { timeout: 8000 });
  await p.evaluate(() => { S.db.peliculas[0] = { ...S.db.peliculas[0], titulo: "La sociedad de la nieve", anio: 2023, presupuesto: 1e7, taquilla: { mundial: 3e8, domestica: 1e8, apertura: 2e7 } }; });
  await p.evaluate(() => openFilm(S.db.peliculas[0].id));
  await p.waitForFunction(() => document.querySelector("#fDonde .dv-l img[alt='Netflix'], #fDonde .dv-l .dv-ini"), null, { timeout: 8000 });
  assert.match(await p.textContent("#fDonde"), /Suscripción/);
  assert.match(await p.textContent(".tq-sello"), /Taquillazo/);
  assert.match(await p.textContent(".fd-etiq"), /Taquillazo/);
  assert.match(await p.textContent("#fTaquilla"), /Nacional/);
  assert.match(await p.textContent("#fTaquilla"), /Internacional/);
  assert.equal(await p.evaluate(() => document.querySelectorAll(".fd-creditos").length), 1, "los créditos solo arriba");
  await p.waitForFunction(() => document.querySelectorAll("#fNotas .nw").length === 6, null, { timeout: 8000 });
  assert.ok(await p.$(".fdc-izq #fTrailer"), "el tráiler va bajo «Dónde verla»");
  assert.ok(await p.$(".fd-top .fc-pagina"), "los botones arriba, junto a «Ficha rápida»");
  assert.doesNotMatch(await p.textContent("#fDonde"), /según JustWatch/);
  await p.evaluate(() => closeModal());
  await p.check("#ftaq");
  await p.waitForFunction(() => /taquillazos/i.test(document.querySelector("#view").textContent), null, { timeout: 5000 });
  const n = await p.evaluate(() => S.db.peliculas.filter(esTaquillazo).length);
  assert.ok(n >= 1 && n < (await p.evaluate(() => S.db.peliculas.length)), "el filtro deja solo los taquillazos");
  assert.match(await p.textContent("#view"), new RegExp(`${n} películas?\\b`));
});

await prueba("Ficha rápida: ‹ › por la lista, taquilla y premios a la vista, cabe sin desplazarse, reparto deslizable con personajes, tu nota allí mismo, «Si te gustó esta» y el porqué del %", async (p, e) => {
  await ir(p, "#/coleccion");
  await p.waitForSelector("#view .pcard[data-open]", { timeout: 8000 });
  const ids = await p.$$eval("#view .pcard[data-open]", (x) => x.map((y) => y.dataset.open));
  assert.ok(ids.length >= 2);
  await p.evaluate(() => { const x = S.db.peliculas.find((y) => y.id === "p1"); if (x) x.reparto = Array.from({ length: 9 }, (_, i) => ({ n: `Actor ${i + 1}` })); });
  await p.click(`#view .pcard[data-open="${ids[0]}"]`);
  await p.waitForSelector(".fd-nav", { timeout: 8000 });
  assert.equal(await p.textContent(".fd-nav-n"), `1 de ${ids.length}`);
  assert.ok(await p.$('.fd-nav-b.ant[disabled]'), "en la primera no hay anterior");
  await p.keyboard.press("ArrowRight");
  await p.waitForFunction((id) => document.getElementById("modal").dataset.film === id, ids[1], { timeout: 5000 });
  assert.equal(await p.textContent(".fd-nav-n"), `2 de ${ids.length}`);
  await p.click(".fd-nav-b.ant");
  await p.waitForFunction((id) => document.getElementById("modal").dataset.film === id, ids[0], { timeout: 5000 });
  // taquilla a la vista (en la tercera columna), como antes
  await p.evaluate(() => openFilm("p1"));
  await p.waitForSelector("#modal .fdc-lado #fTaquilla .tq-dom", { timeout: 8000 });
  assert.ok(await p.isVisible("#fTaquilla .tq-dom"), "taquilla a la vista, sin «Ver detalle»");
  assert.equal(await p.$(".fd-mas"), null);
  // reparto: todo en una tira que se desliza, con el personaje de cada uno (TMDb completa lo que Wikidata no tiene)
  await p.waitForFunction(() => [...document.querySelectorAll("#fReparto .pe-pers")].some((a) => /Actriz De Tmdb/.test(a.textContent)), null, { timeout: 8000 });
  assert.ok(await p.$("#fReparto .fx-rep-wrap .fx-reparto"), "tira deslizable");
  assert.equal(await p.$(".fd-vertodos"), null, "sin «Ver todos»");
  assert.ok(await p.$$eval("#fReparto .pe-pers", (x) => x.length) >= 10, "todo el reparto");
  assert.match(await p.$$eval("#fReparto .pe-pers", (L) => L.find((a) => /Naomi Watts/.test(a.textContent)).textContent), /María Bennett/);
  assert.match(await p.$$eval("#fReparto .pe-pers", (L) => L.find((a) => /Actriz De Tmdb/.test(a.textContent)).textContent), /La vecina/);
  assert.equal(await p.$("#modal .fdc-pie"), null, "«También en» ya no va al final");
  assert.ok(await p.$("#modal .fdc-izq .fd-tambien"), "«También en» debajo de «Dónde verla»");
  // todo cabe sin desplazarse (1280 × 900)
  const cabe = await p.$eval("#modal .sheet", (sh) => [sh.scrollHeight, sh.clientHeight, ...[...sh.querySelectorAll(".fdr-grid > *")].map((c) => c.scrollHeight - c.clientHeight)]);
  assert.ok(cabe[0] <= cabe[1] + 2 && cabe.slice(2).every((x) => x <= 2), `la ficha rápida cabe sin desplazarse: ${cabe}`);
  // tamaño fijo: la misma ventana para una película tuya y para una que no has visto, y sin columnas que se salgan
  const tam = () => p.$eval("#modal .sheet", (sh) => { const r = sh.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
  const t1 = await tam();
  await p.evaluate(() => closeModal());
  await p.evaluate(() => abrirRapida("#/pelicula?q=Q40"));
  await p.waitForSelector("#modal:not([hidden]) .fd-rapida .fd-t", { timeout: 8000 });
  await p.waitForTimeout(400);
  assert.deepEqual(await tam(), t1, "misma ventana para todas");
  assert.ok(await p.$eval("#modal .fdc-der", (c) => c.scrollHeight <= c.clientHeight + 2), "la columna central cabe");
  await p.evaluate(() => closeModal());
  await p.evaluate(() => openFilm("p1"));
  await p.waitForSelector("#modal .fdc-lado #fTaquilla .tq-dom, #modal #fTaquilla .tq-dom", { timeout: 8000 });
  // tu nota, cambiada allí mismo
  await p.click(".fd-tu.editable");
  await p.waitForSelector(".fd-nota-ed input[type=range]");
  await p.$eval(".fd-nota-ed input", (r) => { r.value = "9.1"; r.dispatchEvent(new Event("input")); });
  assert.match(await p.textContent(".fd-nota-ed .score"), /9,1/);
  await p.click(".fd-nota-ed [data-ok]");
  await p.waitForFunction(() => S.db.peliculas.find((x) => x.id === "p1").nota === 9.1, null, { timeout: 5000 });
  await p.waitForFunction(() => /9,1/.test(document.querySelector(".fd-tu .score")?.textContent || ""), null, { timeout: 5000 });
  for (let i = 0; i < 30 && !e.puts.some(([id, b]) => id === "p1" && b.nota === 9.1); i++) await p.waitForTimeout(100);
  assert.ok(e.puts.some(([id, b]) => id === "p1" && b.nota === 9.1), "se guarda en el servidor");
  // Esc en el selector deja la nota que había y no cierra la ficha
  await p.click(".fd-tu.editable");
  await p.waitForSelector(".fd-nota-ed input");
  await p.keyboard.press("Escape");
  assert.ok(!(await p.$(".fd-nota-ed")) && !(await p.$eval("#modal", (m) => m.hidden)));
  // «Si te gustó esta»: parecidas del catálogo que no has visto, con tu %
  const par = await p.evaluate(() => { const x = { ...S.db.peliculas[0], titulo: "Prueba", director: "Guillermo del Toro", generos: ["Drama", "Fantasía"], pais: "México", anio: 2001, nota: 9 }; return parecidasNoVistas(x).map((c) => [c.titulo, c.m.pct]); });
  assert.equal(par[0][0], "El laberinto del fauno", "mismo director primero");
  assert.ok(par.every(([t]) => t !== "Torrente 5"), "nada que no se parezca");
  assert.match(await p.evaluate(() => parecidasHTML({ ...S.db.peliculas[0], director: "Guillermo del Toro", generos: ["Drama", "Fantasía"], nota: 9.5 })), /Si te gustó esta[\s\S]*rm-pct/);
  // el porqué del % en una película que no has visto
  await p.evaluate(() => closeModal());
  await p.evaluate(() => { S.est.estrenos[0].faNota = [7.6, 4000]; abrirRapida("#/pelicula?fa=777"); }); // con la nota de FA, la crítica cuenta
  await p.waitForSelector("#modal .fd-porques span", { timeout: 8000 });
  assert.match(await p.textContent("#modal .fd-porques"), /Para ti \d+ %/);
  assert.ok(!(await p.$("#modal .fd-nav")), "abierta sin lista: sin flechas");
});

await prueba("Ficha rápida en el móvil: hoja que sube desde abajo y se cierra deslizándola hacia abajo", async (p) => {
  await ir(p, "#/coleccion");
  await p.waitForSelector('#view .pcard[data-open="p1"]', { timeout: 8000 });
  await p.click('#view .pcard[data-open="p1"]');
  await p.waitForSelector(".fd .fd-creditos", { timeout: 8000 });
  assert.ok(await p.isVisible(".sheet-asa"), "el asa de la hoja");
  assert.ok(await p.isVisible(".fd-nav-n"), "‹ 1 de 2 › abajo, en una píldora");
  const pild = await p.$eval(".fd-nav", (n) => n.getBoundingClientRect().bottom);
  assert.ok(pild > 800, `la píldora abajo del todo (${pild})`);
  const abajo = await p.$eval(".sheet", (s) => Math.round(innerHeight - s.getBoundingClientRect().bottom));
  assert.ok(abajo <= 1, `pegada abajo (${abajo})`);
  await p.$eval(".sheet", (s) => {
    const t = (y) => [new Touch({ identifier: 1, target: s, clientX: 200, clientY: y })];
    s.dispatchEvent(new TouchEvent("touchstart", { touches: t(120), bubbles: true }));
    for (const y of [140, 200, 280, 360]) s.dispatchEvent(new TouchEvent("touchmove", { touches: t(y), bubbles: true, cancelable: true }));
    s.dispatchEvent(new TouchEvent("touchend", { touches: [], bubbles: true }));
  });
  await p.waitForFunction(() => document.getElementById("modal").hidden, null, { timeout: 3000 });
}, 390);

await prueba("Ficha rápida en el móvil: cabecera compacta y pestañas Resumen · Dónde verla · Reparto · Más", async (p) => {
  await ir(p, "#/coleccion");
  await p.waitForSelector('#view .pcard[data-open="p1"]', { timeout: 8000 });
  await p.click('#view .pcard[data-open="p1"]');
  await p.waitForSelector(".fd .fdr-tabs", { timeout: 8000 });
  const cart = await p.$eval(".fd-rapida .fd-cartel-img", (x) => Math.round(x.getBoundingClientRect().width));
  assert.ok(cart <= 100, `cartel pequeño junto al título (${cart} px)`);
  await p.waitForTimeout(400); // la hoja termina de subir
  const t = await p.$eval(".fd-rapida", (f) => { const c = f.querySelector(".fd-cartel-img").getBoundingClientRect(), x = f.querySelector(".fd-t").getBoundingClientRect(); return [Math.round(x.top - c.top), Math.round(x.left - c.right)]; });
  assert.ok(t[0] < 30 && t[1] > 0, `el título arriba, al lado del cartel (${t})`);
  const tabs = await p.$eval(".fdr-tabs", (n) => [n.scrollWidth, n.clientWidth]);
  assert.ok(tabs[0] <= tabs[1] + 1, `las 4 pestañas caben (${tabs})`);
  assert.ok(await p.isVisible('.mt[data-mt="resumen"] .sinopsis, .mt[data-mt="resumen"] #fNotas'), "Resumen abierto");
  assert.ok(!(await p.isVisible('.mt[data-mt="donde"]')), "lo demás, en sus pestañas");
  await p.click('.fdr-tabs [data-mtab="reparto"]');
  await p.waitForFunction(() => document.querySelector('.mt[data-mt="reparto"] .pe-pers')?.checkVisibility(), null, { timeout: 5000 });
  assert.ok(!(await p.isVisible('.mt[data-mt="resumen"]')));
  await p.click('.fdr-tabs [data-mtab="mas"]');
  assert.ok(await p.isVisible("#fTaquilla .tq-dom"), "taquilla en «Más»");
  await p.click('.fdr-tabs [data-mtab="donde"]');
  assert.ok(await p.isVisible('.mt[data-mt="donde"] .tr-b'), "dónde verla y tráiler");
}, 390);

await prueba("Colección ampliada: Vistas · Por ver · Todas, plataformas, premios y quitar filtros", async (p, e) => {
  await ir(p, "#/coleccion?ver=porver");
  await p.waitForSelector(".ex-tabs a.on", { timeout: 8000 });
  assert.match(await p.textContent(".ex-tabs a.on"), /Por ver/);
  await p.waitForFunction(() => /Prisoners/.test(document.querySelector("#exRes")?.textContent || ""), null, { timeout: 8000 });
  assert.ok(await p.$(".ec .ex-pct"), "tu % en cada una");
  assert.match(await p.textContent('.ec[data-ek="tt1392214"] .ex-web'), /8,2/, "y al lado la nota de las webs (aquí, la de IMDb del catálogo)");
  assert.ok(await p.$('.ec-pl img[title="Netflix"]'), "el logotipo de dónde verla");
  assert.ok(!(await p.$("#exNoche")), "sin «¿Qué veo esta noche?» (el usuario lo quitó)");
  // tocar Netflix (con todas) deja SOLO Netflix: se pide así y lo que no esté en Netflix no sale
  assert.match(await p.textContent("#exRes"), /Comedia ligera/, "con todas, sale la de Prime Video");
  await p.click('[data-epk="nfx"]');
  await p.waitForFunction(() => /Solo Netflix/.test(document.querySelector(".ex-plat-txt")?.textContent || "") && /Prisoners/.test(document.querySelector("#exRes")?.textContent || ""), null, { timeout: 8000 });
  assert.doesNotMatch(await p.textContent("#exRes"), /Comedia ligera/, "con solo Netflix, la de Prime Video no sale");
  assert.ok(!(await p.$('.ec-pl img[title="Prime Video"]')), "ningún logotipo de otra plataforma");
  await p.selectOption("#exGen", "Thriller"); // filtros compactos: desplegables
  assert.ok(await p.$("#exDec") && await p.$("#exDur") && await p.$("#exImdb"), "década, duración y nota de IMDb como desplegables");
  if (process.env.CAPTURAS) await p.screenshot({ path: join(process.env.CAPTURAS, "porver_filtros.png"), fullPage: true });
  await p.waitForFunction(() => document.querySelector('[data-equita="g:Thriller"]'), null, { timeout: 8000 });
  const ult = e.explorar[e.explorar.length - 1];
  assert.equal(ult.pk, "nfx"); assert.equal(ult.gen, "trl");
  await p.click('[data-equita="g:Thriller"]');
  await p.waitForFunction(() => !document.querySelector('[data-equita="g:Thriller"]'), null, { timeout: 8000 });
  // Todas: tu colección y lo que te falta
  await ir(p, "#/coleccion?ver=todas");
  await p.waitForFunction(() => /Has visto/.test(document.querySelector("#exRes")?.textContent || "") && /Te faltan/.test(document.querySelector("#exRes").textContent), null, { timeout: 8000 });
  // Vistas sigue siendo tu colección de siempre, con el filtro de premios
  await ir(p, "#/coleccion?ver=vistas");
  await p.waitForSelector("#collRes .pcard", { timeout: 8000 });
  assert.ok(await p.$("#exPremio"), "filtro de premios también en Vistas");
  await p.evaluate(() => { S.exp.pk = null; S.coll.ver = "vistas"; });
});

await prueba("Por ver y Todas: los mismos filtros que Vistas (país, tu %, temas, compañías, recaudación) y «Recién llegadas» en Para ti", async (p, e) => {
  const ent = (q) => ({ value: "http://www.wikidata.org/entity/" + q }), v = (x) => ({ value: String(x) });
  const NOM = { Q950: "secuestro", Q951: "Alcon Entertainment", Q952: "Madrid" };
  const F = [["tt1392214", "Q950", "t"], ["tt1392214", "Q951", "p"], ["tt1392214", 122126687, "m"], ["tt1392214", 46000000, "u"], ["tt9999001", "Q952", "l"]];
  await p.route("https://query.wikidata.org/**", (r) => {
    const q = new URL(r.request().url()).searchParams.get("query") || "";
    const B = /\?key/.test(q) ? F.filter(([k]) => q.includes(`"${k}"`)).map(([k, x, t]) => ({ key: v(k), v: typeof x === "number" ? v(x) : ent(x), k: v(t) }))
      : /VALUES \?x/.test(q) ? Object.entries(NOM).filter(([k]) => q.includes("wd:" + k)).map(([k, n]) => ({ x: ent(k), a: v(n) })) : [];
    return r.fulfill({ json: { results: { bindings: B } } });
  });
  await p.addInitScript(() => indexedDB.deleteDatabase("filora-cp"));
  await ir(p, "#/coleccion?ver=porver");
  await p.waitForFunction(() => /Prisoners/.test(document.querySelector("#exRes")?.textContent || "") && /Comedia ligera/.test(document.querySelector("#exRes").textContent), null, { timeout: 8000 });
  for (const id of ["#exGen", "#exDec", "#exAnio", "#exPct", "#exImdb", "#exPais", "#exDur", "#exDinero", "#exTaq", "#exPremio"]) assert.ok(await p.$(id), `falta el filtro ${id}`);
  // los de Wikidata salen con lo cargado
  await p.waitForSelector("#exTema", { timeout: 10000 });
  assert.match(await p.textContent("#exTema"), /Secuestro \(1\)/);
  assert.match(await p.textContent("#exProd"), /Alcon Entertainment \(1\)/);
  assert.match(await p.textContent("#exLugar"), /Madrid \(1\)/);
  await p.selectOption("#exTema", "Secuestro");
  await p.waitForFunction(() => document.querySelector('[data-equita="t:Secuestro"]'), null, { timeout: 8000 });
  assert.match(await p.textContent("#exRes"), /Prisoners/);
  assert.doesNotMatch(await p.textContent("#exRes"), /Comedia ligera/, "el tema deja solo la que lo tiene");
  await p.click('[data-equita="t:Secuestro"]');
  await p.waitForFunction(() => /Comedia ligera/.test(document.querySelector("#exRes")?.textContent || ""), null, { timeout: 8000 });
  // recaudación: solo las que tienen dato, con el dinero en la carátula; Prisoners no es taquillazo (2,7 veces su presupuesto)
  await p.selectOption("#exDinero", "mundial");
  await p.waitForSelector("#exRes .pc-dinero", { timeout: 8000 });
  assert.match(await p.textContent("#exRes .pc-dinero"), /122/);
  assert.doesNotMatch(await p.textContent("#exRes"), /Comedia ligera/);
  await p.click('[data-equita="dinero"]');
  await p.waitForFunction(() => !document.querySelector("#exRes .pc-dinero") && /Comedia ligera/.test(document.querySelector("#exRes")?.textContent || ""), null, { timeout: 8000 });
  await p.check("#exTaq");
  await p.waitForFunction(() => /Nada por aquí/.test(document.querySelector("#exRes")?.textContent || ""), null, { timeout: 8000 });
  await p.click('[data-equita="taq"]');
  // el país se pide al catálogo (JustWatch filtra por país de producción)
  await p.selectOption("#exPais", "KR");
  await p.waitForFunction(() => document.querySelector('[data-equita="pais"]'), null, { timeout: 8000 });
  assert.equal(e.explorar[e.explorar.length - 1].pais, "KR");
  await p.click('[data-equita="pais"]');
  // tu % mínimo
  await p.selectOption("#exPct", "90");
  await p.waitForFunction(() => document.querySelector('[data-equita="pct"]'), null, { timeout: 8000 });
  await p.click('[data-equita="pct"]');
  // Todas: los mismos desplegables
  await ir(p, "#/coleccion?ver=todas");
  await p.waitForSelector("#exTema", { timeout: 10000 });
  assert.ok(await p.$("#exDinero") && await p.$("#exPais") && await p.$("#exPct"));
  // «Recién llegadas a tus plataformas» ya no está en Por ver: está en Para ti
  await ir(p, "#/recomendaciones");
  await p.waitForFunction(() => /Recién llegadas a tus plataformas/.test(document.querySelector("#recNuevas")?.textContent || "") && /Recién llegada/.test(document.querySelector("#recNuevas .ec-t")?.textContent || ""), null, { timeout: 10000 });
  if (process.env.CAPTURAS) await p.screenshot({ path: join(process.env.CAPTURAS, "parati_nuevas.png"), fullPage: true });
  await p.evaluate(() => Object.assign(S.exp, EXP_VACIO, { generos: [], temas: [], tipos: ["suscripcion"] }));
});

const LISTAS_D = { actualizado: hoy, grupos: [{ id: "temas", nombre: "Por temas" }], listas: [
  { id: "giros", nombre: "Los mejores giros de guion", desc: "Películas que cambian al final.", grupo: "temas", fuente: "IMDb y Filora", items: ["tt0114814", "tt1649419", "tt0482571"] }],
  pelis: { tt0114814: { t: "Sospechosos habituales", o: "The Usual Suspects", a: 1995, r: 8.5, v: 1200000, d: "Bryan Singer", g: ["Crimen", "Thriller"], p: "Estados Unidos", m: 106 },
    tt1649419: { t: "Lo imposible", o: "The Impossible", a: 2012, r: 7.5, v: 230000, d: "J. A. Bayona", g: ["Drama"], p: "España", m: 114 },
    tt0482571: { t: "El truco final (El prestigio)", o: "The Prestige", a: 2006, r: 8.5, v: 1500000, d: "Christopher Nolan", g: ["Drama", "Misterio"], p: "Estados Unidos", m: 130 } } };
await prueba("Listas A «Estantería»: portada, una lista con puestos y filtros, y crear la tuya y añadir películas", async (p, e) => {
  await p.route("**/data/listas.json", (r) => r.fulfill({ json: LISTAS_D }));
  await ir(p, "#/listas?d=a");
  await p.waitForSelector(".lsa-l", { timeout: 8000 });
  assert.match(await p.textContent(".lsa"), /Por temas/);
  assert.match(await p.textContent(".lsa"), /Los mejores giros de guion/);
  assert.ok(await p.$("#lsNueva"), "botón para crear tu lista");
  assert.equal(await p.$(".ls-prop"), null, "ya no hay selector de propuestas");
  await p.click('[data-lsir="temas"]');
  await ir(p, "#/listas?l=giros");
  await p.waitForFunction(() => document.querySelectorAll(".lsa-c").length === 3, null, { timeout: 8000 });
  assert.deepEqual(await p.$$eval(".lsa-n", (x) => x.map((y) => y.textContent)), ["1", "2", "3"], "con su puesto");
  assert.equal((await p.$$(".lsa-c.vista")).length, 1, "Lo imposible: ya la has visto");
  assert.match(await p.textContent(".ls-cifras"), /3\s*películas[\s\S]*1\s*has visto[\s\S]*2\s*te faltan · ≈ 4 h/);
  assert.match(await p.textContent(".ls-emp"), /Empieza por esta/, "la que más te encaja de las que te faltan");
  assert.deepEqual(await p.$$eval(".lsa-n.p1, .lsa-n.p2, .lsa-n.p3", (x) => x.length), 3, "podio");
  await p.selectOption("#lsOrden", "titulo");
  await p.waitForFunction(() => /El truco final/.test(document.querySelector(".lsa-c .lsa-ti")?.textContent || ""), null, { timeout: 8000 });
  await p.selectOption("#lsOrden", "puesto");
  await p.click('[data-ls="f:faltan"]');
  await p.waitForFunction(() => document.querySelectorAll(".lsa-c").length === 2, null, { timeout: 8000 });
  assert.doesNotMatch(await p.textContent(".lsa-pelis"), /Lo imposible/);
  // tu lista: crearla, buscar una película de tu colección y añadirla
  await ir(p, "#/listas");
  await p.waitForSelector("#lsNueva", { timeout: 8000 });
  await p.click("#lsNueva");
  await p.fill("#lsNvN", "Para Navidad");
  await p.click("#lsNv button.btn-primary");
  await p.waitForSelector("#lsBq", { state: "visible", timeout: 8000 });
  assert.match(await p.textContent(".ls-h"), /Para Navidad/);
  await p.fill("#lsBq", "orfanato");
  await p.waitForSelector('[data-lsadd="0"]', { timeout: 8000 });
  await p.click('[data-lsadd="0"]');
  await p.waitForFunction(() => document.querySelectorAll(".lsa-c").length === 1, null, { timeout: 8000 });
  assert.match(await p.textContent(".lsa-pelis"), /El orfanato/);
  // y desde otra lista, con el botón de lista de la carátula
  await ir(p, "#/listas?l=giros");
  await p.waitForSelector(".lsa-c", { timeout: 8000 });
  await p.click(".lsa-c:first-child [data-alista]");
  await p.waitForSelector("#alL [data-al]", { timeout: 8000 });
  await p.click("#alL [data-al]");
  await p.waitForSelector("#alL .al-f.on", { timeout: 8000 });
  await p.click("#alListo");
  await p.waitForTimeout(700); // se guarda en tu perfil medio segundo después
  const L = e.db.preferencias.listas;
  assert.equal(L.length, 1); assert.equal(L[0].nombre, "Para Navidad");
  assert.deepEqual(L[0].items.map((x) => x.t), ["El orfanato", "Sospechosos habituales"]);
  assert.equal(L[0].items[1].tt, "tt0114814", "con su id de IMDb");
  // en tu lista, mover una película un puesto
  await ir(p, `#/listas?l=u:${L[0].id}`);
  await p.waitForFunction(() => document.querySelectorAll(".lsa-c").length === 2, null, { timeout: 8000 });
  await p.click('.lsa-c:nth-child(2) [data-lsmov$="|-1"]');
  await p.waitForFunction(() => /Sospechosos/.test(document.querySelector(".lsa-c .lsa-ti")?.textContent || ""), null, { timeout: 8000 });
  await p.waitForTimeout(600);
  assert.deepEqual(e.db.preferencias.listas[0].items.map((x) => x.t), ["Sospechosos habituales", "El orfanato"]);
  // y arrastrando: la segunda al sitio de la primera
  await p.dragAndDrop(".lsa-c:nth-child(2)", ".lsa-c:nth-child(1)");
  await p.waitForFunction(() => /El orfanato/.test(document.querySelector(".lsa-c .lsa-ti")?.textContent || ""), null, { timeout: 8000 });
  await p.waitForTimeout(600);
  assert.deepEqual(e.db.preferencias.listas[0].items.map((x) => x.t), ["El orfanato", "Sospechosos habituales"]);
  // ordenar tus listas en la portada: con ‹ › y arrastrando
  await ir(p, "#/listas");
  await p.click("#lsNueva"); await p.fill("#lsNvN", "Terror"); await p.click("#lsNv button.btn-primary");
  await p.waitForSelector("#lsBq", { state: "visible", timeout: 8000 });
  await ir(p, "#/listas");
  await p.waitForFunction(() => document.querySelectorAll(".lsa-ord").length === 2, null, { timeout: 8000 });
  const nombres = () => p.$$eval("#lsg-tuyas .lsa-ord .lsa-t", (x) => x.map((y) => y.textContent));
  assert.deepEqual(await nombres(), ["Terror", "Para Navidad"], "la nueva, primero");
  await p.hover("#lsg-tuyas .lsa-ord");
  await p.click('.lsa-ord [data-lsordmov$="|1"]');
  await p.waitForFunction(() => /Para Navidad/.test(document.querySelector("#lsg-tuyas .lsa-ord .lsa-t")?.textContent || ""), null, { timeout: 8000 });
  await p.dragAndDrop("#lsg-tuyas .lsa-ord:last-child", "#lsg-tuyas .lsa-ord:nth-child(2)");
  await p.waitForFunction(() => /Terror/.test(document.querySelector("#lsg-tuyas .lsa-ord .lsa-t")?.textContent || ""), null, { timeout: 8000 });
  await p.waitForTimeout(600);
  assert.deepEqual(e.db.preferencias.listas.map((x) => x.nombre), ["Terror", "Para Navidad"], "el orden se guarda en tu perfil");
  await ir(p, "#/listas?l=giros");
  await p.waitForSelector(".lsa-c", { timeout: 8000 });
  // guardar en pendientes desde una lista: una sola vez aunque la página se haya repintado
  await p.click('[data-ls="f:faltan"]'); await p.click('[data-ls="f:"]');
  const antes = e.db.pendientes.length;
  await p.click(".lsa-c:first-child [data-lspend]");
  await p.waitForTimeout(400);
  assert.equal(e.db.pendientes.length, antes + 1, "una sola vez");
});

await prueba("Estado de Filora: aviso al abrir si una web lleva días sin funcionar, panel en Ajustes y comprobar ahora", async (p, e) => {
  const hace = (h) => new Date(Date.now() - h * 3600000).toISOString().slice(0, 19);
  e.salud = { comprobado: hace(1), version: "abc1234 2026-12-08", problemas: 1, avisos: 1, informe: "Estado de Filora\n[FALLA] FilmAffinity: …", fuentes: [
    { id: "filmaffinity", nombre: "FilmAffinity", uso: "Nota de FilmAffinity y nota de las webs", estado: "fallo", detalle: "La ficha responde pero no se puede leer la nota: la web ha cambiado su página", seguidos: 3, desde: hace(50), hist: [["2026-12-06T10:00", "ok"], ["2026-12-07T10:00", "fallo"], ["2026-12-08T10:00", "fallo"]], pasivo: { ok: 0, vacio: 7, error: 0 } },
    { id: "wikidata", nombre: "Wikidata", uso: "Fichas, reparto, premios", estado: "aviso", detalle: "Responde, pero nos frena", error: "429 · demasiadas peticiones: la web nos frena un rato", seguidos: 1, desde: hace(1), hist: [] },
    { id: "imdb", nombre: "IMDb · buscador", uso: "Buscador", estado: "ok", detalle: "Encuentra «Parasite» con cartel", hist: [["2026-12-08T10:00", "ok"]] },
    { id: "github", nombre: "Sincronización con GitHub", uso: "Tu colección en el móvil", estado: "off", detalle: "Sin configurar" }] };
  await modoPC(p, e); // solo en el PC: la web publicada no tiene /api/salud
  await p.goto(`${BASE}/#/inicio`);
  await p.waitForFunction(() => /FilmAffinity no funciona desde hace 2 días/.test(document.querySelector("#toast:not([hidden])")?.textContent || ""), null, { timeout: 10000 });
  assert.ok(await p.$('a[href="#/ajustes"].sl-marca'), "punto en el menú mientras siga roto");
  await p.click("#toast");
  await p.waitForSelector("#salud .sl-lista", { timeout: 8000 });
  const t = await p.textContent("#salud");
  assert.match(t, /Hay 1 cosa que no funciona y 1 con aviso/);
  assert.match(t, /No funciona · desde hace 2 días/);
  assert.match(t, /Hoy: 0 lecturas buenas · 7 fallidas/);
  assert.match(t, /ha cambiado su página y Filora ya no sabe leerla/, "qué hacer");
  assert.match(t, /se arregla solo en unas horas/, "429: esperar");
  assert.equal(await p.$$eval("#salud > div > .sl-lista > .sl-f", (x) => x.length), 2, "a la vista solo lo que falla");
  assert.equal(await p.$eval(".sl-resto", (d) => d.open), false, "lo que funciona, plegado");
  e.salud = { ...e.salud, problemas: 0, avisos: 0, fuentes: e.salud.fuentes.map((f) => ({ ...f, estado: f.estado === "off" ? "off" : "ok", seguidos: 0, desde: null, error: null })) };
  await p.click("#slYa");
  await p.waitForFunction(() => /Todo funciona/.test(document.querySelector("#salud .sl-frase")?.textContent || ""), null, { timeout: 8000 });
  assert.equal(e.saludPost, 1, "«Comprobar ahora» pide al PC una comprobación nueva");
});

await prueba("Colección: filtro por año concreto y por año en que la viste", async (p) => {
  await ir(p, "#/coleccion?ver=vistas");
  await p.waitForSelector("#fanio", { timeout: 8000 });
  await p.selectOption("#fanio", "2007");
  await p.waitForFunction(() => !/Lo imposible/.test(document.querySelector("#collRes")?.textContent || ""), null, { timeout: 8000 });
  assert.match(await p.textContent("#collRes"), /El orfanato/);
  await p.click('[data-quita="anio"]');
  await p.waitForFunction(() => /Lo imposible/.test(document.querySelector("#collRes")?.textContent || ""), null, { timeout: 8000 });
  await p.selectOption("#fvisto", String(anio));
  await p.waitForSelector('[data-quita="visto"]', { timeout: 8000 });
  assert.match(await p.textContent("#collRes"), /Lo imposible/);
});

await prueba("Colección: temas, transcurre en, basada en, productora, distribuidora y recaudación con el dinero en las carátulas", async (p, e) => {
  const [p1, p2] = e.db.peliculas;
  p1.taquilla.paises = { Spain: 13000000, "United Kingdom": 5000000 };
  Object.assign(p2, { ids: { wikidata: "Q21" }, taquilla: { mundial: 78000000, paises: { Spain: 25000000 }, consultado: hoy },
    espana: { id: 7, rec: 25000000, esp: 4200000, dist: ["Warner Bros Entertainment España, S.L."], prod: [["Rodar y Rodar", 100]] } });
  const ent = (q) => ({ value: "http://www.wikidata.org/entity/" + q }), v = (x) => ({ value: String(x) });
  const NOM = { Q900: "película de catástrofes", Q901: "película dramática", Q902: "tsunami", Q903: "Tailandia", Q905: "Apaches Entertainment", Q906: "Warner Bros. Pictures",
    Q907: "cine de terror", Q908: "orfanato", Q909: "Asturias", Q911: "iTunes Store" };
  const F = [["Q20", "Q900", "g"], ["Q20", "Q901", "g"], ["Q20", "Q902", "t"], ["Q20", "Q903", "l"], ["Q20", "Q5", "b", "Q904"], ["Q20", "Q905", "p"], ["Q20", "Q906", "d"], ["Q20", "Q911", "d"],
    ["Q21", "Q907", "g"], ["Q21", "Q908", "t"], ["Q21", "Q909", "l"], ["Q21", "Q906", "d"]];
  await p.route("https://query.wikidata.org/**", (r) => {
    const q = new URL(r.request().url()).searchParams.get("query") || "";
    const B = /wdt:P921/.test(q) ? F.map(([f, x, k, o]) => ({ f: ent(f), v: ent(x), k: v(k), ...(o ? { o: ent(o) } : {}) }))
      : /VALUES \?x/.test(q) ? Object.entries(NOM).filter(([k]) => q.includes("wd:" + k + " ") || q.includes("wd:" + k + "}")).map(([k, n]) => ({ x: ent(k), a: v(n) }))
      : [];
    return r.fulfill({ json: { results: { bindings: B } } });
  });
  await ir(p, "#/coleccion?ver=vistas");
  await p.waitForSelector("#ftema", { timeout: 10000 });
  const temas = await p.$$eval("#ftema option", (x) => x.map((y) => y.value).filter(Boolean));
  assert.deepEqual(temas.sort(), ["Catástrofes", "Orfanato", "Tsunami"], "los géneros amplios (dramática, terror) no son temas");
  await p.selectOption("#ftema", "Orfanato");
  assert.equal(await p.$$eval("#collRes .pcard", (x) => x.length), 1);
  assert.match(await p.textContent("#collRes"), /El orfanato/);
  await p.click('[data-quita="tema"]');
  assert.equal(await p.$$eval("#collRes .pcard", (x) => x.length), 2);
  // la distribuidora de Wikidata y la del ICAA son la misma; iTunes no es una distribuidora
  const dist = await p.$$eval("#fdist option", (x) => x.map((y) => y.textContent));
  assert.deepEqual(dist, ["Todas", "Warner Bros. Pictures (2)"]);
  assert.match(await p.textContent("#fprod"), /Apaches Entertainment \(1\)[\s\S]*Rodar y Rodar \(1\)/);
  await p.selectOption("#fprod", { label: "Rodar y Rodar (1)" });
  assert.equal(await p.$$eval("#collRes .pcard", (x) => x.length), 1);
  await p.click('[data-quita="prod"]');
  await p.selectOption("#fbasada", { label: "Hechos reales (1)" });
  assert.match(await p.textContent("#collRes"), /Lo imposible/);
  assert.doesNotMatch(await p.textContent("#collRes"), /El orfanato/);
  await p.click('[data-quita="basada"]');
  await p.selectOption("#flugar", "Asturias");
  assert.match(await p.textContent("#collRes"), /El orfanato/);
  await p.click('[data-quita="lugar"]');
  // recaudación por país: ordena de más a menos y la carátula enseña el dinero en vez de la nota
  assert.match(await p.textContent("#fdinero"), /España \(2\)[\s\S]*Reino Unido \(1\)/);
  await p.selectOption("#fdinero", "pais:Spain");
  await p.waitForSelector(".pcard .pc-dinero", { timeout: 5000 });
  assert.deepEqual(await p.$$eval("#collRes .pcard .meta .t", (x) => x.map((y) => y.textContent)), ["El orfanato", "Lo imposible"]);
  assert.deepEqual(await p.$$eval("#collRes .pc-dinero", (x) => x.map((y) => y.textContent)), ["$25 M", "$13 M"]);
  assert.equal(await p.$$eval("#collRes .pcard .score", (x) => x.length), 0, "sin la nota encima");
  assert.equal(await p.inputValue("#fsort"), "taquilla");
  assert.match(await p.textContent(".result-line"), /España · en total \$38 M/);
  if (process.env.CAPTURAS) await p.screenshot({ path: join(process.env.CAPTURAS, "coleccion_dinero.png") });
  await p.selectOption("#fdinero", "espEsp");
  assert.deepEqual(await p.$$eval("#collRes .pc-dinero", (x) => x.map((y) => y.textContent)), ["4,2 M esp."]);
  assert.equal(await p.$$eval('#fdinero option[value="apertura"]', (x) => x.length), 0, "sin datos de estreno, no se ofrece");
  await p.click('[data-quita="dinero"]');
  assert.equal(await p.$$eval("#collRes .pcard .score", (x) => x.length), 2, "vuelve la nota");
});

await prueba("Por ver: «No me interesa» la quita y no vuelve a salir", async (p) => {
  await ir(p, "#/coleccion?ver=porver");
  await p.waitForFunction(() => /Comedia ligera/.test(document.querySelector("#exRes")?.textContent || ""), null, { timeout: 8000 });
  await p.hover('#exRes .ec[data-ek="tt9999001"]');
  await p.click('#exRes .ec[data-ek="tt9999001"] [data-enoint]');
  await p.waitForFunction(() => !document.querySelector('#exRes .ec[data-ek="tt9999001"]'), null, { timeout: 8000 });
  await ir(p, "#/inicio"); await ir(p, "#/coleccion?ver=porver");
  await p.waitForFunction(() => /Prisoners/.test(document.querySelector("#exRes")?.textContent || ""), null, { timeout: 8000 });
  assert.doesNotMatch(await p.textContent("#exRes"), /Comedia ligera/);
});

await prueba("Estrenos (PC): la nota de las webs, no solo la de FilmAffinity", async (p, e) => {
  await modoPC(p, e);
  const pedidos = [];
  await p.route(`${BASE}/api/notasweb**`, (r) => { const q = new URL(r.request().url()).searchParams; pedidos.push(q.get("fa"));
    return r.fulfill({ json: { "fa:777": { fa: { v: 6.8, n: 900 }, imdb: { v: 7.6, n: 20000 }, lb: { v: 3.6, n: 5000 } } } }); });
  await p.route(`${BASE}/api/estrenos`, (r) => r.fulfill({ json: { estrenos: ESTRENOS } }));
  await p.goto(`${BASE}/#/cartelera?t=estrenos`);
  await p.waitForSelector(".tke .tk-web", { state: "attached", timeout: 8000 });
  await p.waitForFunction(() => /7,2/.test(document.querySelector(".tke .tk-web")?.textContent || ""), null, { timeout: 8000 });
  assert.equal(JSON.parse(pedidos.find(Boolean))[0].fa, "777", "pide las notas por el id de FilmAffinity");
  assert.match(await p.getAttribute(".tke .tk-web .ex-web", "data-tip"), /IMDb 7,6 · FilmAffinity 6,8 · Letterboxd 7,2/);
});

await prueba("Datos mal guardados: un cine vacío, una película sin título o una nota rota no estropean la app", async (p, e) => {
  e.db.preferencias.cines.unshift(null);
  e.db.peliculas.push({ id: "malo1" }, null, { ...e.db.peliculas[0], id: "malo2", titulo: "Nota rota", nota: "abc", notasWeb: undefined });
  for (const r of ["#/coleccion", "#/estadisticas", "#/inicio", "#/cartelera"]) {
    await ir(p, r);
    await p.waitForFunction(() => document.querySelector("#view").innerText.length > 80, null, { timeout: 8000 });
    assert.doesNotMatch(await p.innerText("#view"), /NaN|undefined|Cannot read/, r);
  }
  assert.equal(await p.evaluate(() => S.db.peliculas.length), 3);
});

await prueba("Wikidata caída: la persona y la compañía dicen que no responde, no que no existan", async (p) => {
  await p.route(/wikidata\.org|\/api\/wm/, (r) => r.fulfill({ status: 502, body: "" }));
  for (const r of ["#/persona?imdb=nm7654321", "#/persona?n=Nadie%20Conocido", "#/compania?n=Productora%20Rara"]) {
    await ir(p, r);
    await p.waitForFunction(() => /Wikidata no responde/.test(document.querySelector("#view").innerText), null, { timeout: 8000 });
    assert.doesNotMatch(await p.innerText("#view"), /No encuentro|no la tiene/i, r);
  }
});

await prueba("Móvil: Listas y Añadir caben en 390 px", async (p) => {
  await p.setViewportSize({ width: 390, height: 844 });
  await ir(p, "#/listas");
  await p.waitForSelector(".ls-col-i", { timeout: 8000 });
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 390, "Listas se sale");
  await ir(p, "#/anadir");
  await p.waitForSelector(".rg-fecha .fv-modo", { timeout: 8000 });
  assert.ok(await p.evaluate(() => document.querySelector(".rg-fecha .fv-modo").getBoundingClientRect().right <= document.querySelector(".rg-fecha").getBoundingClientRect().right + 1), "«Solo año» se sale");
});

await prueba("Personalizar: secciones de Inicio, acento, tamaño de texto y nota de las carátulas", async (p) => {
  await ir(p, "#/personalizar");
  await p.waitForSelector(".pr-grid", { timeout: 8000 });
  await p.uncheck('[data-sec="ultimas"]');
  await p.click('[data-sube="estrenos"]');
  await p.click('[data-acento="azul"]');
  await p.click('#prTexto [data-v="110"]');
  await p.click('#prNota [data-v="tuya"]');
  const pr = await p.evaluate(() => JSON.parse(localStorage.getItem("filora.prefs")));
  assert.ok(!pr.inicio2.includes("ultimas"));
  assert.ok(!pr.inicio2.includes("estrenos"), "subir no la activa");
  assert.equal(pr.acento, "azul"); assert.equal(pr.texto, 110); assert.equal(pr.notaTarjeta, "tuya");
  assert.equal(await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--telon").trim()), "#3d7ff5");
  await ir(p, "#/inicio");
  await p.waitForSelector(".ini-sala", { timeout: 8000 });
  assert.doesNotMatch(await p.textContent(".ini-sala"), /Lo último que has visto|Olimpo/);
  await p.click("#prReset").catch(() => {});
});

await prueba("Personalizar 2: vetos, peso de la crítica, nota final, escala, menú, títulos, carátulas, ficha y página de inicio", async (p) => {
  await ir(p, "#/personalizar");
  await p.waitForSelector(".pr-grid", { timeout: 8000 });
  // nunca me recomiendes: un género y un director
  await p.click('[data-veto-gen="Fantasía"]');
  await p.fill("#prVetoDir", "Santiago Segura"); await p.click('[data-add-veto="directores"]');
  await p.waitForSelector('[data-quita-veto="directores|Santiago Segura"]', { timeout: 5000 });
  await p.click('#prUmbral [data-v="80"]');
  await p.click('[id="prW-FilmAffinity"] [data-v="0"]');
  await p.click('#prEscala [data-v="5"]');
  await p.uncheck('[data-menu="companias"]');
  await p.click('#prTitulos [data-v="original"]');
  await p.uncheck('[data-carta="sub"]');
  await p.$eval("#prCrit", (el) => { el.value = 100; el.dispatchEvent(new Event("change")); });
  const pr = await p.evaluate(() => JSON.parse(localStorage.getItem("filora.prefs")));
  assert.deepEqual(pr.vetos.generos, ["Fantasía"]); assert.deepEqual(pr.vetos.directores, ["Santiago Segura"]);
  assert.equal(pr.encantar, 80); assert.equal(pr.escala, "5"); assert.equal(pr.pesoCritica, 100); assert.deepEqual(pr.ocultos, ["companias"]);
  const r = await p.evaluate(() => ({ umbral: umbralEncantar(), final: notaFinal({ nota: 8, notasWeb: { fa: [6, 100] }, imdbNota: [7, 5000] }), sinFA: desgloseFinal({ nota: 8, notasWeb: { fa: [6, 100] } }),
    t: tit({ titulo: "Parásitos", tituloOriginal: "Gisaengchung" }), n: fmtNota(9), leida: leerNota("3,5"), veto: predict({ titulo: "X", director: "Santiago Segura", generos: ["Comedia"] }), sinDato: predict({ titulo: "Y", generos: ["Drama"] }).pct === predict({ titulo: "Y", generos: ["Drama"] }).pctTu,
    clase: document.documentElement.classList.contains("sin-sub"), menu: !!document.querySelector('#nav a[href="#/companias"]') }));
  assert.equal(r.umbral, 80);
  assert.equal(r.final, 7.5, "FilmAffinity no cuenta: (8 + 7) / 2");
  assert.doesNotMatch(r.sinFA, /FilmAffinity/);
  assert.equal(r.t, "Gisaengchung");
  assert.equal(r.n, "4,5"); assert.equal(r.leida, 7);
  assert.equal(r.veto.pct, 1); assert.equal(r.veto.nivel.txt, "No es para ti"); assert.match(r.veto.why[0], /Santiago Segura/);
  assert.ok(r.clase, "carátulas sin año ni director"); assert.equal(r.menu, false, "Compañías fuera del menú");
  // Para ti: sin las vetadas
  await ir(p, "#/recomendaciones");
  await p.waitForSelector(".rm-t", { timeout: 8000 });
  const txt = await p.textContent("#view");
  assert.doesNotMatch(txt, /laberinto del fauno|Torrente 5/); assert.match(txt, /Mar adentro/);
  // tus notas en estrellas de 0 a 5
  await ir(p, "#/coleccion?ver=vistas");
  await p.waitForSelector('.pcard[data-open="p22"] .score', { timeout: 8000 });
  assert.equal((await p.textContent('.pcard[data-open="p22"] .score')).trim(), "4");
  // la página completa al tocar una película, y Filora se abre en Pendientes
  await ir(p, "#/personalizar");
  await p.waitForSelector(".pr-grid", { timeout: 8000 });
  await p.click('#prFicha [data-v="pagina"]'); await p.click('#prIni [data-v="pendientes"]');
  await ir(p, "#/coleccion?ver=vistas");
  await p.click('.pcard[data-open="p1"]');
  await p.waitForFunction(() => location.hash === "#/pelicula?q=Q20&pagina=1", null, { timeout: 8000 });
  await ir(p, "");
  await p.waitForFunction(() => location.hash === "#/pendientes", null, { timeout: 8000 });
  await p.evaluate(() => localStorage.removeItem("filora.prefs"));
});

await prueba("Personalizar 3: temas de colores, letras, formas, vista previa, apariencias guardadas y con tu cuenta", async (p, e) => {
  await ir(p, "#/personalizar");
  await p.waitForSelector(".pr-prev .pcard", { timeout: 8000 });
  await p.click('[data-paleta="neon"]');
  await p.click('[data-fuentes="clasica"]');
  await p.click('#prNotaEst [data-v="estrellas"]');
  await p.click('#prEsquinas [data-v="redondas"]');
  await p.click('#prColNotas [data-v="daltonico"]');
  await p.click('#prMayus [data-v="no"]');
  await p.check('[data-pref="grano"]');
  const r = await p.evaluate(() => { const cs = getComputedStyle(document.documentElement);
    return { sala: cs.getPropertyValue("--sala").trim(), tema: document.documentElement.dataset.theme, display: cs.getPropertyValue("--display"), fuentes: !!document.getElementById("fuentesExtra"),
      clases: ["redondo", "sin-mayus", "grano"].every((c) => document.documentElement.classList.contains(c)), estrellas: !!document.querySelector(".pr-prev .score.est"),
      icono: document.querySelector('link[rel="icon"]').href.includes(encodeURIComponent("#07070f")), color: scoreColor(9) }; });
  assert.equal(r.sala, "#07070f"); assert.equal(r.tema, "dark", "Neón solo es oscuro");
  assert.match(r.display, /Fraunces/); assert.ok(r.fuentes, "las letras se cargan");
  assert.ok(r.clases); assert.ok(r.estrellas, "la vista previa ya enseña estrellas"); assert.ok(r.icono, "el icono de la pestaña con tus colores");
  assert.match(r.color, /^hsl\(208 /, "notas altas en azul (daltonismo)");
  // guardar la apariencia, volver a lo de siempre y recuperarla con un clic
  await p.fill("#prApaNombre", "Noche"); await p.click("#prApaGuardar");
  await p.waitForSelector('[data-apa="0"]', { timeout: 5000 });
  await p.click("#prReset");
  await p.waitForFunction(() => !document.documentElement.classList.contains("grano"), null, { timeout: 5000 });
  assert.equal(await p.evaluate(() => document.documentElement.style.getPropertyValue("--sala")), "", "vuelve al tema de siempre");
  await p.click('[data-apa="0"]');
  await p.waitForFunction(() => document.documentElement.dataset.paleta === "neon" && document.documentElement.classList.contains("grano"), null, { timeout: 5000 });
  // con tu cuenta: se guarda en tu perfil
  for (let i = 0; i < 30 && !(e.db.preferencias.personalizar && e.db.preferencias.personalizar.d.paleta === "neon"); i++) await p.waitForTimeout(100);
  assert.equal(e.db.preferencias.personalizar.d.paleta, "neon", "Personalizar va en tu perfil");
  assert.equal(e.db.preferencias.cines[0].id, 402, "tus cines siguen ahí");
  // y otro dispositivo con una versión más nueva en la cuenta la recibe
  e.db.preferencias.personalizar = { t: "2099-01-01T00:00:00.000Z", d: { paleta: "papel", fuentes: "editorial", notaEstilo: "circulo" } };
  e.db.preferencias.mod = "2099-01-01T00:00:00";
  await p.evaluate(() => loadAll());
  const r2 = await p.evaluate(() => ({ pal: document.documentElement.dataset.paleta, f: prefs().fuentes, apas: (prefs().apariencias || []).length }));
  assert.equal(r2.pal, "papel"); assert.equal(r2.f, "editorial");
  await p.evaluate(() => { localStorage.removeItem("filora.prefs"); localStorage.removeItem("filora.tema"); });
});

await prueba("Inicio: tus 5 películas para hoy se cambian con las flechas, con «Tu mes» y sin Olimpo", async (p, e) => {
  coleccionGrande(e);
  await ir(p, "#/inicio");
  await p.waitForSelector("#iaHoy .ia-t", { timeout: 8000 });
  assert.match(await p.textContent("#iaHoy .eyebrow"), /Tus películas para hoy · 1 de 5/);
  const t1 = await p.textContent("#iaHoy .ia-t");
  await p.click("#iaHoy .ia-sig");
  assert.match(await p.textContent("#iaHoy .eyebrow"), /2 de 5/);
  assert.notEqual(await p.textContent("#iaHoy .ia-t"), t1);
  await p.click("#iaHoy .ia-ant"); await p.click("#iaHoy .ia-ant");
  assert.match(await p.textContent("#iaHoy .eyebrow"), /5 de 5/);
  assert.match(await p.textContent(".ia-mes"), /semanas? seguidas?/, "Tu mes con la racha");
  assert.ok(await p.$("#iaApunta"), "apuntar lo que viste ayer");
  await p.click('#iaHoy [data-hoyn="0"]');
  assert.equal(await p.textContent("#iaHoy .ia-t"), t1);
  assert.doesNotMatch(await p.textContent(".ini-sala"), /Olimpo/);
  await p.setViewportSize({ width: 400, height: 860 });
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 400), "no se sale en el móvil");
});

await prueba("Afinidad: la crítica, la prensa y los premios suben el % aunque no conozcas al director", async (p, e) => {
  coleccionGrande(e);
  await ir(p, "#/inicio");
  await p.waitForSelector(".ini-sala", { timeout: 8000 });
  const r = await p.evaluate(() => {
    const base = { titulo: "La bola negra", director: "Los Javis", pais: "España", anio: 2026, generos: ["Drama"] };
    const buena = { ...base, faNota: [7.8, 27000], faCrit: [14, 0, 0], premios: ["2026: Festival de Cannes: Mejor dirección. 2 nominaciones", "2026: Festival de San Sebastián: Premio del Público."] };
    const mala = { ...base, faNota: [4.6, 3000], faCrit: [0, 1, 6] };
    return [predict(base), predict(buena), predict(mala)].map((m) => [m.pct, m.nivel.txt, m.why.join(" | ")]);
  });
  assert.ok(r[1][0] >= r[0][0] + 15, `buena crítica: ${r[1][0]} % frente a ${r[0][0]} %`);
  assert.ok(r[2][0] < r[0][0], "mala crítica: baja");
  assert.match(r[1][2], /14 de 14 críticas positivas/);
  assert.match(r[1][2], /Cannes/);
  assert.notEqual(r[1][1], "No es para ti");
});

await prueba("Premios: año a año, una década cada vez, con filtro y tu ganadora", async (p) => {
  const peli = (n, q, g) => ({ n, q, ...(g ? { g: 1 } : {}) });
  const D = { id: "oscar", nombre: "Óscar", desde: 2009, hasta: 2025, categorias: [{ id: "Q1", n: "Óscar a la mejor película", persona: false, total: 8 }],
    ediciones: { 2025: { Q1: [peli("Anora", "Q10", 1), peli("Cónclave", "Q11")] }, 2024: { Q1: [peli("Oppenheimer", "Q12", 1), peli("Barbie", "Q13")] },
      2012: { Q1: [peli("The Artist", "Q16", 1), peli("Lo imposible", "Q14")] }, 2009: { Q1: [peli("Slumdog Millionaire", "Q17", 1), peli("Milk", "Q18")] } } };
  await p.route("**/data/premios/oscar.json", (r) => r.fulfill({ json: D }));
  await ir(p, "#/premios?p=oscar");
  await p.waitForSelector(".pv-ha2", { timeout: 8000 });
  assert.equal(await p.$(".pv-vistas"), null, "solo una vista");
  const [w, n] = await p.$$eval(".pv-ha2:first-child .pv-w-c, .pv-ha2:first-child .pv-nc-c", (x) => x.slice(0, 2).map((y) => y.getBoundingClientRect().width));
  assert.ok(w > n * 1.8, `la ganadora (${w}px) es el doble que una candidata (${n}px)`);
  assert.deepEqual(await p.$$eval(".pv-ha2 .pv-ha-a b", (x) => x.map((y) => y.textContent)), ["2025", "2024"], "solo la década más reciente");
  assert.deepEqual(await p.$$eval(".pt-dec", (x) => x.map((y) => y.dataset.pvdec)), ["2000", "2010", "2020"], "línea del tiempo por décadas");
  assert.equal(await p.$$eval(".pt-b:not(.vacio)", (x) => x.length), 4, "una barra por año con datos");
  await p.click('.pt-dec[data-pvdec="2010"]');
  await p.waitForFunction(() => document.querySelector(".pv-ha2 .pv-ha-a b")?.textContent === "2012", null, { timeout: 8000 });
  await p.click('[data-pvf="faltan"]');
  await p.waitForFunction(() => document.querySelectorAll(".pv-ha2").length === 1, null, { timeout: 8000 });
  await ir(p, "#/premios?p=oscar&a=2009");
  await p.waitForFunction(() => document.querySelector(".pv-ha2.pr-ir .pv-ha-a b")?.textContent === "2009", null, { timeout: 8000 });
});

await prueba("Premios: récords, edición de un año, directorio y cualquier otro premio desde Wikidata", async (p) => {
  const per = (n, q, g, o) => ({ n, q, h: 1, o: { t: o, q: "F" + q }, ...(g ? { g: 1 } : {}) });
  const D = { id: "oscar", nombre: "Óscar", desde: 2022, hasta: 2024,
    categorias: [{ id: "Q1", n: "Óscar a la mejor película", persona: false, total: 3 }, { id: "Q2", n: "Óscar a la mejor actriz", persona: true, total: 6 }, { id: "Q3", n: "Óscar al mejor director", persona: true, total: 3 }],
    ediciones: { 2024: { Q1: [{ n: "Oppenheimer", q: "Q12", g: 1 }], Q2: [per("Ana Gana", "Q50", 1, "Una"), per("Berta Nunca", "Q51", 0, "Dos")], Q3: [per("Dani Dirige", "Q60", 1, "Una"), per("Eva Espera", "Q61", 0, "Dos")] },
      2023: { Q1: [{ n: "Todo a la vez", q: "Q13", g: 1 }], Q2: [per("Ana Gana", "Q50", 1, "Tres"), per("Berta Nunca", "Q51", 0, "Cuatro")], Q3: [per("Dani Dirige", "Q60", 0, "Tres")] },
      2022: { Q1: [{ n: "Coda", q: "Q14", g: 1 }], Q2: [per("Ana Gana", "Q50", 0, "Cinco"), per("Carla Primera", "Q52", 1, "Seis")] } } };
  await p.route("**/data/premios/oscar.json", (r) => r.fulfill({ json: D }));
  await p.route("**/data/nacimientos.json", (r) => r.fulfill({ json: { Q50: ["1950-01-10", ""], Q52: ["2010-06-01", ""] } }));
  await ir(p, "#/premios?p=oscar&ver=records");
  await p.waitForSelector("#rkEdades .rk-cols", { timeout: 8000 });
  const listas = await p.$$eval(".rk-l", (x) => x.map((l) => [l.querySelector("h3").textContent, l.querySelector(".rk-ol li")?.textContent.replace(/\s+/g, " ")]));
  const de = (t) => (listas.find(([h]) => h === t) || [])[1] || "";
  assert.match(de("Más premios"), /Ana Gana.*2premios/, "ranking de premios");
  assert.match(de("Más candidaturas sin ganar nunca"), /Berta Nunca.*2candidaturas/);
  assert.match(de("Ganaron tras más candidaturas"), /Ana Gana/, "ganó tras quedarse sin él");
  assert.match(de("Ganadores más jóvenes"), /Carla Primera.*11 años/, "edad el día de la ceremonia");
  assert.match(de("Ganadores de más edad"), /Ana Gana.*74 años/);
  assert.match(await p.textContent(".rk-hitos"), /Ganaron a la primera/);
  // récords por oficio: el total dice de qué es cada uno; «Dirección» solo trae directores
  assert.match(await p.textContent(".rk-oficios"), /Total[\s\S]*Interpretación\s*3[\s\S]*Actrices\s*3[\s\S]*Dirección\s*2/);
  assert.match(de("Más premios"), /Interpretación · /, "en el total, el oficio de cada persona");
  await p.click('.rk-oficios a:has-text("Dirección")');
  await p.waitForFunction(() => /Dirección · Óscar/.test(document.querySelector(".pv-cat-t")?.textContent || ""), null, { timeout: 8000 });
  const top = await p.$$eval(".rk-l", (x) => x.map((l) => [l.querySelector("h3").textContent, l.textContent]));
  const masP = (top.find(([h]) => h === "Más premios") || [])[1] || "";
  assert.match(masP, /Dani Dirige/);
  assert.doesNotMatch(masP, /Ana Gana|Interpretación · /, "no se mezclan actrices y directores");
  await ir(p, "#/premios?p=oscar&ver=edicion&a=2023");
  await p.waitForSelector(".pe-lista", { timeout: 8000 });
  assert.equal(await p.$$eval(".pe-cat", (x) => x.length), 3, "todas las categorías del año");
  assert.match(await p.textContent(".pv-cat-t"), /2023/);
  assert.ok(await p.$$eval(".pe-noche-i", (x) => x.length) >= 2, "la noche: las películas que ganaron algo");
  assert.equal(await p.$eval(".pt-b.sel", (x) => x.dataset.pta), "2023", "la línea del tiempo marca el año");
  await ir(p, "#/premios?ver=todos");
  await p.waitForSelector(".pd-grupos", { timeout: 8000 });
  assert.ok(await p.$$eval(".pd-g li", (x) => x.length) >= 30, "directorio de premios");
  // otro premio (Berlín) desde Wikidata: categorías y candidaturas por SPARQL
  await p.route("https://query.wikidata.org/**", (r) => {
    const q = decodeURIComponent(new URL(r.request().url()).searchParams.get("query") || "");
    const b = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }]));
    const W = "http://www.wikidata.org/entity/";
    if (/GROUP BY \?cat/.test(q)) return r.fulfill({ json: { results: { bindings: [b({ cat: W + "Q900", catLabel: "Oso de Oro", n: "3" })] } } });
    if (/VALUES \?cat/.test(q)) return r.fulfill({ json: { results: { bindings: [
      b({ cat: W + "Q900", s: "s1", x: W + "Q70", xLabel: "Alcarràs", tipo: "g", fecha: "2022-02-16T00:00:00Z" }),
      b({ cat: W + "Q900", s: "s2", x: W + "Q71", xLabel: "Otra", tipo: "n", fecha: "2022-02-16T00:00:00Z" }),
      b({ cat: W + "Q900", s: "s3", x: W + "Q72", xLabel: "La de 2021", tipo: "g", pub: "2021-03-01T00:00:00Z" })] } } });
    return r.fulfill({ json: { results: { bindings: [] } } });
  });
  await ir(p, "#/premios?p=Q130871");
  await p.waitForSelector(".pv-ha2", { timeout: 8000 });
  assert.match(await p.textContent(".pv-cab h1"), /Berlín/);
  assert.match(await p.textContent(".pv-ha2:first-child"), /2022[\s\S]*Alcarràs/);
  assert.deepEqual(await p.$$eval(".pv-ha2 .pv-ha-a b", (x) => x.map((y) => y.textContent)), ["2022", "2021"]);
  assert.ok(await p.$(".pr-est-mas.on"), "el laurel, sin estatuilla propia");
});

await prueba("Afinidad mitad y mitad y test de gustos: los pulgares cambian la mitad «para ti»", async (p, e) => {
  coleccionGrande(e);
  await ir(p, "#/inicio");
  await p.waitForSelector(".ini-sala", { timeout: 8000 });
  const antes = await p.evaluate(() => { const m = predict({ titulo: "Prueba", anio: 2024, generos: ["Superhéroes"], faNota: [7.8, 20000] }); return [m.pct, m.pctTu, m.pctCritica, Math.round(100 * mezclaPct(profile(), m.pctTu / 100, m.pctCritica / 100, pesoCritica()))]; });
  assert.ok(antes[2] >= 80, `FilmAffinity 7,8 (sobre la media de las webs, ~8,4): muy alta: ${antes[2]}`);
  assert.ok(Math.abs(antes[0] - antes[3]) <= 1, `el % mezcla las dos mitades y se recalibra con tus notas: ${antes}`);
  const sinCal = await p.evaluate(() => { const pr = profile(); return mezclaPct({ ...pr, calibMix: null }, 0.6, 0.8, 0.5); });
  assert.ok(Math.abs(sinCal - 0.7) < 1e-9, "sin recalibración, la media de las dos mitades");
  await ir(p, "#/test");
  await p.waitForSelector(".tg-f", { timeout: 8000 });
  assert.ok(await p.$$eval(".tg-f", (x) => x.length) >= 70, "todos los géneros, emociones, historias, épocas, orígenes y estilos");
  await p.click('[data-k="g:Superhéroes"] [data-v="2"]'); // me interesa mucho (de lo que no tienes notas)
  await p.click('[data-k="g:Terror"] [data-v="1"]'); // también se puede marcar a la vez otra cosa
  await p.click('[data-k="g:Terror"] [data-v="1"]'); // volver a pulsar lo quita (me da igual)
  assert.equal(await p.$$eval('[data-k="g:Terror"] .tg-b.on', (x) => x.length), 0);
  assert.match(await p.textContent("#tgCuenta"), /^1 de/);
  // se guarda en tu perfil (la colección), sin tocar tus cines
  await p.waitForFunction(() => true, null, { timeout: 100 });
  for (let i = 0; i < 30 && !(e.db.preferencias.gustos && e.db.preferencias.gustos.w); i++) await p.waitForTimeout(100);
  assert.deepEqual(e.db.preferencias.gustos.w, { "g:Superhéroes": 2 }, "el test va en tu perfil");
  assert.equal(e.db.preferencias.cines[0].id, 402, "tus cines siguen ahí");
  // en otro ordenador (navegador vacío) tu test te sigue
  await p.evaluate(() => { const pin = localStorage.getItem("cine.pin"); localStorage.clear(); localStorage.setItem("cine.pin", pin); });
  await p.goto(p.url().replace(/#.*$/, "#/test?ver=resultado"));
  await p.reload();
  await p.waitForSelector(".tg-res", { timeout: 8000 });
  assert.match(await p.textContent(".tg-res"), /Superhéroes/);
  const despues = await p.evaluate(() => predict({ titulo: "Prueba", anio: 2024, generos: ["Superhéroes"], faNota: [7.8, 20000] }).pctTu);
  assert.ok(despues > antes[1], `el test sube la mitad «para ti»: ${antes[1]} → ${despues}`);
  await ir(p, "#/recomendaciones");
  await p.waitForSelector(".page-head", { timeout: 8000 });
  assert.match(await p.textContent(".page-head"), /Tu test de gustos/);
});

await prueba("Afinidad: un estreno no sale castigado frente a un clásico y tus pendientes y actores cuentan", async (p, e) => {
  coleccionGrande(e);
  e.db.pendientes.push({ id: "w9", titulo: "El director", director: "Fulano", generos: ["Drama"] });
  await ir(p, "#/inicio");
  await p.waitForSelector(".ini-sala", { timeout: 8000 });
  const r = await p.evaluate(() => {
    const clasico = predict({ titulo: "Clásico", anio: 1960, generos: ["Drama"], imdbNota: [7.3, 50000] }).pctCritica;
    // FilmAffinity puntúa más bajo que las demás webs: su nota se pasa a la escala de todas (DESFASE_WEB)
    const estreno = predict({ titulo: "Estreno", anio: 2026, generos: ["Drama"], faNota: [+(6.4 - DESFASE_WEB.fa).toFixed(1), 3000] }).pctCritica;
    const sin = predict({ titulo: "Otra", anio: 2026, generos: ["Drama"], faNota: [6.8, 1145] });
    const con = predict({ titulo: "El director", anio: 2026, generos: ["Drama"], faNota: [6.8, 1145] });
    // un estreno con buena nota en FilmAffinity y sin premios (aún no ha pasado la temporada) no sale bajo
    const bueno = predict({ titulo: "Buena", anio: 2026, generos: ["Drama"], faNota: [6.5, 800] });
    return { clasico, estreno, sin: sin.pctTu, con: con.pctTu, por: con.why.join(" | "), bueno: bueno.pctCritica };
  });
  assert.ok(r.bueno >= 65, `FilmAffinity 6,5 en un estreno sin premios: crítica ${r.bueno} %`);
  assert.ok(Math.abs(r.clasico - r.estreno) <= 3, `lo normal de cada época puntúa igual: clásico ${r.clasico} %, estreno ${r.estreno} %`);
  assert.ok(r.con >= r.sin + 8, `en pendientes sube: ${r.sin} → ${r.con}`);
  assert.match(r.por, /pendientes/);
});

// Una colección del tamaño de la real (650 películas, la mitad este año) para ver que nada se rompe ni va lento
function coleccionGrande(e) {
  const lugares = ["Yelmo Ocimax", "Ocine Los Fresnos", "Netflix", "Filmin", "Movistar Plus+", "En casa", "Prime Video", "Max"];
  const G = ["Drama", "Comedia", "Thriller", "Terror", "Ciencia ficción", "Animación", "Romance", "Acción"];
  e.db.peliculas = Array.from({ length: 650 }, (_, i) => ({ id: `g${i}`, titulo: `Película número ${i} con un título bastante largo`, anio: 1950 + (i % 75),
    nota: Math.round((3 + (i * 37 % 70) / 10) * 10) / 10, director: `Director ${i % 90}`, pais: ["España", "Estados Unidos", "Francia", "Japón"][i % 4],
    generos: [G[i % 8], G[(i + 3) % 8]], duracion: 85 + (i % 70), lugar: lugares[i % 8], origen: "app", ids: {},
    fechaVisto: i % 2 ? `${anio}-${String(1 + ((i >> 1) % 12)).padStart(2, "0")}-${String(1 + (i % 28)).padStart(2, "0")}` : `${anio - 1}-06-15`,
    "añadido": `${anio}-01-01T10:00:00` }));
}
await prueba("Tu año en cine con 325 películas (sin contar lo importado de golpe)", async (p, e) => {
  coleccionGrande(e);
  // 40 importadas el mismo día y sin fecha: no cuentan en el año
  for (let i = 0; i < 40; i++) e.db.peliculas.push({ id: `imp${i}`, titulo: `Importada ${i}`, anio: 1990, nota: 7, director: "Director 1", origen: "app", ids: {}, "añadido": `${anio}-02-03T09:00:00` });
  const t0 = Date.now();
  await ir(p, `#/estadisticas?t=anio&a=${anio}`);
  await p.waitForSelector(".ya-cal-g", { timeout: 8000 });
  assert.ok(Date.now() - t0 < 5000, `tarda ${Date.now() - t0} ms`);
  assert.match(await p.textContent(".ya-aviso"), /40 películas sin fecha/);
  assert.match(await p.textContent(".ya-cif"), /325\s*películas/, "las importadas no cuentan");
  assert.ok(await p.$(".ya-anios a.on"), "barra de años");
  assert.ok((await p.$$eval(".ya-k[data-dia]", (x) => x.length)) >= 300);
  let suma = 0;
  for (let m = 0; m < 12; m++) {
    if (await p.$eval(`.ya-meses [data-mesp="${m}"]`, (b) => b.disabled)) continue;
    await p.click(`.ya-meses [data-mesp="${m}"]`);
    suma += await p.$$eval("#yaPanel .ya-p", (x) => x.length);
  }
  const hastaHoy = e.db.peliculas.filter((x) => String(x.fechaVisto || "").startsWith(String(anio)) && +x.fechaVisto.slice(5, 7) <= new Date().getMonth() + 1).length;
  assert.equal(suma, hastaHoy, "cada mes enseña las suyas");
  const dia = await p.$eval(".ya-k.si", (k) => k.dataset.dia);
  await p.click(`.ya-k[data-dia="${dia}"]`);
  assert.ok((await p.$$eval("#yaPanel .ya-p", (x) => x.length)) >= 1, "el panel enseña ese día");
  assert.match(await p.evaluate(() => location.hash), /d=/);
  await p.click('.ya-meses [data-mesp="0"]');
  assert.match(await p.textContent("#yaPanel h3"), /enero/i);
  assert.ok((await p.$$eval(".ya-top5 .ya-top-p", (x) => x.length)) === 5, "tus 5 mejores");
  assert.ok((await p.$$eval(".ya-rk", (x) => x.length)) === 4, "rankings");
  assert.ok(await p.$(".ya-cos .ya-vbar"), "qué día");
});
await prueba("Colección grande: Añadir muestra 6 sitios habituales y en el móvil no se sale", async (p, e) => {
  coleccionGrande(e);
  await ir(p, "#/anadir");
  await p.waitForSelector(".rg-chips [data-lugar]", { timeout: 8000 });
  assert.equal(await p.$$eval(".rg-chips [data-lugar]", (x) => x.length), 6);
  await p.click('.rg-chips [data-lugar="Netflix"]');
  assert.equal(await p.inputValue("#rg_lugar"), "Netflix");
  for (const h of ["#/anadir", "#/anio"]) {
    await ir(p, h);
    await p.waitForTimeout(1200);
    const w = await p.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(w <= 420, `${h}: ${w}px de ancho`);
  }
}, 400);

// ---- Modo PC (server.py): sin ?vitrina en 127.0.0.1; todo lo responde el servidor del PC, nada de Vercel
async function modoPC(p, e) {
  e.remota = [];
  e.db.estado = { pin: true, sync: "ok", sync_at: new Date(Date.now() - 3 * 60000).toISOString() };
  await p.route("https://filora-umber.vercel.app/api/**", (r) => { const u = new URL(r.request().url()); e.remota.push(u.pathname);
    return r.fulfill({ json: u.pathname === "/api/imdb" ? (u.searchParams.get("todo") ? IMDB : IMDB.pelis) : {}, headers: { "Access-Control-Allow-Origin": "*" } }); });
}
await prueba("PC: el pie dice dónde se guarda y cuándo se sincronizó", async (p, e) => {
  await modoPC(p, e);
  await p.goto(`${BASE}/#/inicio`);
  await p.waitForSelector("#sideFoot b", { timeout: 8000 });
  assert.match(await p.textContent("#sideFoot"), /Guardado en tu PC/);
  assert.match(await p.textContent("#sideFoot"), /Sincronizado con la web hace 3 min/);
});

await prueba("PC: al añadir propone películas de IMDb sin pasar por Vercel y guarda en el servidor local", async (p, e) => {
  await modoPC(p, e);
  await p.goto(`${BASE}/#/anadir`);
  await p.fill("#rg_titulo", "amanecer");
  await p.waitForSelector("#rgAc .ac-item img", { timeout: 8000 });
  assert.deepEqual(e.remota, [], "no pide nada a Vercel");
  await p.keyboard.press("ArrowDown");
  await p.keyboard.press("Enter");
  await p.fill("#rg_nota", "7");
  await p.click("#rgSave");
  await p.waitForFunction(() => !document.querySelector(".xl-guardando"), null, { timeout: 8000 });
  assert.ok(e.post && /Breaking Dawn|Amanecer/i.test(e.post.titulo), "se guarda en /api/peliculas del PC");
  assert.equal(e.post.nota, 7);
});

await prueba("PC: «Completar mi colección» está en Ajustes (en Colección ya no hace falta)", async (p, e) => {
  await modoPC(p, e);
  await p.goto(`${BASE}/#/ajustes`);
  await p.waitForSelector("#completarGo", { timeout: 8000 });
  await p.goto(`${BASE}/#/coleccion`);
  await p.waitForSelector("#collRes .pcard", { timeout: 8000 });
  assert.equal(await p.$("#completarGo"), null);
});

// ---------------------------------------------------------------- Amigos (app/social.js)
const AMIGA = { usuario: "ana", nombre: "Ana", publico: true, desde: "2026-01-10", seguidores: 3, siguiendo: 2, amigos: 1, yo: false,
  relacion: { sigo: true, meSigue: true, pendiente: false, meLoPide: false, amigos: true },
  peliculas: [
    { id: "a1", titulo: "Lo imposible", anio: 2012, nota: 8.5, ids: { imdb: "tt1649419", wikidata: "Q20" }, fechaVisto: hoy, resena: "Me hizo llorar", generos: ["Drama"], director: "J. A. Bayona" },
    { id: "a2", titulo: "El orfanato", anio: 2007, nota: 3, fechaVisto: `${anio}-01-02`, generos: ["Terror"], director: "J. A. Bayona" },
    { id: "a3", titulo: "El laberinto del fauno", anio: 2006, nota: 9.5, ids: { wikidata: "Q50", imdb: "tt0457430" }, fechaVisto: `${anio}-02-02`, generos: ["Drama", "Fantasía"], director: "Guillermo del Toro", favorita: true },
  ],
  pendientes: [], listas: [{ id: "l1", nombre: "Terror para el sábado", items: [{ t: "El orfanato", a: 2007 }], colab: ["marcos"] }] };
async function conAmigos(p, e) {
  e.social = [];
  await p.addInitScript(() => { localStorage.removeItem("cine.pin"); localStorage.setItem("filora.sesion", JSON.stringify({ usuario: "marcos", token: "x" })); });
  await p.route(`${BASE}/api/**`, (r) => {
    const u = new URL(r.request().url()), ruta = u.pathname.slice(5), m = r.request().method();
    const b = r.request().postData() ? JSON.parse(r.request().postData()) : null;
    if (ruta === "social") return r.fulfill({ json: { siguiendo: { ana: hoy }, seguidores: { ana: hoy, luis: hoy }, solicitudes: { luis: hoy }, enviadas: {}, amigos: ["ana"], publico: false,
      buzon: [{ id: "b1", de: "ana", fecha: hoy, peli: { titulo: "Mar adentro", anio: 2004, ids: { wikidata: "Q51" } }, msg: "Te va a encantar", nota: 9 }], listasCon: [{ de: "ana", id: "l1", nombre: "Terror para el sábado" }] } });
    if (ruta === "perfil/ana") return r.fulfill({ json: AMIGA });
    if (ruta === "perfil/luis") return r.fulfill({ json: { usuario: "luis", publico: false, privado: true, n: 40, media: 6.8, relacion: { sigo: false, meSigue: true, pendiente: false, amigos: false }, seguidores: 1, siguiendo: 1, amigos: 0 } });
    if (["sugerencias", "gente"].includes(ruta)) return r.fulfill({ json: ruta === "gente" ? [{ usuario: "berta", publico: true, sigo: false, meSigue: false }] : [] });
    if (ruta.startsWith("solicitud/") || ruta.startsWith("recomendar/") || ruta.startsWith("buzon/") || ruta.startsWith("seguir/") || ruta === "cuenta" || ruta.startsWith("lista/")) {
      e.social.push([m, ruta, b]); return r.fulfill({ json: ruta === "cuenta" ? { usuario: "marcos", correo: "", publico: false, nombre: "" } : ruta.startsWith("lista/") ? { ...AMIGA.listas[0], items: [...AMIGA.listas[0].items, b.item] } : { ok: true } });
    }
    return r.fallback();
  });
}

await prueba("Amigos: solicitudes, te recomiendan, lo último que han visto y aceptar", async (p, e) => {
  await conAmigos(p, e);
  await ir(p, "#/amigos");
  await p.waitForSelector(".sc-buzon .sc-bz", { timeout: 8000 });
  assert.match(await p.textContent(".sc-buzon"), /Mar adentro[\s\S]*Te va a encantar/);
  assert.match(await p.textContent(".sc-aviso"), /privada/, "avisa de que tu cuenta es privada");
  await p.waitForSelector("#scActividad .sc-c", { timeout: 8000 });
  assert.match(await p.textContent("#scActividad"), /Lo imposible/);
  await p.waitForSelector("#scAmigos .sc-per small", { timeout: 8000 });
  assert.match(await p.textContent("#scAmigos"), /3 películas/);
  await p.fill("#scQ", "be");
  await p.waitForSelector("#scGente .sc-fila", { timeout: 8000 });
  assert.match(await p.textContent("#scGente"), /berta/);
  await p.click("[data-scacepta=luis]");
  await new Promise((ok) => setTimeout(ok, 400));
  assert.deepEqual(e.social[0], ["POST", "solicitud/luis", { aceptar: true, seguirTambien: true }]);
});

await prueba("Perfil: coincidencia, pestañas y cuenta privada", async (p, e) => {
  await conAmigos(p, e);
  await ir(p, "#/perfil?u=ana");
  await p.waitForSelector(".pf-coinc", { timeout: 8000 });
  assert.match(await p.textContent(".pf-coinc"), /abéis visto 2 en común/, "dos en común: aún pocas");
  assert.match(await p.textContent(".pf-cab"), /Amigos/);
  await p.click(".pf-tabs a:has-text('Gustos')");
  await p.waitForSelector(".pf-gintro, .empty", { timeout: 8000 });
  await p.click(".pf-tabs a:has-text('Para vosotros')");
  await p.waitForSelector("#pfT .sc-sec", { timeout: 8000 });
  assert.match(await p.textContent("#pfT"), /Le encantaron y te encajan/);
  await p.click(".pf-tabs a:has-text('Listas')");
  await p.click("[data-pfl=l1]");
  assert.match(await p.textContent("#pfT"), /Compartida contigo/);
  await ir(p, "#/perfil?u=luis");
  await p.waitForSelector(".pf .empty", { timeout: 8000 });
  assert.match(await p.textContent(".pf"), /Esta cuenta es privada/);
  assert.match(await p.textContent(".pf-acc"), /Seguir también/);
});

await prueba("Ficha: la nota de tus amigos y compartir por WhatsApp o recomendar", async (p, e) => {
  await conAmigos(p, e);
  await ir(p, "#/coleccion?ficha=p1");
  await p.waitForSelector(".sc-fa:not([hidden]) .sc-fa-f", { timeout: 8000 });
  assert.match(await p.textContent(".sc-fa"), /Ana[\s\S]*8,5[\s\S]*Me hizo llorar/);
  await p.click("[data-compartir]");
  await p.waitForSelector(".sc-dest", { timeout: 8000 });
  assert.match(await p.getAttribute(".sc-d:has-text('WhatsApp')", "href"), /^https:\/\/wa\.me\/\?text=.*Lo%20imposible.*pelicula%3Fq%3DQ20/);
  await p.waitForSelector(".sc-rec-a", { timeout: 8000 });
  await p.click(".sc-rec-a input");
  await p.fill("#scMsg", "Mírala");
  await p.click("#scEnviar");
  await new Promise((ok) => setTimeout(ok, 400));
  const r = e.social.find((x) => x[1] === "recomendar/ana");
  assert.ok(r, "recomendada a ana");
  assert.equal(r[2].peli.ids.wikidata, "Q20");
  assert.equal(r[2].msg, "Mírala");
});

await prueba("Ver con alguien: elige a un amigo sin códigos", async (p, e) => {
  await conAmigos(p, e);
  await ir(p, "#/juntos");
  await p.waitForSelector(".jt-amg .chip", { timeout: 8000 });
  await p.click(".jt-amg .chip:has-text('ana')");
  await p.waitForFunction(() => /u=ana/.test(location.hash) && document.querySelector("#jtRes") && !document.querySelector("#jtRes .cargando-mini") && !/Elige con/.test(document.querySelector("#jtRes").textContent), null, { timeout: 8000 });
  assert.match(await p.textContent("#jtRes"), /ana|Ana|pocas notas/);
});

await prueba("Cuenta: crear con correo y cuenta pública; olvidé mi contraseña", async (p, e) => {
  const enviados = [];
  await p.route(`${BASE}/api/**`, (r) => { const ruta = new URL(r.request().url()).pathname.slice(5);
    if (ruta === "registro" || ruta === "olvide") { enviados.push([ruta, JSON.parse(r.request().postData())]); return r.fulfill({ json: ruta === "registro" ? { usuario: "marta", token: "t" } : { ok: true } }); }
    return r.fallback(); });
  await p.addInitScript(() => localStorage.removeItem("cine.pin"));
  await ir(p, "#/inicio");
  await p.evaluate(() => openLogin("crear"));
  await p.fill("#cMail", "marta@correo.es");
  await p.fill("#cUser", "marta");
  await p.fill("#cPass", "secreta1");
  await p.fill("#cPass2", "secreta1");
  assert.equal(await p.getAttribute("#cPass", "autocomplete"), "new-password");
  await p.click("#cBtn");
  await p.waitForFunction(() => location.hash === "#/anadir" && document.querySelector("#modal").hidden, null, { timeout: 8000 });
  assert.deepEqual(enviados[0], ["registro", { usuario: "marta", clave: "secreta1", correo: "marta@correo.es", publico: true }]);
  await p.evaluate(() => { setSes(null); openLogin("entrar"); });
  await p.click("#cOlvide");
  await p.fill("#olvC", "marta@correo.es");
  await p.click("#olvB");
  await p.waitForFunction(() => /te acaba de llegar/.test(document.querySelector("#olvE").textContent), null, { timeout: 8000 });
  assert.deepEqual(enviados[1], ["olvide", { correo: "marta@correo.es" }]);
});

// Tus premios: una gala por año solo con lo que has visto
await prueba("Tus premios: gala del año con tus vistas, por año visto y de estreno", async (p, e) => {
  const v = (id, titulo, nota, extra) => peli(id, titulo, { nota, fechaVisto: "2025-05-10", ...extra });
  e.db.peliculas.push(
    v("m1", "Ganadora clara", 9.5, { anio: 2025, director: "Ana Directora", pais: "España", generos: ["Terror"], reparto: [{ n: "Actriz Uno", q: "Q901" }], notasWeb: { fa: [6.0, 100] }, lugar: "Yelmo Ocimax" }),
    v("m2", "Segunda", 8.0, { anio: 2025, director: "Ana Directora", pais: "España", generos: ["Terror"], reparto: [{ n: "Actriz Uno", q: "Q901" }], lugar: "Yelmo Ocimax" }),
    v("m3", "Tercera", 6.0, { anio: 2019, director: "Otro", pais: "Francia", generos: ["Comedia"], notasWeb: { fa: [8.5, 100] } }),
    v("m4", "Cuarta", 5.0, { anio: 2025, director: "Otro Más", pais: "Estados Unidos", generos: ["Comedia"] }));
  await ir(p, "#/premios?ver=mios&a=2025");
  await p.waitForSelector(".mp .pv-hcab");
  if (process.env.CAPTURAS) await p.screenshot({ path: join(process.env.CAPTURAS, "tus_premios_2025.png"), fullPage: true });
  const txt = await p.textContent(".mp");
  assert.match(txt, /Gala 2025/);
  const gana = await p.textContent("#mp-pelicula .pv-w .pv-w-t");
  assert.equal(gana.trim(), "Ganadora clara", "gana la de mejor nota");
  assert.match(await p.textContent("#mp-direccion .pv-w"), /Ana Directora/);
  assert.match(await p.textContent("#mp-espanola"), /Mejor película española/);
  assert.match(await p.textContent("#mp-sorpresa .pv-w"), /Ganadora clara/, "la sorpresa: 9,5 frente a 6 de las webs");
  assert.match(await p.textContent("#mp-decepcion .pv-w"), /Tercera/);
  // por año de estreno: 2025 sin «Tercera» (de 2019) y con menos de 3 películas no hay gala ese año
  await ir(p, "#/premios?ver=mios&m=estreno");
  await p.waitForSelector(".mp .mp-cab");
  assert.match(await p.textContent(".mp"), /Gala 2025/);
  assert.doesNotMatch(await p.textContent("#mp-pelicula"), /Tercera/);
  // tocar la ganadora abre su ficha rápida
  await p.click("#mp-pelicula .pv-w-t a");
  await p.waitForSelector("#modal:not([hidden]) .fd-t", { timeout: 8000 });
  assert.match(await p.textContent("#modal .fd-t"), /Ganadora clara/);
});

// Móvil: como una app, sin botones repetidos
await prueba("Móvil: «Más» no repite la barra de abajo, que se esconde al bajar; instalar y atrás", async (p) => {
  await p.setViewportSize({ width: 390, height: 844 });
  await ir(p, "#/inicio");
  const barra = await p.$$eval("#tabbar a[href^='#/']", (a) => a.map((x) => x.getAttribute("href")));
  assert.equal(barra.length, 4);
  await p.click("#tabbar [data-more]");
  await p.waitForSelector("#modal .more-list");
  const mas = await p.$$eval("#modal .more-list a", (a) => a.map((x) => x.getAttribute("href")));
  assert.ok(mas.includes("#/premios"));
  assert.deepEqual(mas.filter((h) => barra.includes(h)), [], "nada repetido");
  assert.equal(await p.locator("#modal [data-action=add]").count(), 0);
  assert.ok(await p.evaluate(() => { const s = document.querySelector("#modal .sheet"); return s.scrollHeight <= s.clientHeight + 1; }), "«Más» cabe sin desplazarse");
  await p.evaluate(() => closeModal());
  await p.evaluate(() => { document.querySelector("#view").style.minHeight = "4000px"; });
  await p.evaluate(() => scrollTo({ top: 700, behavior: "instant" }));
  await p.waitForSelector("#tabbar.escondida", { state: "attached" });
  await p.evaluate(() => scrollTo({ top: 300, behavior: "instant" }));
  await p.waitForFunction(() => !document.querySelector("#tabbar").classList.contains("escondida"));
  await p.evaluate(() => instalar());
  assert.equal(await p.locator("#modal .inst-pasos li").count(), 3);
  // el «atrás» del móvil cierra la ventana y no cambia de página
  if (await p.evaluate(() => "CloseWatcher" in window)) {
    await p.evaluate(() => ATRAS.w.requestClose());
    await p.waitForFunction(() => document.querySelector("#modal").hidden);
    assert.match(p.url(), /#\/inicio$/);
  }
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 390);
});

await navegador.close();
servidor.close();
if (fallos) { console.log(`\n${fallos} ${fallos === 1 ? "prueba falla" : "pruebas fallan"}`); process.exit(1); }
