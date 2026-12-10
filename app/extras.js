/* ============================================================
   Filora · notas de otras webs, premios e importación desde otras webs
   (se carga después de app.js y usa sus utilidades)
   ============================================================ */

// Dirección de la web publicada: la app del PC también le pide a ella las notas.
const WEB_FILORA = () => API; // en el PC, el propio server.py (notas de IMDb en app/data/imdb y /api/notas)

// Pequeña caché en este dispositivo (no gasta nada del almacenamiento de la web).
function cacheLeer(clave, dias) {
  try {
    const x = JSON.parse(localStorage.getItem("filora.x." + clave) || "null");
    return x && Date.now() - x.t < dias * 864e5 ? x.v : null;
  } catch (e) { return null; }
}
function cacheGuardar(clave, v, caduca = 0) {
  // caduca > 0: guarda como si fuera más antiguo para que dure menos (respuestas incompletas)
  try { localStorage.setItem("filora.x." + clave, JSON.stringify({ t: Date.now() - caduca, v })); } catch (e) { /* lleno o sin permiso */ }
}

// ---------------------------------------------------------------- notas en otras webs
// Notas de IMDb [nota, votos] de muchas películas a la vez. En el PC, una sola petición a server.py
// (/api/imdbnotas); en la web, los trozos app/data/imdb/NN.json, cada uno una vez por visita.
const IMDB_MEM = new Map(), IMDB_TROZOS = new Map();
async function notasImdbIds(ids) {
  const L = [...new Set(ids)].filter((t) => /^tt\d+$/.test(t || ""));
  let faltan = L.filter((t) => !IMDB_MEM.has(t));
  if (faltan.length && !STATIC) {
    await Promise.all(Array.from({ length: Math.ceil(faltan.length / 300) }, (_, i) => faltan.slice(i * 300, i * 300 + 300)).map(async (T) => {
      try { const r = await fetch(`${API}/api/imdbnotas?ids=${T.join(",")}`); if (!r.ok) return; const d = await r.json(); for (const t of T) IMDB_MEM.set(t, d[t] || null); } catch (e) { /* trozos */ }
    }));
    faltan = faltan.filter((t) => !IMDB_MEM.has(t));
  }
  if (faltan.length) {
    await Promise.all([...new Set(faltan.map((t) => t.slice(-2)))].map(async (k) => {
      if (!IMDB_TROZOS.has(k)) {
        const p = fetch(`${WEB_FILORA()}/data/imdb/${k}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        IMDB_TROZOS.set(k, p);
        p.then((d) => { if (!d) IMDB_TROZOS.delete(k); });
      }
      const d = await IMDB_TROZOS.get(k);
      if (d) for (const t of faltan) if (t.slice(-2) === k) IMDB_MEM.set(t, d[t] || null);
    }));
  }
  return Object.fromEntries(L.filter((t) => IMDB_MEM.get(t)).map((t) => [t, IMDB_MEM.get(t)]));
}
async function notaIMDb(tt) {
  const d = (await notasImdbIds([tt]))[tt];
  return d ? { v: d[0], n: d[1] } : null;
}
// Cada película con sus 6 webs: si le falta la ficha de FilmAffinity, Letterboxd, SensaCine, Metacritic o TMDb, se
// busca en Wikidata y, en el PC, en las propias webs (/api/idsnotas); lo encontrado se guarda en tu colección.
const WEBS_NOTAS = [["filmaffinity", "P480"], ["letterboxd", "P6127"], ["allocine", "P1265"], ["metacritic", "P1712"], ["tmdb", "P4947"]];
async function idsQueFaltan(p) {
  const ids = { ...(p.ids || {}) };
  const faltan = () => WEBS_NOTAS.map(([k]) => k).filter((k) => !ids[k]);
  if (!faltan().length) return ids;
  const k = "idsw2." + (ids.imdb || ids.wikidata || norm(p.titulo) + (p.anio || "")), hit = cacheLeer(k, 30);
  if (hit) return { ...hit, ...ids };
  if (ids.wikidata && typeof entidadesWD === "function") {
    try { const e = (await entidadesWD([ids.wikidata], "claims"))[ids.wikidata]; for (const [c, pr] of WEBS_NOTAS) if (!ids[c]) { const v = valores(e, pr)[0]; if (v) ids[c] = String(v); } } catch (er) { /* sin Wikidata */ }
  }
  if (faltan().length && !STATIC) {
    try {
      const q = new URLSearchParams({ t: p.tituloOriginal || p.titulo, ...(p.anio ? { y: p.anio } : {}), ...(ids.imdb ? { imdb: ids.imdb } : {}), tiene: WEBS_NOTAS.map(([c]) => c).filter((c) => ids[c]).join(",") });
      const r = await fetch(`${API}/api/idsnotas?${q}`, { signal: AbortSignal.timeout(20000) });
      if (r.ok) for (const [c, v] of Object.entries(await r.json())) if (!ids[c] && v) ids[c] = String(v);
    } catch (er) { /* se intentará otro día */ }
  }
  const nuevos = Object.fromEntries(WEBS_NOTAS.map(([c]) => c).filter((c) => ids[c] && !(p.ids || {})[c]).map((c) => [c, ids[c]]));
  cacheGuardar(k, nuevos);
  const mia = p.id && !ro() && Object.keys(nuevos).length ? S.db.peliculas.find((x) => x.id === p.id) : null;
  if (mia) api(`peliculas/${p.id}`, { method: "PUT", body: { ids: { ...(mia.ids || {}), ...nuevos } } })
    .then((n) => { const i = S.db.peliculas.findIndex((x) => x.id === p.id); if (i >= 0 && n) S.db.peliculas[i] = { ...S.db.peliculas[i], ...n }; }).catch(() => {});
  return ids;
}
// ---------------------------------------------------------------- la nota de cada web, guardada (dic-2026)
// Antes la carátula, la ficha rápida y la página pedían las notas cada una por su lado y daban cifras distintas
// (una carátula con 7 y la ficha con 7,3). Ahora hay UN almacén: lo que sabe tu colección (p.notasWeb, que pone al
// día el PC) más una copia en este navegador (nw3.<clave>, 60 días) para las que no tienes. La ficha pinta al
// momento lo guardado y, solo si está viejo o incompleto, lo renueva por detrás; lo nuevo se guarda en los dos sitios.
const WEBS6 = ["fa", "imdb", "lb", "sc", "mc", "tm"];
// una película puede llegar por su id de IMDb, de FilmAffinity («fa:») o de Wikidata («q:»): se guarda con todas
function clavesNotas(p) {
  const i = p.ids || {}, fa = p.fa || i.filmaffinity, L = [];
  if (i.imdb) L.push(i.imdb);
  if (fa) L.push("fa:" + fa);
  if (i.wikidata) L.push("q:" + i.wikidata);
  if (!L.length && p.titulo) L.push((p.serie ? "ts:" : "t:") + norm(p.titulo) + (p.anio || parseInt(p.anios, 10) || ""));
  return L;
}
function miaDe(p) {
  if (!S.db || !p) return null;
  const i = p.ids || {};
  if (p.serie) return miaSerieDe(p);
  return S.db.peliculas.find((x) => (p.id && x.id === p.id) || (i.imdb && (x.ids || {}).imdb === i.imdb) || (i.wikidata && (x.ids || {}).wikidata === i.wikidata)) || null;
}
// tu serie (por su id en tu colección, su id de IMDb o título y año): la ficha de una serie guarda en ella las notas de las webs
function miaSerieDe(p) {
  if (!S.db || !p) return null;
  const i = p.ids || {}, L = S.db.series || [], desde = parseInt(p.anios || p.anio, 10);
  return (p.serieId && L.find((x) => x.id === p.serieId)) || (p.id && L.find((x) => x.id === p.id))
    || (i.imdb && L.find((x) => (x.ids || {}).imdb === i.imdb))
    || (p.titulo && L.find((x) => norm(x.titulo) === norm(p.titulo) && (!desde || !parseInt(x.anios, 10) || Math.abs(parseInt(x.anios, 10) - desde) <= 1))) || null;
}
const NOTAS_MEM = new Map();
function notasGuardadas(k) {
  if (!k) return null;
  if (!NOTAS_MEM.has(k)) {
    const c = cacheLeer("nw3." + k, 60) || cacheLeer("nw2." + k, 7); // nw2: copias de antes (sin fecha: se renuevan)
    NOTAS_MEM.set(k, c || null);
  }
  return NOTAS_MEM.get(k);
}
// todo lo que se sabe ahora mismo de una película, sin esperar a nada (lo más reciente de cada web gana)
function notasYa(p) {
  const m = miaDe(p), L = [];
  if (m) L.push(nDePeli(m));
  for (const k of new Set([...(m ? clavesNotas(m) : []), ...clavesNotas(p)])) { const c = notasGuardadas(k); if (c) L.push(c); }
  const n = {};
  if (p.faNota && p.faNota[0] && p.faNota[1] >= 30) n.fa = { v: p.faNota[0], n: p.faNota[1] }; // cartelera y estrenos
  if (p.imdbNota && p.imdbNota[0]) n.imdb = { v: p.imdbNota[0], n: p.imdbNota[1] }; // catálogo
  L.sort((a, b) => (a.t || 0) - (b.t || 0));
  for (const x of L) for (const w of WEBS6) if (x[w]) n[w] = x[w];
  const ult = L[L.length - 1];
  n.t = ult ? ult.t || 0 : 0;
  const anio = (m && m.anio) || p.anio || (p.fecha ? +String(p.fecha).slice(0, 4) : 0);
  if (anio) n.anio = anio;
  // para explicar un FilmAffinity sin nota: ¿se conoce su ficha?, ¿se ha estrenado ya?
  const ids = { ...((m && m.ids) || {}), ...(p.ids || {}) }, faId = p.fa || ids.filmaffinity || L.map((x) => (x.ids || {}).fa).filter(Boolean).pop();
  if (faId) n.faId = String(faId);
  const mcId = ids.metacritic || L.map((x) => (x.ids || {}).mc || (x.ids || {}).metacritic).filter(Boolean).pop(); // ¿tiene ficha en Metacritic?
  if (mcId) n.mcId = String(mcId);
  if (!n.mc && L.length && L[L.length - 1].mcTbd) n.mcTbd = true; // su ficha existe pero aún no tiene Metascore
  const hoy = todayISO();
  if (p.futura || (p.fecha && String(p.fecha).slice(0, 10) > hoy) || (p.estreno && String(p.estreno).slice(0, 10) > hoy) || anio > new Date().getFullYear()) n.futura = true;
  if (ult && ult.sinTmdb) n.sinTmdb = true;
  const sin = L.map((x) => x.sinopsis).filter(Boolean).pop();
  if (sin) n.sinopsis = sin;
  return n;
}
// ¿hay que renovarlas? Las de este año y el pasado cada semana (aún reciben votos), las demás cada mes
// (como la actualización del PC); si no hay ninguna web aparte de IMDb, al día siguiente.
function notasViejas(n) {
  if (!n || !n.t) return true;
  const edad = (Date.now() - n.t) / 864e5;
  if (n.sinTmdb && !n.tm && S.db && S.db.estado && S.db.estado.tmdb) return true; // se guardaron antes de poner la clave de TMDb
  if (n.faId && !n.fa && !n.futura && edad > 0.25) return true; // FilmAffinity no respondió (limita peticiones): otra vez a las 6 horas
  if (n.mcId && !n.mc && !n.mcTbd && !n.futura && edad > 0.25) return true; // Metacritic igual (o aún sin Metascore): otra vez a las 6 horas
  if (edad > ((n.anio || 0) >= new Date().getFullYear() - 1 ? 7 : 30)) return true;
  return !WEBS6.some((w) => w !== "imdb" && n[w]) && edad > 1;
}
function guardarNotas(p, nuevo) {
  const limpio = {};
  for (const w of WEBS6) { const x = nuevo && nuevo[w]; if (x && (w === "sc" ? x.prensa != null || x.usuarios != null : x.v != null)) limpio[w] = w === "sc" ? x : { v: x.v, n: x.n }; }
  if (!Object.keys(limpio).length && !(nuevo && nuevo.sinTmdb)) return notasYa(p); // no respondió nada: se reintentará
  const n = { ...notasYa(p), ...limpio, t: Date.now() };
  delete n.sinTmdb; if (nuevo && nuevo.sinTmdb) n.sinTmdb = true;
  if (nuevo && nuevo.sinopsis) n.sinopsis = nuevo.sinopsis;
  delete n.mcTbd; if (nuevo && nuevo.mcTbd && !n.mc) n.mcTbd = true;
  if (nuevo && nuevo.ids && typeof nuevo.ids === "object") n.ids = { ...(n.ids || {}), ...nuevo.ids }; // p. ej. su ficha de FilmAffinity
  const m = miaDe(p);
  for (const k of new Set([...clavesNotas(p), ...(m ? clavesNotas(m) : [])])) { NOTAS_MEM.set(k, n); cacheGuardar("nw3." + k, n); }
  // en tu colección, para que la carátula y la nota final digan lo mismo que la ficha
  if (m && !ro() && !String(m.id).startsWith("tmp") && Object.keys(limpio).length) {
    const w = { ...(m.notasWeb || {}) };
    for (const c of ["fa", "lb", "mc", "tm"]) if (limpio[c]) w[c] = [limpio[c].v, limpio[c].n];
    if (limpio.sc) w.sc = limpio.sc;
    if (n.mcTbd) w.mcTbd = true; else if (limpio.mc) delete w.mcTbd;
    const imdbNota = limpio.imdb ? [limpio.imdb.v, limpio.imdb.n] : m.imdbNota;
    const cambia = JSON.stringify({ ...w, t: 0 }) !== JSON.stringify({ ...(m.notasWeb || {}), t: 0 }) || JSON.stringify(imdbNota || null) !== JSON.stringify(m.imdbNota || null);
    w.t = todayISO();
    const col = (S.db.series || []).includes(m) ? "series" : "peliculas"; // tus series también guardan sus notas
    const i = S.db[col].findIndex((x) => x.id === m.id);
    if (i >= 0) S.db[col][i] = { ...S.db[col][i], notasWeb: w, ...(imdbNota ? { imdbNota } : {}) };
    if (cambia) {
      if (col === "peliculas") S.prof = null;
      guardarNotas.repintar = true; // al cerrar la ficha se repinta la lista con la nota nueva
      api(`${col}/${m.id}`, { method: "PUT", body: { notasWeb: w, ...(imdbNota ? { imdbNota } : {}) } }).catch(() => {});
    }
  }
  return n;
}
// la consulta a las webs (una a la vez por película aunque la pidan la ficha, la sinopsis y la carátula)
const NOTAS_EN_CURSO = new Map();
function notasDe(p) {
  const clave = clavesNotas(p)[0] || "x";
  if (!NOTAS_EN_CURSO.has(clave)) {
    const pr = notasDe1(p).then((x) => guardarNotas(p, x || {}));
    NOTAS_EN_CURSO.set(clave, pr);
    pr.finally(() => setTimeout(() => NOTAS_EN_CURSO.delete(clave), 1500)).catch(() => {});
  }
  return NOTAS_EN_CURSO.get(clave);
}
async function notasDe1(p) {
  // en el PC, primero la copia que deja preparada la actualización diaria (pendientes, cartelera, estrenos…)
  const i0 = p.ids || {}, fa0 = p.fa || i0.filmaffinity;
  if (p.serie) { // series: las fichas de Wikidata (TMDb «tv:», Metacritic «tv/», SensaCine «s…»); el PC busca las que falten
    const q = new URLSearchParams(Object.entries({ fa: fa0, ac: i0.allocine, mc: i0.metacritic, tm: i0.tmdb, imdb: i0.imdb, serie: 1, t: p.tituloOriginal || p.titulo, y: p.anio }).filter(([, v]) => v));
    const [imdb, otras] = await Promise.all([i0.imdb ? notaIMDb(i0.imdb).catch(() => null) : null, fetch(`${WEB_FILORA()}/api/notas?${q}`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}))]);
    const conIds = Object.fromEntries([["fa", fa0 || otras.faId], ["ac", i0.allocine], ["mc", i0.metacritic || otras.mcId], ["tm", i0.tmdb || otras.tmId], ["tt", i0.imdb]].filter(([, v]) => v).map(([k, v]) => [k, String(v)]));
    return { ...otras, ...(imdb ? { imdb } : {}), ids: conIds };
  }
  if (!STATIC && (i0.imdb || fa0)) {
    try {
      const k = i0.imdb || "fa:" + fa0;
      const u = i0.imdb ? `/api/notasweb?sin=1&tt=${i0.imdb}` : `/api/notasweb?sin=1&fa=${encodeURIComponent(JSON.stringify([{ fa: String(fa0), t: p.titulo, o: p.tituloOriginal || p.original || "", y: p.anio || null }]))}`;
      const r = await fetch(u, { signal: AbortSignal.timeout(25000) }).then((x) => (x.ok ? x.json() : {}));
      const n = r && r[k];
      if (n && WEBS6.filter((w) => w !== "imdb" && n[w]).length >= 2) return n;
    } catch (e) { /* sigue con la consulta normal */ }
  }
  const ids = await idsQueFaltan(p);
  const q = new URLSearchParams(Object.entries({ fa: ids.filmaffinity || p.fa, lb: ids.letterboxd, ac: ids.allocine, mc: ids.metacritic, tm: ids.tmdb, imdb: ids.tmdb ? null : ids.imdb }).filter(([, v]) => v)); // sin id de TMDb, el PC lo busca por el de IMDb
  const [imdb, otras] = await Promise.all([
    ids.imdb ? notaIMDb(ids.imdb).catch(() => null) : null,
    [...q].length ? fetch(`${WEB_FILORA()}/api/notas?${q}`).then((r) => (r.ok ? r.json() : {})).catch(() => ({})) : {},
  ]);
  const conIds = Object.fromEntries([["fa", ids.filmaffinity || p.fa], ["lb", ids.letterboxd], ["ac", ids.allocine], ["mc", ids.metacritic], ["tm", ids.tmdb || otras.tmId], ["tt", ids.imdb]].filter(([, v]) => v).map(([k, v]) => [k, String(v)]));
  return { ...otras, ...(imdb ? { imdb } : {}), ...(Object.keys(conIds).length ? { ids: conIds } : {}) }; // con sus fichas: así se sabe por qué falta una nota
}
// lo guardado si está al día; si no, lo renueva (para quien necesita esperar, como la página)
async function notasAlDia(p) {
  const n = notasYa(p);
  if (!notasViejas(n)) return n;
  try { return await notasDe(p); } catch (e) { return n; }
}
const votos = (n) => (n == null ? "" : n >= 1e6 ? `${fmt1(n / 1e6)} M votos` : n >= 1e3 ? `${fmtInt(n / 1e3)} mil votos` : `${fmtInt(n)} votos`);
// al pasar el ratón: cada nota también sobre 10 (Letterboxd y SensaCine puntúan sobre 5, Metacritic sobre 100)
function tipNota(web, n) {
  const s10 = (v) => `${fmt1(v)} sobre 10`;
  if (web === "FilmAffinity" && n.fa) return `FilmAffinity: ${s10(n.fa.v)}${n.fa.n ? ` · ${votos(n.fa.n)}` : ""}`;
  if (web === "IMDb" && n.imdb) return `IMDb: ${s10(n.imdb.v)}${n.imdb.n ? ` · ${votos(n.imdb.n)}` : ""}`;
  if (web === "Letterboxd" && n.lb) return `Letterboxd: ${fmt2(n.lb.v)} sobre 5 = ${s10(n.lb.v * 2)}${n.lb.n ? ` · ${votos(n.lb.n)}` : ""}`;
  if (web === "SensaCine" && n.sc) {
    const pr = n.sc.prensa, us = n.sc.usuarios, L = [pr, us].filter((x) => x != null);
    return `SensaCine: ${pr != null ? `prensa ${fmt1(pr)}/5 = ${fmt1(pr * 2)}` : ""}${pr != null && us != null ? " · " : ""}${us != null ? `usuarios ${fmt1(us)}/5 = ${fmt1(us * 2)}` : ""}${L.length > 1 ? ` · cuenta ${s10(mean(L) * 2)}` : " sobre 10"}`;
  }
  if (web === "Metacritic" && n.mc) return `Metacritic: ${n.mc.v} sobre 100 = ${s10(n.mc.v / 10)}${n.mc.n ? ` · ${n.mc.n} críticas` : ""}`;
  if (web === "TMDb") return tmVale(n.tm) ? `TMDb: ${s10(n.tm.v)} · ${votos(n.tm.n)}` : n.sinTmdb ? "TMDb: falta la clave gratuita de TMDb (Ajustes › TMDb)" : n.tm && n.tm.v != null ? `TMDb: ${s10(n.tm.v)}, con solo ${votos(n.tm.n)} (no cuenta hasta 20)` : "TMDb: sin nota de esta película (si no sale en ninguna, falta la clave gratuita en Ajustes) · clic para buscarla";
  if (web === "Metacritic") return n.futura ? "Metacritic: aún sin Metascore (no se ha estrenado)" : n.mcTbd ? "Metacritic: aún sin Metascore (lo da con al menos 4 críticas de EE. UU.) · clic para verla en Metacritic" : n.mcId ? "Metacritic: no respondió; se vuelve a pedir en unas horas · clic para verla en Metacritic" : "Metacritic no tiene esta película (pasa con mucho cine español y europeo que no se estrena en EE. UU.) · clic para buscarla";
  if (web === "FilmAffinity") return n.futura ? "FilmAffinity: aún sin nota (no se ha estrenado)" : n.faId ? "FilmAffinity: sin nota todavía (pocos votos, o no respondió y se vuelve a pedir en unas horas) · clic para ver su ficha" : "FilmAffinity: no hemos encontrado su ficha · clic para buscarla";
  return `${web}: sin nota de esta película · clic para buscarla`;
}
function notasHTML(p, n) {
  const L = Object.fromEntries(extLinks(p).map((l) => [l.n, l]));
  const t = (web, nota, escala, pie) => {
    const l = L[web];
    return `<a class="nota-ext" href="${esc(l.u)}" target="_blank" rel="noopener" data-tip="${esc(tipNota(web, n))}">${logoWeb(l.l, l.c)}
      <span class="nv"><b>${nota}</b>${escala ? `<small>/${escala}</small>` : ""}</span><span class="np">${pie}</span></a>`;
  };
  const tiles = [];
  if (n.imdb) tiles.push(t("IMDb", fmt1(n.imdb.v), 10, votos(n.imdb.n)));
  if (n.fa) tiles.push(t("FilmAffinity", fmt1(n.fa.v), 10, votos(n.fa.n)));
  if (n.lb) tiles.push(t("Letterboxd", n.lb.v.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), 5, votos(n.lb.n)));
  if (n.sc) tiles.push(t("SensaCine", fmt1(n.sc.prensa ?? n.sc.usuarios), 5, n.sc.prensa != null ? `Prensa${n.sc.usuarios != null ? ` · usuarios ${fmt1(n.sc.usuarios)}` : ""}` : "Usuarios"));
  if (n.mc && n.mc.v != null) tiles.push(t("Metacritic", String(n.mc.v), 100, n.mc.n ? `${n.mc.n} críticas` : "Crítica"));
  if (tmVale(n.tm)) tiles.push(t("TMDb", fmt1(n.tm.v), 10, votos(n.tm.n)));
  if (!tiles.length) return "";
  const m = p.nota == null ? mediaWebs(n) : null; // aún no la has visto: su nota es la media de las webs
  return `<div class="sub">Notas en otras webs</div>${m ? `<div class="media-webs">${scoreBadge(m.v, "lg")}<div><div class="lbl">Nota de las webs</div><div class="dim">Media de ${m.n} ${m.n === 1 ? "web" : "webs"} sobre 10. Cuando la veas y le pongas tu nota, la nota final será mitad tuya y mitad de las webs.</div></div></div>` : ""}<div class="notas-ext">${tiles.join("")}</div>`;
}

// ---------------------------------------------------------------- premios (Wikidata)
const FAMILIAS = [
  ["oscar", "Óscar", /óscar|oscar|academy award/],
  ["goya", "Goya", /\bgoya\b/],
  ["globo", "Globo de Oro", /globo de oro|golden globe/],
  ["bafta", "BAFTA", /bafta|british academy film/],
  ["cannes", "Cannes", /cannes|palma de oro|palme d.or/],
  ["venecia", "Venecia", /venecia|venice|le[oó]n de oro|golden lion|copa volpi/],
  ["berlin", "Berlín", /berl[ií]n|oso de (oro|plata)|(golden|silver) bear/],
  ["sansebastian", "San Sebastián", /san sebasti[aá]n|concha de oro/],
  ["feroz", "Feroz", /\bferoz\b/],
  ["emmy", "Emmy", /\bemmy\b/],
  ["cesar", "César", /\bc[ée]sar\b/],
  ["europeo", "Cine Europeo", /cine europeo|european film award/],
  ["critics", "Critics' Choice", /critics.? choice|cr[ií]tica cinematogr[aá]fica/],
  ["sag", "Sindicato de Actores", /screen actors guild|sindicato de actores/],
  ["annie", "Annie", /\bannie\b/],
];
// Premios que no cuentan nada: los de broma (Razzie), los que vota el público de una revista o una cadena juvenil
// (MTV, Kids' Choice, Teen Choice, People's Choice…). Fuera en todas partes.
const PREMIOS_BASURA = /razzie|golden raspberr|frambuesa|\b(peor|peores|worst)\b|kids.? choice|teen choice|\bmtv\b|people.?s choice|nickelodeon|golden schmoes|stinkers|young artist|blockbuster entertainment|hasty pudding|bravo otto|golden apple|harvard lampoon|yoga award|choice movie|favorite movie|actor favorito|actriz favorita|película favorita|irish film and television audience/i;
// Además de FAMILIAS, los premios serios que sí cuentan: festivales, sindicatos de Hollywood, la crítica de referencia,
// las academias de otros países y los grandes del teatro y la música. Todo lo demás (Saturn, Satellite, Empire, asociaciones
// de críticos de cada ciudad, festivales pequeños…) se enseña aparte como «Otros premios» y no suma.
const PRESTIGIO = [
  ["p_sundance", "Sundance", /sundance/],
  ["p_locarno", "Locarno", /locarno|leopardo de oro|pardo d.oro|golden leopard/],
  ["p_karlovy", "Karlovy Vary", /karlovy/],
  ["p_toronto", "Toronto", /toronto international film festival|festival (internacional )?de (cine de )?toronto|\btiff\b/],
  ["p_rotterdam", "Róterdam", /r[oó]t?terdam|tiger award/],
  ["p_malaga", "Málaga", /festival de m[aá]laga|biznaga/],
  ["p_sitges", "Sitges", /sitges/],
  ["p_seminci", "Seminci", /seminci|espiga de oro/],
  ["p_annecy", "Annecy", /annecy/],
  ["p_dga", "Sindicato de Directores", /directors guild|sindicato de directores/],
  ["p_pga", "Sindicato de Productores", /producers guild|sindicato de productores/],
  ["p_wga", "Sindicato de Guionistas", /writers guild|sindicato de guionistas/],
  ["p_oficios", "Sindicatos de oficios", /american society of cinematographers|american cinema editors|\beddie award|art directors guild|costume designers guild|visual effects society|cinema audio society|golden reel|motion picture sound editors|make-?up artists and hair stylists guild/],
  ["p_nbr", "National Board of Review", /national board of review/],
  ["p_nyfcc", "Críticos de Nueva York", /new york film critics circle|cr[ií]ticos de (cine de )?nueva york/],
  ["p_lafca", "Críticos de Los Ángeles", /los angeles film critics|cr[ií]ticos de (cine de )?los [aá]ngeles/],
  ["p_nsfc", "National Society of Film Critics", /national society of film critics/],
  ["p_london", "Críticos de Londres", /london film critics|cr[ií]ticos de (cine de )?londres/],
  ["p_spirit", "Independent Spirit", /independent spirit|esp[ií]ritu independiente/],
  ["p_gotham", "Gotham", /gotham/],
  ["p_bifa", "Cine independiente británico", /british independent film/],
  ["p_cec", "Círculo de Escritores Cinematográficos", /escritores cinematogr|medallas? del cec/],
  ["p_fotogramas", "Fotogramas de Plata", /fotogramas de plata/],
  ["p_forque", "Forqué", /forqu[eé]/],
  ["p_platino", "Platino", /premios? platino|platino award/],
  ["p_gaudi", "Gaudí", /gaud[ií]/],
  ["p_union", "Unión de Actores", /uni[oó]n de actores/],
  ["p_nastro", "Nastro d'Argento", /nastro d.argento|cinta de plata/],
  ["p_david", "David di Donatello", /donatello/],
  ["p_lola", "Cine alemán (Lola)", /deutscher filmpreis|german film award|premio del cine alem/],
  ["p_ariel", "Ariel", /premios? ariel|ariel award/],
  ["p_japon", "Academia de Japón", /japan academy|academia (de cine )?(de )?jap[oó]n|academia japonesa/],
  ["p_hk", "Hong Kong Film Awards", /hong kong film award/],
  ["p_horse", "Caballo de Oro", /golden horse|caballo de oro/],
  ["p_dragon", "Dragón Azul", /blue dragon|drag[oó]n azul/],
  ["p_bell", "Grand Bell", /grand bell/],
  ["p_magritte", "Magritte", /magritte/],
  ["p_guldbagge", "Guldbagge", /guldbagge/],
  ["p_nordicos", "Academias nórdicas", /^(premios? )?(robert|bodil|amanda|jussi)( award| prize|\b(?! altman))/],
  ["p_nika", "Nika", /nika award|premios? nika/],
  ["p_lumieres", "Lumières", /lumi[eè]res? award|premios? lumi[eè]re/],
  ["p_aacta", "Academia australiana", /aacta|australian film institute|academia australiana/],
  ["p_canada", "Cine canadiense", /canadian screen|genie award|premios? genie/],
  ["p_asia", "Asian Film Awards", /asian film award/],
  ["p_checo", "León Checo", /czech lion|le[oó]n checo/],
  ["p_sur", "Sur", /premios? sur\b/],
  ["p_fenix", "Fénix", /premios? f[eé]nix/],
  ["p_condor", "Cóndor de Plata", /c[oó]ndor de plata|silver condor/],
  ["p_tony", "Tony", /tony award|premios? tony\b(?! leblanc)/],
  ["p_olivier", "Laurence Olivier", /laurence olivier|olivier award/],
  ["p_max", "Premios Max", /premios? max\b/],
  ["p_grammy", "Grammy", /grammy/],
  ["p_pulitzer", "Pulitzer", /pulitzer/],
  ["p_nobel", "Nobel", /\bnobel\b/],
];
const NOMBRE_PREMIO = Object.fromEntries([...FAMILIAS, ...PRESTIGIO].map(([f, n]) => [f, n]));
// clase de un premio por su nombre: "basura" (no se enseña), su certamen (FAMILIAS o PRESTIGIO) o "menor" (se ve, no suma)
function clasePremio(nombre) {
  const n = String(nombre || "").toLowerCase();
  if (PREMIOS_BASURA.test(n) && !/toronto|\btiff\b/.test(n)) return "basura";
  const f = FAMILIAS.find(([, , rx]) => rx.test(n)) || PRESTIGIO.find(([, , rx]) => rx.test(n));
  return f ? f[0] : "menor";
}
const cuentaPremio = (x) => x.f !== "menor" && x.f !== "honor";
const ICONOS_PREMIO = {
  oscar: '<circle cx="12" cy="4.4" r="1.9"/><path d="M10.4 7h3.2l-.4 3.6.9 1-1 5.4h-2.2l-1-5.4.9-1z"/><path d="M8.5 20.5h7M9.5 18h5"/>',
  goya: '<circle cx="12" cy="7" r="3.2"/><path d="M7 19.5c0-4 2.2-6.4 5-6.4s5 2.4 5 6.4"/><path d="M6 20.5h12"/>',
  globo: '<circle cx="12" cy="9.5" r="6"/><path d="M6 9.5h12M12 3.5c2.2 2 2.2 10 0 12M12 3.5c-2.2 2-2.2 10 0 12"/><path d="M12 15.5v3M8.5 20.5h7"/>',
  bafta: '<path d="M5 4.5c4.5 2 9.5 2 14 0v6.5c0 4.3-3.1 8.5-7 8.5s-7-4.2-7-8.5z"/><path d="M8.5 10h2.2M13.3 10h2.2M9.5 14.5c1.6 1.1 3.4 1.1 5 0"/>',
  cannes: '<path d="M12 21V10"/><path d="M12 10C9.5 6.5 6 6 3.5 7c3 .2 6 1.3 8.5 3zM12 10c2.5-3.5 6-4 8.5-3-3 .2-6 1.3-8.5 3zM12 10c-.6-3-2.4-5.3-5.5-6.5 2.2 1.9 4 4 5.5 6.5zM12 10c.6-3 2.4-5.3 5.5-6.5-2.2 1.9-4 4-5.5 6.5z"/>',
  laurel: '<path d="M8 20C4 17 3 11 6 6M16 20c4-3 5-9 2-14"/><path d="M6.6 15.6l-2.3.4M5.6 11.6l-2.2-.6M6.2 8 4.6 6.4M17.4 15.6l2.3.4M18.4 11.6l2.2-.6M17.8 8l1.6-1.6"/><path d="M9.5 20.5h5"/>',
};
const iconoPremio = (f) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONOS_PREMIO[f] || ICONOS_PREMIO.laurel}</svg>`;

async function premiosDe(p) {
  const q = (p.ids || {}).wikidata;
  if (!/^Q\d+$/.test(q || "")) return null;
  const hit = cacheLeer("premios3." + q, 30);
  if (hit) return hit;
  const sparql = `SELECT ?premio ?premioLabel ?fecha ?tipo WHERE {
    { wd:${q} p:P166 ?s . ?s ps:P166 ?premio . BIND("g" AS ?tipo) } UNION { wd:${q} p:P1411 ?s . ?s ps:P1411 ?premio . BIND("n" AS ?tipo) }
    OPTIONAL { ?s pq:P585 ?fecha }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en". } }`;
  const filas = await sparqlWD(sparql);
  const lista = [];
  const visto = new Set();
  for (const b of filas) {
    const nombre = b.premioLabel.value;
    if (/^Q\d+$/.test(nombre)) continue;
    const fam = FAMILIAS.find(([, , rx]) => rx.test(nombre.toLowerCase()));
    if (!fam || clasePremio(nombre) === "basura") continue;
    const anio = b.fecha ? +b.fecha.value.slice(0, 4) : null;
    const k = `${b.premio.value}|${anio}|${b.tipo.value}`;
    if (visto.has(k)) continue;
    visto.add(k);
    lista.push({ f: fam[0], n: nombre, a: anio, g: b.tipo.value === "g" });
  }
  cacheGuardar("premios3." + q, lista);
  return lista;
}
// Premios, compactos: por certamen, su estatuilla, el nombre, cuántos ganó y de cuántas candidaturas
function premiosHTML(lista) {
  if (!lista || !lista.length) return "";
  const grupos = FAMILIAS.map(([f, nombre]) => {
    const L = lista.filter((x) => x.f === f);
    if (!L.length) return null;
    return { f, nombre, g: new Set(L.filter((x) => x.g).map((x) => x.n)).size, n: new Set(L.map((x) => x.n)).size };
  }).filter(Boolean).sort((a, b) => b.g - a.g || b.n - a.n);
  if (!grupos.length) return "";
  const g0 = grupos[0], resto = grupos.length - 1;
  const res = `${g0.nombre}: ${g0.g ? `${g0.g} ${g0.g === 1 ? "ganado" : "ganados"} de ${g0.n}` : `${g0.n} ${g0.n === 1 ? "candidatura" : "candidaturas"}`}${resto ? ` · y ${resto} ${resto === 1 ? "certamen" : "certámenes"} más` : ""}`;
  return `<div class="sub">Premios</div><div class="premios2" data-res="${esc(res)}">${grupos.map((g) => `<div class="pr2 ${g.g ? "gana" : ""}" title="${g.g ? `${g.g} ${g.g === 1 ? "ganado" : "ganados"} de ${g.n} ${g.n === 1 ? "candidatura" : "candidaturas"}` : `${g.n} ${g.n === 1 ? "candidatura" : "candidaturas"}`}">
    <span class="pi">${estatuilla(g.f)}</span><span class="pr2-t"><b>${g.nombre}</b><small>${g.g ? `${g.g} ${g.g === 1 ? "ganado" : "ganados"} · ` : ""}${g.n} ${g.n === 1 ? "nominación" : "nominaciones"}</small></span></div>`).join("")}</div>`;
}

// Rellena la ficha abierta: las notas de las webs salen AL MOMENTO de lo guardado (notasYa) y solo si están viejas o
// incompletas se renuevan por detrás; los premios se pintan en cuanto llegan.
async function cargarExtras(p) {
  const box = document.getElementById("fExtras"), nb = document.getElementById("fNotas");
  if (!box && !nb) return;
  let n = p.futura ? null : notasYa(p), pr = null, listos = 0, hecho = false;
  const hay = (x) => x && WEBS6.some((w) => x[w]);
  const vivo = (el) => el && document.body.contains(el) && !(p.id && typeof fichaAbierta === "function" && !fichaAbierta(p.id));
  const renovar = !p.futura && notasViejas(n);
  const pinta = () => {
    if (vivo(nb)) {
      // las 6 webs (con «—» las que no tienen nota) en cuanto haya algo o la consulta haya terminado
      const h = n && (hay(n) || !renovar || hecho) ? notasCompactasHTML(p, n) : renovar ? nb.innerHTML : "";
      nb.innerHTML = h; nb.hidden = !h;
      if (hay(n) && typeof pintaNotaWebs === "function") pintaNotaWebs(p, n);
    }
    if (vivo(box)) {
      const h = (nb ? "" : hay(n) ? notasHTML(p, n) : "") + premiosHTML(pr);
      box.innerHTML = h; box.classList.toggle("vacio", !h);
    }
  };
  pinta();
  await Promise.all([
    renovar ? notasDe(p).catch(() => n).then((x) => { n = x || n; hecho = true; listos++; pinta(); }) : Promise.resolve(listos++),
    premiosDe(p).catch(() => null).then((x) => { pr = x; listos++; pinta(); }),
  ]);
}

// ---------------------------------------------------------------- importar desde otras webs
function leerCSV(texto) {
  const filas = [];
  let fila = [], campo = "", comillas = false;
  texto = texto.replace(/^﻿/, "");
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; } else if (c === '"') comillas = false; else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === "," || c === ";" && !texto.slice(0, 2000).includes(",")) { fila.push(campo); campo = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && texto[i + 1] === "\n") i++; fila.push(campo); filas.push(fila); fila = []; campo = ""; }
    else campo += c;
  }
  if (campo || fila.length) { fila.push(campo); filas.push(fila); }
  const cab = (filas.shift() || []).map((h) => h.trim());
  return filas.filter((f) => f.some((x) => x.trim())).map((f) => Object.fromEntries(cab.map((h, i) => [h, (f[i] || "").trim()])));
}
const col = (o, ...nombres) => { for (const n of nombres) for (const k of Object.keys(o)) if (k.toLowerCase() === n.toLowerCase() && o[k]) return o[k]; return ""; };
const generosDesde = (txt) => {
  const out = [];
  for (const g of String(txt || "").toLowerCase().split(/[,|/]/)) for (const [rx, n] of WD_GEN) if (rx.test(g.trim()) && !out.includes(n)) out.push(n);
  return out.slice(0, 3);
};

async function cargarJSZip() {
  if (window.JSZip) return window.JSZip;
  await new Promise((ok, mal) => {
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js";
    s.onload = ok; s.onerror = () => mal(new Error("No se ha podido abrir el .zip (sin conexión)"));
    document.head.appendChild(s);
  });
  return window.JSZip;
}

// Letterboxd: el .zip de «Export your data» (o sus .csv sueltos)
async function leerLetterboxd(archivos) {
  const csv = {};
  for (const f of archivos) {
    if (/\.zip$/i.test(f.name)) {
      const zip = await (await cargarJSZip()).loadAsync(f);
      for (const [nombre, e] of Object.entries(zip.files)) if (!e.dir && /\.csv$/i.test(nombre) && !nombre.includes("/")) csv[nombre.toLowerCase()] = await e.async("string");
    } else csv[f.name.toLowerCase()] = await f.text();
  }
  const k = (n, a) => `${norm(n)}|${a || ""}`;
  const pelis = new Map();
  const toma = (r) => {
    const n = col(r, "Name"), a = +col(r, "Year") || null;
    if (!n) return null;
    if (!pelis.has(k(n, a))) pelis.set(k(n, a), { titulo: n, tituloOriginal: n, anio: a, nota: null, origen: "letterboxd" });
    return pelis.get(k(n, a));
  };
  for (const r of leerCSV(csv["watched.csv"] || "")) toma(r);
  for (const r of leerCSV(csv["ratings.csv"] || "")) { const p = toma(r); const v = parseFloat(col(r, "Rating")); if (p && v) p.nota = Math.round(v * 2 * 10) / 10; }
  for (const r of leerCSV(csv["diary.csv"] || "")) {
    const p = toma(r); if (!p) continue;
    const d = col(r, "Watched Date") || col(r, "Date");
    if (d && (!p.fechaVisto || d > p.fechaVisto)) p.fechaVisto = d;
    const v = parseFloat(col(r, "Rating")); if (v && p.nota == null) p.nota = v * 2;
  }
  for (const r of leerCSV(csv["reviews.csv"] || "")) { const p = toma(r); const t = col(r, "Review"); if (p && t) p.resena = t.slice(0, 4000); }
  const pendientes = leerCSV(csv["watchlist.csv"] || "").map((r) => ({ titulo: col(r, "Name"), anio: +col(r, "Year") || null, motivo: "De tu lista de Letterboxd" })).filter((w) => w.titulo);
  if (!pelis.size && !pendientes.length) throw new Error("No encuentro películas: sube el .zip que descarga Letterboxd en Settings → Data → Export your data");
  return { peliculas: [...pelis.values()], series: [], pendientes };
}

// IMDb: «Your ratings» (o la lista de seguimiento) exportada en .csv
async function leerIMDb(archivos) {
  const out = { peliculas: [], series: [], pendientes: [] };
  for (const f of archivos) {
    const filas = leerCSV(await f.text());
    if (!filas.length || !col(filas[0], "Const")) throw new Error("Ese archivo no parece una exportación de IMDb (falta la columna Const)");
    const conNota = filas.some((r) => col(r, "Your Rating"));
    for (const r of filas) {
      const tipo = col(r, "Title Type").toLowerCase();
      const base = { titulo: col(r, "Title"), tituloOriginal: col(r, "Original Title") || col(r, "Title"), anio: +col(r, "Year") || null, ids: { imdb: col(r, "Const") } };
      if (!base.titulo || /episode|episodio|video game/.test(tipo)) continue;
      if (!conNota) { out.pendientes.push({ titulo: base.titulo, anio: base.anio, motivo: "De tu lista de IMDb" }); continue; }
      const nota = +col(r, "Your Rating") || null;
      if (/series|serie/.test(tipo)) out.series.push({ titulo: base.titulo, anios: base.anio ? String(base.anio) : "", nota, tipo: "Serie", ids: base.ids, resena: "" });
      else out.peliculas.push({ ...base, nota, duracion: +col(r, "Runtime (mins)") || null, director: col(r, "Directors").split(",").slice(0, 3).map((x) => x.trim()).join(" / "),
        generos: generosDesde(col(r, "Genres")), fechaVisto: col(r, "Date Rated") || null, origen: "imdb" });
    }
  }
  return out;
}

// Cualquier otra web: un .csv con título, año y nota (de 0 a 10, o de 0 a 5 si todas lo son)
async function leerCSVGenerico(archivos) {
  const filas = (await Promise.all(archivos.map((f) => f.text()))).flatMap(leerCSV);
  const pelis = filas.map((r) => ({ titulo: col(r, "titulo", "título", "title", "name", "nombre"), anio: +col(r, "año", "anio", "year") || null,
    nota: parseFloat(String(col(r, "nota", "rating", "puntuación", "puntuacion", "your rating", "score")).replace(",", ".")) || null, origen: "csv" })).filter((p) => p.titulo);
  if (!pelis.length) throw new Error("No encuentro películas: el .csv necesita al menos una columna «título»");
  if (pelis.every((p) => p.nota == null || p.nota <= 5)) for (const p of pelis) if (p.nota != null) p.nota *= 2;
  return { peliculas: pelis, series: [], pendientes: [] };
}

// Completa carátula, director, país, géneros e ids con Wikidata y Wikipedia.
async function completarLote(pelis, avance) {
  const conImdb = pelis.filter((p) => p.ids && p.ids.imdb);
  for (let i = 0; i < conImdb.length; i += 60) {
    const trozo = conImdb.slice(i, i + 60);
    const sparql = `SELECT ?imdb ?item ?enwiki ?fa ?rt ?lb ?tmdb ?ac ?mc ?dur ?pais ?paisLabel (GROUP_CONCAT(DISTINCT ?genLabel; separator="|") AS ?gens) WHERE {
      VALUES ?imdb { ${trozo.map((p) => `"${p.ids.imdb}"`).join(" ")} } ?item wdt:P345 ?imdb .
      OPTIONAL { ?enwiki schema:about ?item; schema:isPartOf <https://en.wikipedia.org/> }
      OPTIONAL { ?item wdt:P480 ?fa } OPTIONAL { ?item wdt:P1258 ?rt } OPTIONAL { ?item wdt:P6127 ?lb } OPTIONAL { ?item wdt:P4947 ?tmdb } OPTIONAL { ?item wdt:P1265 ?ac } OPTIONAL { ?item wdt:P1712 ?mc }
      OPTIONAL { ?item wdt:P2047 ?dur } OPTIONAL { ?item wdt:P495 ?pais . ?pais rdfs:label ?paisLabel FILTER(lang(?paisLabel)="es") }
      OPTIONAL { ?item wdt:P136 ?g . ?g rdfs:label ?genLabel FILTER(lang(?genLabel) IN ("es","en")) }
    } GROUP BY ?imdb ?item ?enwiki ?fa ?rt ?lb ?tmdb ?ac ?mc ?dur ?pais ?paisLabel`;
    try {
      const r = await wmFetch("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(sparql));
      const filas = (await r.json()).results.bindings;
      const porImdb = {};
      for (const b of filas) if (!porImdb[b.imdb.value]) porImdb[b.imdb.value] = b;
      const wiki = {};
      for (const p of trozo) {
        const b = porImdb[p.ids.imdb];
        if (!b) continue;
        const v = (x) => b[x] && b[x].value;
        Object.assign(p.ids, Object.fromEntries(Object.entries({ wikidata: v("item")?.split("/").pop(), filmaffinity: v("fa"), rt: v("rt"), letterboxd: v("lb"), tmdb: v("tmdb"), allocine: v("ac"), metacritic: v("mc") }).filter(([, x]) => x)));
        if (!p.pais && v("paisLabel")) p.pais = v("paisLabel");
        if (!p.duracion && v("dur")) p.duracion = Math.round(+v("dur"));
        if (!(p.generos || []).length && v("gens")) p.generos = generosDesde(v("gens").replace(/\|/g, ","));
        if (v("enwiki")) wiki[decodeURIComponent(v("enwiki").split("/wiki/")[1]).replace(/_/g, " ")] = p;
      }
      const titulos = Object.keys(wiki);
      for (let j = 0; j < titulos.length; j += 50) {
        const d = await wdApi({ action: "query", titles: titulos.slice(j, j + 50).join("|"), prop: "pageimages", piprop: "thumbnail", pithumbsize: "342", pilicense: "any", redirects: "1" }, "en.wikipedia.org");
        const q2 = d.query || {};
        const atras = Object.fromEntries([...(q2.redirects || []), ...(q2.normalized || [])].map((x) => [x.to, x.from]));
        for (const pg of Object.values(q2.pages || {})) {
          const p = wiki[pg.title] || wiki[atras[pg.title]] || wiki[atras[atras[pg.title]]];
          if (p && pg.thumbnail && !p.poster) p.poster = pg.thumbnail.source.split("?")[0];
        }
      }
    } catch (e) { /* Wikidata ocupado: se quedan con lo que traían */ }
    avance(Math.min(i + 60, conImdb.length), pelis.length);
  }
  // sin id de IMDb (Letterboxd, CSV): búsqueda por título, de 4 en 4
  const resto = pelis.filter((p) => !(p.ids && p.ids.wikidata));
  let hechas = conImdb.length;
  const cola = [...resto];
  await Promise.all([0, 1, 2, 3].map(async () => {
    for (let p = cola.shift(); p; p = cola.shift()) {
      try {
        const res = await wikiBuscar(p.tituloOriginal || p.titulo);
        const m = res.find((r) => !p.anio || !r.anio || Math.abs(r.anio - p.anio) <= 1);
        if (m) {
          p.ids = { ...(p.ids || {}), ...m.ids };
          for (const k of ["director", "pais", "duracion", "poster"]) if (!p[k] && m[k]) p[k] = m[k];
          if (m.titulo) p.titulo = m.titulo;
          if (!(p.generos || []).length) p.generos = m.generos;
        }
      } catch (e) { /* se queda como está */ }
      avance(++hechas, pelis.length);
    }
  }));
}

const idCliente = (pre) => { const d = new Date().toISOString().replace(/\D/g, "").slice(0, 14); return `${pre}${d}${String(Math.floor(Math.random() * 1e6)).padStart(6, "0")}`; };

function openImportar() {
  if (ro()) return openLogin("crear");
  const fuente = (id, logo, color, nombre, pasos, accept) => `<div class="imp-fuente">
      <div class="imp-cab">${logoWeb(logo, color)}<b>${nombre}</b></div>
      <p class="muted">${pasos}</p>
      ${accept ? `<label class="btn" style="cursor:pointer">${icon("upload")}Elegir archivo<input type="file" data-imp="${id}" accept="${accept}" multiple hidden></label>` : ""}</div>`;
  modal(`<div class="sheet-body"><div class="eyebrow">Importar</div><h2 class="h2" style="margin:6px 0 8px">Trae tus películas de otras webs</h2>
    <p class="muted" style="margin:0 0 18px">Ninguna de estas webs deja conectar tu cuenta directamente, pero casi todas te dejan descargar tus notas en un archivo. Súbelo aquí y Filora añade lo que te falte (sin duplicar) y le pone carátula y datos.</p>
    <div id="impPaso">
    ${fuente("lb", "LB", "#202830", "Letterboxd", "En letterboxd.com: tu perfil → <b>Settings</b> → <b>Data</b> → <b>Export your data</b>. Sube el <b>.zip</b> tal cual: trae tus notas (de 5 estrellas pasan a 10), reseñas, fechas y tu watchlist como pendientes.", ".zip,.csv")}
    ${fuente("imdb", "IMDb", "#c9a200", "IMDb", "En imdb.com: tu perfil → <b>Your ratings</b> → menú <b>⋯</b> → <b>Export</b>. Recibirás un <b>.csv</b> (desde la sección de exportaciones de tu cuenta). Las series van a Series y tu watchlist, exportada igual, a Pendientes.", ".csv")}
    ${fuente("csv", "CSV", "#4b4573", "Otra web u hoja de cálculo", "Un <b>.csv</b> con columnas <b>título</b>, <b>año</b> y <b>nota</b> (de 0 a 10, o de 0 a 5).", ".csv")}
    ${fuente("", "FA", "#1d4d8c", "FilmAffinity", "FilmAffinity no permite descargar tus votaciones. Puedes copiarlas a una hoja de cálculo (título, año, nota), guardarla como .csv y subirla en la opción de arriba.", "")}
    ${fuente("", "RT", "#d8321f", "Rotten Tomatoes y SensaCine", "No guardan tus notas en un formato descargable, así que no se pueden importar.", "")}
    </div></div>`, "narrow");
  document.querySelectorAll("[data-imp]").forEach((inp) => (inp.onchange = () => importarArchivos(inp.dataset.imp, [...inp.files])));
}

async function importarArchivos(tipo, archivos) {
  const paso = $("#impPaso");
  const estado = (html) => (paso.innerHTML = html);
  try {
    estado(`<p class="muted">Leyendo el archivo…</p>`);
    const datos = await ({ lb: leerLetterboxd, imdb: leerIMDb, csv: leerCSVGenerico }[tipo])(archivos);
    // fuera lo que ya tienes
    const clave = (p) => `${norm(p.tituloOriginal || p.titulo)}|${p.anio || ""}`;
    const tengo = new Set(S.db.peliculas.flatMap((p) => [p.ids && p.ids.imdb, `${norm(p.titulo)}|${p.anio || ""}`, `${norm(p.tituloOriginal)}|${p.anio || ""}`]).filter(Boolean));
    const pelis = datos.peliculas.filter((p) => !(p.ids && tengo.has(p.ids.imdb)) && !tengo.has(clave(p)) && !tengo.has(`${norm(p.titulo)}|${p.anio || ""}`));
    const tengoS = new Set(S.db.series.flatMap((s) => [s.ids && s.ids.imdb, norm(s.titulo)]).filter(Boolean));
    const series = datos.series.filter((s) => !tengoS.has(s.ids && s.ids.imdb) && !tengoS.has(norm(s.titulo)));
    const tengoW = new Set([...S.db.pendientes, ...S.db.peliculas].map((w) => norm(w.titulo)));
    const pend = datos.pendientes.filter((w) => !tengoW.has(norm(w.titulo)));
    const ya = datos.peliculas.length - pelis.length;
    if (!pelis.length && !series.length && !pend.length) return estado(`<div class="empty" style="padding:24px 0"><div class="h2">Ya lo tienes todo</div>Las ${fmtInt(datos.peliculas.length)} películas del archivo ya estaban en tu colección.</div>`);
    estado(`<div class="imp-resumen"><div><b>${fmtInt(pelis.length)}</b> películas nuevas</div>${series.length ? `<div><b>${fmtInt(series.length)}</b> series</div>` : ""}${pend.length ? `<div><b>${fmtInt(pend.length)}</b> pendientes</div>` : ""}${ya ? `<div class="dim">${fmtInt(ya)} ya estaban</div>` : ""}</div>
      <button class="btn btn-primary" id="impOk" style="width:100%;justify-content:center">${icon("upload")}Importar</button>`);
    $("#impOk").onclick = async () => {
      estado(`<p class="muted" id="impMsg">Buscando carátulas y datos…</p><div class="imp-barra"><span id="impBar"></span></div>`);
      await completarLote(pelis, (n, t) => { const b = $("#impBar"); if (b) b.style.width = `${Math.round((n / Math.max(t, 1)) * 100)}%`; const m = $("#impMsg"); if (m) m.textContent = `Buscando carátulas y datos… ${n} de ${t}`; });
      $("#impMsg").textContent = "Guardando en tu colección…";
      const ahora = new Date().toISOString().slice(0, 19);
      const listo = (x, pre) => ({ ...x, id: idCliente(pre), mod: ahora, "añadido": ahora });
      const nuevo = { peliculas: pelis.map((p) => listo({ ids: {}, taquilla: {}, generos: [], ...p }, "p")), series: series.map((s) => listo(s, "s")), pendientes: pend.map((w) => listo(w, "w")) };
      if (STATIC) {
        for (let i = 0; i < Math.max(nuevo.peliculas.length, 1); i += 400) await api("sync", { method: "POST", body: { peliculas: nuevo.peliculas.slice(i, i + 400), series: i ? [] : nuevo.series, pendientes: i ? [] : nuevo.pendientes } });
      } else {
        for (const [col, L] of Object.entries(nuevo)) for (const x of L) { const { id, mod, ...resto } = x; await api(col, { method: "POST", body: resto }); }
      }
      await refreshDB();
      closeModal(); render();
      toast(`Importadas ${fmtInt(pelis.length)} películas${series.length ? `, ${fmtInt(series.length)} series` : ""}${pend.length ? ` y ${fmtInt(pend.length)} pendientes` : ""}`, "upload");
    };
  } catch (e) {
    estado(`<div class="empty" style="padding:20px 0"><div class="h2">No se ha podido importar</div>${esc(e.message || "Error al leer el archivo")}</div><button class="btn" onclick="openImportar()">Volver</button>`);
  }
}

// ---------------------------------------------------------------- nota de IMDb de tu colección (para predecir mejor)
// Una sola vez por película: descarga los trozos de datos de IMDb que hagan falta y lo guarda en tu cuenta.
async function completarNotasImdb() {
  if (!STATIC || ro() || completarNotasImdb.hecho) return;
  completarNotasImdb.hecho = true;
  const faltan = S.db.peliculas.filter((p) => !p.imdbNota && /^tt\d+$/.test((p.ids || {}).imdb || ""));
  if (!faltan.length) return;
  const datos = await notasImdbIds(faltan.map((p) => p.ids.imdb)).catch(() => ({}));
  const ahora = new Date().toISOString().slice(0, 19);
  const cambiadas = faltan.filter((p) => datos[p.ids.imdb]).map((p) => ({ ...p, imdbNota: datos[p.ids.imdb], mod: ahora }));
  if (!cambiadas.length) return;
  for (let i = 0; i < cambiadas.length; i += 400) await api("sync", { method: "POST", body: { peliculas: cambiadas.slice(i, i + 400), series: [], pendientes: [] } });
  await refreshDB();
  if (["inicio", "recomendaciones", "estadisticas", "gustos", "cartelera", "estrenos"].includes(route().name) && $("#modal").hidden) { render._keep = true; render(); }
}

// ---------------------------------------------------------------- notas de FilmAffinity, Letterboxd y SensaCine de tu colección
// Para la nota final. Poco a poco (FilmAffinity no deja ir deprisa) y guardando cada 20 películas.
const DIAS = (iso) => (iso ? (Date.now() - Date.parse(iso)) / 864e5 : 1e9);
function necesitaNotasWeb(p) {
  const i = p.ids || {}, w = p.notasWeb;
  if (!(i.filmaffinity || i.letterboxd || i.allocine || i.metacritic || i.tmdb)) return false;
  if (!w) return true;
  if (DIAS(w.t) > 60) return true;
  const falta = (i.filmaffinity && !w.fa) || (i.letterboxd && !w.lb) || (i.allocine && !w.sc) || (i.metacritic && !w.mc);
  return falta && DIAS(w.t) > 3;
}
async function notasWebDeWeb(p) {
  const i = p.ids || {};
  const q = new URLSearchParams(Object.entries({ fa: i.filmaffinity, lb: i.letterboxd, ac: i.allocine, mc: i.metacritic, tm: i.tmdb }).filter(([, v]) => v));
  const r = await fetch(`${WEB_FILORA()}/api/notas?${q}`);
  if (!r.ok) throw new Error(r.status);
  const n = await r.json();
  const w = { t: new Date().toISOString().slice(0, 10) };
  if (n.fa && n.fa.v != null) w.fa = [n.fa.v, n.fa.n];
  if (n.lb) w.lb = [n.lb.v, n.lb.n];
  if (n.sc) w.sc = n.sc;
  if (n.mc && n.mc.v != null) w.mc = [n.mc.v, n.mc.n];
  if (n.tm && n.tm.v != null) w.tm = [n.tm.v, n.tm.n];
  return w;
}
async function completarNotasWeb() {
  if (!STATIC || ro() || completarNotasWeb.activo) return;
  completarNotasWeb.activo = true;
  try {
    const cola = S.db.peliculas.filter(necesitaNotasWeb).map((p) => p.id);
    let lote = [];
    // se guarda la versión de AHORA de cada película (con lo que hayas cambiado mientras tanto) más sus notas
    const guardar = async () => {
      if (!lote.length) return;
      const ahora = new Date().toISOString().slice(0, 19);
      const items = lote.map((x) => { const i = S.db.peliculas.findIndex((y) => y.id === x.id); if (i < 0) return null;
        S.db.peliculas[i] = { ...S.db.peliculas[i], notasWeb: x.notasWeb, mod: ahora }; return S.db.peliculas[i]; }).filter(Boolean);
      lote = [];
      await api("sync", { method: "POST", body: { peliculas: items } });
      datosCambiados();
    };
    for (const id of cola) {
      if (ro()) break;
      const p = S.db.peliculas.find((x) => x.id === id);
      if (!p || !necesitaNotasWeb(p)) continue;
      try { lote.push({ id: p.id, notasWeb: { ...(p.notasWeb || {}), ...(await notasWebDeWeb(p)) } }); } catch (e) { /* esa película, otro día */ }
      if (lote.length >= 20) await guardar();
      await new Promise((r) => setTimeout(r, 1500));
    }
    await guardar();
  } finally { completarNotasWeb.activo = false; }
}
