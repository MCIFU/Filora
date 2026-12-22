/* ============================================================
   Filora · página de información de cualquier película (también las que no has visto)
   y filmografías rápidas para las páginas de persona. Datos de Wikidata y Wikipedia.
   ============================================================ */

// entidades de Wikidata por lotes de 50, varias peticiones a la vez y con caché en memoria
const CACHE_WD = new Map();
async function entidadesWD(ids, props = "labels|claims|sitelinks", sitefilter = "enwiki|eswiki") {
  const faltan = [...new Set(ids)].filter((q) => /^Q\d+$/.test(q) && !CACHE_WD.has(q + props));
  const lotes = [];
  for (let i = 0; i < faltan.length; i += 50) lotes.push(faltan.slice(i, i + 50));
  await Promise.all(lotes.map(async (L) => {
    try {
      const d = await wdApi({ action: "wbgetentities", ids: L.join("|"), props, languages: "es|en|mul", sitefilter });
      for (const [q, e] of Object.entries(d.entities || {})) CACHE_WD.set(q + props, e);
    } catch (e) { /* sin conexión */ }
  }));
  return Object.fromEntries([...new Set(ids)].map((q) => [q, CACHE_WD.get(q + props)]).filter(([, e]) => e));
}
// título en español o inglés; si Wikidata no lo tiene (pasa: «Érase una vez en… Hollywood» se quedó sin ellos), el de su artículo de Wikipedia
const etiqueta = (e) => { if (!e) return ""; const l = e.labels || {}, s = e.sitelinks || {};
  return (l.es || l.en || l.mul || {}).value || ((s.eswiki || s.enwiki || {}).title || "").replace(/\s*\((?:película|film|pel[íi]cula de \d{4}|\d{4} film)\)$/i, "") || (Object.values(l)[0] || {}).value || ""; };
const valores = (e, p) => (((e && e.claims) || {})[p] || []).filter((c) => c.rank !== "deprecated").map((c) => c.mainsnak.datavalue && c.mainsnak.datavalue.value).filter((v) => v != null);
const idsDe = (e, p) => valores(e, p).map((v) => v.id).filter(Boolean);
const anioDe = (e) => { const t = valores(e, "P577").map((v) => v.time).filter(Boolean).sort()[0]; const m = /[+-](\d{4})/.exec(t || ""); return m ? +m[1] : null; };
async function cartelesWiki(titulos) {
  const out = {}, L = [...new Set(titulos.filter(Boolean))];
  const lotes = [];
  for (let i = 0; i < L.length; i += 50) lotes.push(L.slice(i, i + 50));
  await Promise.all(lotes.map(async (T) => {
    try {
      const d = await wdApi({ action: "query", titles: T.join("|"), prop: "pageimages", piprop: "thumbnail", pithumbsize: "300", pilicense: "any", redirects: "1" }, "en.wikipedia.org");
      const qq = d.query || {}, atras = Object.fromEntries([...(qq.redirects || []), ...(qq.normalized || [])].map((r) => [r.to, r.from]));
      for (const pg of Object.values(qq.pages || {})) if (pg.thumbnail) out[atras[pg.title] || pg.title] = pg.thumbnail.source.split("?")[0];
    } catch (e) { /* sin carteles */ }
  }));
  return out;
}
const fotoCommons = (f, w = 300) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(f)}?width=${w}`;

// ---------------------------------------------------------------- filmografía rápida (con caché de 7 días)
// Una consulta mínima a Wikidata (sin etiquetas: es lo lento) y luego los datos en paralelo.
// todos los papeles de una persona en una película (Wikidata), en el orden en que se enseñan
const PAPELES_WD = [["P57", "Dirección"], ["P161", "Reparto"], ["P725", "Voz"], ["P58", "Guion"], ["P1877", "Obra original"], ["P162", "Producción"],
  ["P1431", "Producción ejecutiva"], ["P86", "Música"], ["P344", "Fotografía"], ["P1040", "Montaje"], ["P2554", "Diseño de producción"], ["P2515", "Vestuario"]];
// los que hacen «suya» una película (para las cuentas de la persona y la búsqueda por persona): no lo que solo produjo o musicó
const PAPELES_PROPIOS = new Set(["Dirección", "Reparto", "Voz", "Guion"]);
async function filmografiaRapida(q) {
  const k = "filmo5." + q; // filmo5: todos sus papeles (producción, música, voz…); filmo4 ya traía los proyectos
  const hit = cacheLeer(k, 7);
  if (hit) return hit;
  // 1) qué películas (consulta mínima: medio segundo)
  const filas = await sparqlWD(`SELECT ?f ?rol WHERE {
    VALUES (?prop ?rol) { ${PAPELES_WD.map(([p, r]) => `(wdt:${p} "${r}")`).join(" ")} }
    ?f ?prop wd:${q} }`);
  const roles = new Map();
  for (const b of filas) { const f = b.f.value.split("/").pop(); roles.set(f, [...new Set([...(roles.get(f) || []), b.rol.value])]); }
  const ids = [...roles.keys()];
  if (!ids.length) return [];
  // 2) año, IMDb, popularidad y si es película (por lotes de 150) · 3) títulos (en paralelo)
  const tipos = [...WD_FILM].map((x) => "wd:" + x).join(" ");
  const lotes = [];
  for (let i = 0; i < ids.length; i += 150) lotes.push(ids.slice(i, i + 150));
  const [datos, nombres] = await Promise.all([
    Promise.all(lotes.map((L) => sparqlWD(`SELECT ?f (MIN(?a) AS ?anio) (SAMPLE(?i) AS ?imdb) (SAMPLE(?sl) AS ?n) (SAMPLE(?ok) AS ?peli) WHERE { VALUES ?f { ${L.map((x) => "wd:" + x).join(" ")} }
      OPTIONAL { ?f wdt:P577 ?d BIND(YEAR(?d) AS ?a) } OPTIONAL { ?f wdt:P345 ?i } OPTIONAL { ?f wikibase:sitelinks ?sl }
      OPTIONAL { ?f wdt:P31 ?tipo . VALUES ?tipo { ${tipos} } BIND(1 AS ?ok) } } GROUP BY ?f`))).then((r) => r.flat()),
    entidadesWD(ids, "labels|sitelinks", "enwiki|eswiki"),
  ]);
  const L = [];
  for (const b of datos) {
    if (!b.peli) continue;
    const f = b.f.value.split("/").pop(), e = nombres[f], t = etiqueta(e);
    if (!t) continue;
    L.push({ q: f, t, anio: b.anio ? +b.anio.value : null, roles: roles.get(f), i: b.imdb ? b.imdb.value : null, sl: b.n ? +b.n.value : 0,
      w: (e.sitelinks && e.sitelinks.enwiki && e.sitelinks.enwiki.title) || null, es: (e.sitelinks && e.sitelinks.eswiki && e.sitelinks.eswiki.title) || null });
  }
  L.sort((a, b) => (b.anio || 0) - (a.anio || 0));
  cacheGuardar(k, L);
  return L;
}

// ---------------------------------------------------------------- película aún sin estrenar (FilmAffinity o IMDb)
const estrenoDe = (titulo, original, anio) => ((S.est && S.est.estrenos) || []).find((e) => [norm(e.titulo), norm(e.original)].some((x) => x && (x === norm(titulo) || x === norm(original))) && (!anio || Math.abs(+e.fecha.slice(0, 4) - anio) <= 1));
function paginaProxima(v, f, rapida = false, qs = null) {
  const fecha = f.fecha && f.fecha > todayISO() ? f.fecha : null;
  const estrenada = !fecha && ((f.enCines && f.enCines.length) || (f.fecha && f.fecha <= todayISO()) || (f.anio && f.anio < new Date().getFullYear()));
  const yaPend = S.db.pendientes.find((w) => norm(w.titulo) === norm(f.titulo) || (f.original && norm(w.tituloOriginal) === norm(f.original)));
  const reparto = Array.isArray(f.reparto) ? f.reparto.map((x) => x.n || x) : String(f.reparto || "").split(/,\s*/).filter(Boolean);
  const peli = { titulo: f.titulo, tituloOriginal: f.original || f.titulo, anio: f.anio || (fecha ? +fecha.slice(0, 4) : null), director: f.director || "", pais: f.pais || "", generos: f.generos || [], duracion: f.duracion || null, poster: f.poster || null, ids: f.ids || {} };
  const m = S.db.peliculas.length ? predict({ ...peli, reparto: reparto.join(", "), fecha: fecha || "", ...(f.faNota ? { faNota: f.faNota } : {}), ...(f.faCrit ? { faCrit: f.faCrit } : {}), ...(f.premios ? { premios: f.premios } : {}) }) : null; // con la nota y la crítica de FilmAffinity
  const dirsP = peli.director ? splitDir(peli.director).map((d) => `<a href="#/persona?n=${encodeURIComponent(d)}">${esc(d)}</a>`) : [];
  const B = {
    modo: rapida ? "rapida" : "pagina", titulo: peli.titulo, orig: f.original && norm(f.original) !== norm(f.titulo) ? f.original : "", poster: posterHTML(peli), posterUrl: peli.poster || "",
    estado: estrenada ? (f.enCines && f.enCines.length ? "En cines" : "Estrenada") : "Próximamente",
    cuenta: estrenada ? "" : `<div class="px-cuenta"><b>${fecha ? `${fechaLarga(fecha)} ${fecha.slice(0, 4)}` : peli.anio ? `En ${peli.anio}` : "Sin fecha"}</b><span>${fecha ? `Estreno en cines en España · ${faltaPara(fecha)}` : "Fecha de estreno aún sin confirmar"}</span></div>`,
    cifras: `${m ? `<div class="fd-cifra pe-pred">${predCifra(m)}</div>` : ""}${estrenada ? `<div class="fd-cifra" id="fdWebs"></div>` : ""}`,
    notas: (estrenada ? B_NOTAS : "") + bloqueAmigos(peli),
    vista: "", porque: m ? porqueHTML(m) : "",
    acciones: (rapida ? botonPagina(qs) : "") + botonAListas({ ...peli, fa: f.fa }) + botonCompartir({ ...peli, fa: f.fa }) + (ro() ? "" : `${estrenada ? `<button class="btn btn-primary btn-sm" id="pxVista">${icon("plus")}La he visto</button>` : ""}${yaPend ? `<a class="btn btn-sm" href="#/pendientes">${icon("bookmark")}Ya está en tus pendientes</a>` : `<button class="btn btn-sm ${estrenada ? "" : "btn-primary"}" id="pxPend">${icon("bookmark")}Guardar en pendientes</button>`}`),
    resena: "",
    extras: estrenada ? B_EXTRAS : "", donde: B_DONDE,
    trama: f.sinopsis ? `<section><div class="sub">Sinopsis</div><p class="ps-bio pe-sin">${esc(f.sinopsis)}</p></section>` : "",
    reparto: reparto.length ? `<section><div class="sub">Reparto</div><div class="fx-reparto" data-imdb="${esc((peli.ids || {}).imdb || "")}">${reparto.slice(0, 40).map((n) => `<a class="pe-pers" href="#/persona?n=${encodeURIComponent(n)}"><span class="pe-foto" data-foto-n="${esc(n)}"><b>${esc(n.split(" ").map((w) => w[0]).slice(0, 2).join(""))}</b></span><span class="pe-n">${esc(n)}</span></a>`).join("")}</div></section>` : "",
    trailer: `<section>${trailerHTML(peli)}</section>`, taquilla: "",
    ficha: fdDl([fdCredito("Dirección", dirsP.join(" · ")), fdCredito("Duración", peli.duracion ? durTxt(peli.duracion) : ""),
      fdCredito("Estreno", estrenada ? (f.fecha ? `${fechaLarga(f.fecha)} ${f.fecha.slice(0, 4)}` : peli.anio || "") : ""), fdCredito("País", esc(peli.pais)), fdCredito("Género", esc(peli.generos.join(" · ")))]),
    enlaces: linksHTML(peli, estrenada), similares: rapida ? parecidasHTML(peli) : "",
  };
  v.innerHTML = rapida ? pintaFicha(B) : `<div class="pg">${pintaFicha(B)}</div>`;
  tintarFichas(v);
  if (rapida) vigilarRapida($(".fd", v));
  cargarDonde({ ...peli, fa: (f.ids || {}).filmaffinity });
  if (typeof mejorarFotos === "function") mejorarFotos(v);
  if (estrenada) cargarExtras(peli);
  const vb = $("#pxVista", v);
  if (vb) vb.onclick = () => openForm(null, { ...peli });
  const b = $("#pxPend", v);
  if (b) b.onclick = async () => { b.disabled = true; await addPending({ ...peli, original: f.original, fecha }, fecha ? `Se estrena el ${fechaLarga(fecha)} ${fecha.slice(0, 4)}` : "Próximamente"); VIEWS.pelicula(v, qs || new URLSearchParams(location.hash.split("?")[1] || ""), rapida); };
}

// lo que pide la ficha antes de pintarse: la película y los nombres de su gente (aparte para poder adelantarlo)
const entidadPeli = async (q) => (await entidadesWD([q], "labels|descriptions|claims|sitelinks", "enwiki|eswiki"))[q];
function nombresPeli(e) {
  const R = repartoWD(e, 30);
  const otros = [...idsDe(e, "P495"), ...idsDe(e, "P136"), ...idsDe(e, "P364"), ...idsDe(e, "P170").slice(0, 4), ...idsDe(e, "P449").slice(0, 3), ...R.map((r) => r.pq).filter(Boolean)].slice(0, 60);
  return entidadesWD([...idsDe(e, "P57"), ...R.map((r) => r.q), ...idsDe(e, "P58").slice(0, 4), ...idsDe(e, "P86").slice(0, 2), ...otros], "labels", "enwiki");
}
// Al dejar el ratón 150 ms sobre una película que no has visto se va pidiendo su ficha: al tocarla ya está (solo en el PC,
// que guarda en disco lo de Wikidata; en la web gastaría consultas de Vercel)
async function precargarPeli(q) {
  const e = await entidadPeli(q);
  if (!e) return;
  const enw = e.sitelinks && e.sitelinks.enwiki && e.sitelinks.enwiki.title;
  await Promise.all([nombresPeli(e), enw ? cartelesWiki([enw]) : null]);
}
if (!STATIC) {
  let t = null, ultima = "";
  document.addEventListener("pointerover", (ev) => {
    const a = ev.target.closest && ev.target.closest('a[href^="#/pelicula?"]'), q = a && (/[?&]q=(Q\d+)/.exec(a.getAttribute("href")) || [])[1];
    if (q && q === ultima) return; // sigue dentro de la misma carátula
    clearTimeout(t); ultima = q || "";
    if (q) t = setTimeout(() => precargarPeli(q).catch(() => {}), 150);
  }, { passive: true });
}

// ---------------------------------------------------------------- página de una película
VIEWS.pelicula = async (v, qs, rapida = false) => {
  // estreno de la lista de FilmAffinity
  if (qs.get("fa")) {
    const fa = qs.get("fa");
    const e = ((S.est && S.est.estrenos) || []).find((x) => String(x.fa) === fa);
    const c = typeof carteleraIdx === "function" ? carteleraIdx().get(fa) || carteleraIdx().get(+fa) : null;
    if (e || c) return paginaProxima(v, { ...(c || {}), ...(e || {}), enCines: c ? c.cines.map((x) => x.nombre) : null, ids: { filmaffinity: String(fa) } }, rapida, qs);
  }
  v.innerHTML = `<div class="cargando"><span class="bobina"></span>Abriendo la ficha…</div>`;
  // en la ventana: mientras siga abierta; en la página: mientras sigas en ella (cambiar de pestaña, &tab=, no cuenta)
  const sinTab = (h) => h.replace(/&tab=[^&]*/, ""), yo = sinTab(location.hash), vivo = () => (rapida ? v.isConnected : sinTab(location.hash) === yo);
  let q = qs.get("q");
  const tt = qs.get("imdb");
  if (!q && tt) {
    const mia0 = S.db.peliculas.find((p) => p.ids && p.ids.imdb === tt);
    if (mia0 && rapida) return openFilm(mia0.id);
    if (mia0 && !qs.get("pagina")) { location.hash = "#/coleccion"; setTimeout(() => openFilm(mia0.id), 50); return; }
    try { q = await qPorImdb(tt); } catch (e) { /* sin Wikidata */ }
    if (!vivo()) return;
    if (!q) {
      // sin ficha en Wikidata (lo normal en películas anunciadas): página con lo que saben IMDb y FilmAffinity
      const r = typeof buscarWeb === "function" ? (await buscarWeb(tt)).pelis.find((x) => x.imdb === tt) : null;
      if (!vivo()) return;
      if (r) { const e = estrenoDe(r.titulo, r.titulo, r.anio) || {};
        return paginaProxima(v, { ...e, titulo: e.titulo || r.titulo, original: e.original || r.titulo, anio: r.anio, poster: e.poster || r.poster, reparto: e.reparto || r.reparto, ids: { imdb: tt, ...(e.fa ? { filmaffinity: String(e.fa) } : {}) } }, rapida, qs); }
      v.innerHTML = `<div class="empty"><div class="h2">No he podido abrir su ficha</div><a href="https://www.imdb.com/es-es/title/${esc(tt)}/" target="_blank" rel="noopener" style="text-decoration:underline">Verla en IMDb</a></div>`; return;
    }
  }
  if (!/^Q\d+$/.test(q || "")) { v.innerHTML = `<div class="empty"><div class="h2">Película no encontrada</div></div>`; return; }
  const e = await entidadPeli(q);
  if (!vivo()) return;
  if (!e) { v.innerHTML = `<div class="empty"><div class="h2">No se ha podido cargar</div>Comprueba tu conexión.</div>`; return; }
  const R = repartoWD(e, 30), dirs = idsDe(e, "P57"), reparto = R.map((r) => r.q), guion = idsDe(e, "P58").slice(0, 4), musica = idsDe(e, "P86").slice(0, 2);
  const esSerie = idsDe(e, "P31").some((t) => WD_TV.has(t)), creadores = idsDe(e, "P170").slice(0, 4), cadenas = idsDe(e, "P449").slice(0, 3);
  if (!idsDe(e, "P31").some((t) => WD_FILM.has(t) || WD_TV.has(t))) { v.innerHTML = `<div class="empty"><div class="h2">Esto no es una película</div>${esc(etiqueta(e))}</div>`; return; }
  // solo los nombres (rápido) y, a la vez, el cartel de Wikipedia; las fotos del reparto llegan después
  const enw0 = e.sitelinks && e.sitelinks.enwiki && e.sitelinks.enwiki.title;
  const [refs, cartW] = await Promise.all([nombresPeli(e), enw0 ? cartelesWiki([enw0]).catch(() => ({})) : {}]);
  if (!vivo()) return;
  const titulo = etiqueta(e), original = (valores(e, "P1476")[0] || {}).text;
  const anio = anioDe(e), dur = valores(e, "P2047")[0];
  const fechas = valores(e, "P577").map((x) => (/^\+(\d{4}-\d\d-\d\d)/.exec(x.time || "") || [])[1]).filter((x) => x && !x.endsWith("-00")).sort();
  const sinEstrenar = (fechas[0] && fechas[0] > todayISO()) || (anio && anio > new Date().getFullYear()) || (!fechas.length && !anio);
  // por estrenar: la fecha de España (estrenos de FilmAffinity) antes que la primera de Wikidata (suele ser la de EE. UU.)
  const eEs = sinEstrenar ? estrenoDe(titulo, original || ((e.sitelinks || {}).enwiki || {}).title || titulo, anio) : null, fEs = eEs && eEs.fecha > todayISO() ? eEs.fecha : null;
  if (fEs) fechas.unshift(fEs);
  const P = esSerie ? { imdb: "P345", filmaffinity: "P480", rt: "P1258", metacritic: "P1712" } : { imdb: "P345", filmaffinity: "P480", rt: "P1258", letterboxd: "P6127", tmdb: "P4947", allocine: "P1265", metacritic: "P1712" };
  const ids = { wikidata: q };
  for (const [k, p] of Object.entries(P)) { const x = valores(e, p)[0]; if (x) ids[k] = String(x); }
  if (esSerie) { // series: TMDb y SensaCine tienen sus propios ids («tv:…» y «s…» para que el servidor sepa que es una serie)
    const tv = valores(e, "P4983")[0], sc = valores(e, "P1267")[0];
    if (tv) ids.tmdb = "tv:" + tv;
    if (sc) ids.allocine = "s" + sc;
  }
  const generos = [];
  for (const g of idsDe(e, "P136").map((x) => [etiqueta(refs[x]), ((refs[x] || {}).labels || {}).en?.value || ""].join(" ").toLowerCase())) for (const [rx, n] of WD_GEN) if (rx.test(g) && !generos.includes(n)) generos.push(n);
  const pais = idsDe(e, "P495").map((x) => etiqueta(refs[x])).filter(Boolean);
  const peli = { titulo, tituloOriginal: original || titulo, anio, duracion: dur ? Math.round(+dur.amount) : null, director: dirs.map((x) => etiqueta(refs[x])).filter(Boolean).join(" / "),
    pais: pais[0] || "", generos: generos.slice(0, 3), ids };
  // series: años de emisión, temporadas, episodios y si ya la tienes en tus series
  const anioDeT = (pr) => { const t = (valores(e, pr)[0] || {}).time; const m = /^\+(\d{4})/.exec(t || ""); return m ? +m[1] : null; };
  const desde = esSerie ? anioDeT("P580") || anio : null, hasta = esSerie ? anioDeT("P582") : null;
  const anios = esSerie && desde ? (hasta && hasta !== desde ? `${desde}–${hasta}` : hasta ? String(desde) : `${desde}–`) : "";
  const miaS = esSerie ? (S.db.series || []).find((x) => x.id === qs.get("serie")) || (S.db.series || []).find((x) => (ids.imdb && (x.ids || {}).imdb === ids.imdb) || (norm(x.titulo) === norm(titulo) && (!desde || !parseInt(x.anios, 10) || Math.abs(parseInt(x.anios, 10) - desde) <= 1))) : null;
  if (esSerie) Object.assign(peli, { serie: true, anio: desde || anio, tipo: idsDe(e, "P31").includes("Q1259759") ? "Miniserie" : "Serie", anios, ...(miaS ? { serieId: miaS.id } : {}) });
  if (miaS && ids.imdb && !(miaS.ids || {}).imdb && !ro()) api(`series/${miaS.id}`, { method: "PUT", body: { ids: { ...(miaS.ids || {}), imdb: ids.imdb } } }).catch(() => {}); // la próxima vez, directa
  const mia = esSerie ? null : indiceColeccion()(ids.imdb, titulo);
  const futura = sinEstrenar && !mia && !miaS && !(esSerie && desde && desde <= new Date().getFullYear()); // si la has visto, ya se ha estrenado (aunque Wikidata no tenga su fecha)
  if (mia && rapida) return openFilm(mia.id); // ya la has visto: tu ficha, con tu nota
  const enw = e.sitelinks && e.sitelinks.enwiki && e.sitelinks.enwiki.title, esw = e.sitelinks && e.sitelinks.eswiki && e.sitelinks.eswiki.title;
  const persona = (x, papel) => { const r = refs[x]; if (!r) return "";
    return `<a class="pe-pers" href="#/persona?q=${x}"><span class="pe-foto" data-pq="${x}" data-foto-n="${esc(etiqueta(r))}"><b>${esc(etiqueta(r).split(" ").map((w) => w[0]).slice(0, 2).join(""))}</b></span><span class="pe-n">${esc(etiqueta(r))}</span>${papel ? `<span class="pe-r">${papel}</span>` : ""}</a>`; };
  peli.poster = (enw && cartW[enw]) || null;
  // sin cartel en Wikipedia: el de IMDb, que se pone cuando llega (si ya se guardó, al momento)
  const posterIMDb = !peli.poster && typeof posterWeb === "function" ? posterWeb(peli) : null;
  if (posterIMDb) { const r = await Promise.race([posterIMDb, new Promise((ok) => setTimeout(() => ok(null), 150))]); if (r && r.poster) peli.poster = r.poster; }
  if (!vivo()) return;
  const gente = (L) => L.map((x) => refs[x] ? `<a href="#/persona?q=${x}">${esc(etiqueta(refs[x]))}</a>` : "").filter(Boolean).join(" · ");
  const idiomas = idsDe(e, "P364").map((x) => etiqueta(refs[x])).filter(Boolean);
  const B = {
    modo: rapida ? "rapida" : "pagina", serie: esSerie, titulo, orig: original && norm(original) !== norm(titulo) ? original : "", poster: posterHTML(peli), posterUrl: peli.poster || "",
    estado: futura ? "Próximamente" : "",
    cuenta: futura ? `<div class="px-cuenta"><b>${fechas[0] && fechas[0] > todayISO() ? `${fechaLarga(fechas[0])} ${fechas[0].slice(0, 4)}` : anio ? `En ${anio}` : "Sin fecha"}</b><span>${fechas[0] && fechas[0] > todayISO() ? `${fEs ? "Estreno en cines en España" : "Estreno"} · ${faltaPara(fechas[0])}` : "Fecha de estreno aún sin confirmar"}</span></div>` : "",
    cifras: `${mia || miaS ? `<div class="fd-cifra fd-tu">${scoreBadge((mia || miaS).nota, "lg")}<span><small>Tu nota</small><b>${veredicto((mia || miaS).nota)}</b></span></div>` : esSerie ? "" : `<div class="fd-cifra pe-pred" id="pePred"></div>`}
      ${futura ? "" : `<div class="fd-cifra" id="fdWebs"></div>${mia ? `<div class="fd-cifra" id="fdFinal"></div>` : miaS && miaS.nota != null ? ((fin) => `<div class="fd-cifra" id="fdFinal" ${fin != null ? `data-tip="${esc(desgloseFinal(miaS))}"` : ""}>${fin != null ? cifraFinal(fin) : ""}</div>`)(notasWebDe(miaS).length ? notaFinal(miaS) : null) : ""}`}`,
    notas: (futura ? "" : B_NOTAS) + bloqueAmigos({ ...peli, ids: { ...(peli.ids || {}), wikidata: q } }),
    vista: "", puesto: miaS ? puestoSerie(miaS) : "", porque: !mia && !esSerie ? `<div id="fdPorque"></div>` : "",
    acciones: esSerie ? (rapida ? botonPagina(qs) : "") + botonCompartir({ ...peli, ids: { ...(peli.ids || {}), wikidata: q } }) + (miaS ? `<button class="btn btn-primary btn-sm" data-sedit="${miaS.id}">${icon("edit")}Tu serie · editar tu nota</button>` : ro() ? "" : `<button class="btn btn-primary btn-sm" id="peVista">${icon("plus")}La he visto</button>${serieEnPendientes({ titulo, anio: desde || anio, ids }) ? `<button class="btn btn-sm" disabled>${icon("check")}En tus pendientes</button>` : `<button class="btn btn-sm" id="pePend">${icon("bookmark")}A pendientes</button>`}`)
      : (rapida ? botonPagina(qs) : "") + botonAListas(peli) + botonCompartir({ ...peli, ids: { ...(peli.ids || {}), wikidata: q } }) + (mia ? `<button class="btn btn-primary btn-sm" data-open="${mia.id}">${icon("check")}La has visto · abrir tu ficha</button>`
      : ro() ? "" : futura ? `<button class="btn btn-primary btn-sm" id="pePend">${icon("bookmark")}Guardar en pendientes</button>` : `<button class="btn btn-primary btn-sm" id="peVista">${icon("plus")}La he visto</button><button class="btn btn-sm" id="pePend">${icon("bookmark")}A pendientes</button>`),
    resena: miaS && miaS.resena ? miaS.resena : "",
    extras: B_EXTRAS, donde: B_DONDE,
    trama: `<section id="peTrama" hidden></section>`,
    reparto: ((h) => (h ? `<section><div class="sub">Reparto</div><div class="fx-reparto" data-imdb="${esc(ids.imdb || "")}"${esSerie ? ' data-serie="1"' : ""}>${h}</div></section>` : ""))(R.map((r) => persona(r.q, esc(r.ps || (r.pq ? etiqueta(refs[r.pq]) : "")))).join("")), // sin nombres (Wikidata no responde), sin título vacío
    trailer: `<section>${trailerHTML(peli, valores(e, "P1651")[0])}</section>`,
    taquilla: esSerie ? `<section id="peEpisodios"></section>` : `<section id="peTaquilla"></section>`,
    ficha: esSerie ? fdDl([fdCredito("Creación", gente(creadores)), fdCredito("Cadena", gente(cadenas)), fdCredito("Emisión", anios),
      fdCredito("Temporadas", (valores(e, "P2437")[0] || {}).amount ? String(+valores(e, "P2437")[0].amount) : ""), fdCredito("Episodios", (valores(e, "P1113")[0] || {}).amount ? String(+valores(e, "P1113")[0].amount) : ""),
      fdCredito("Por episodio", peli.duracion ? `${peli.duracion} min` : ""), fdCredito("Dirección", gente(dirs.slice(0, 4))), fdCredito("País", esc(pais.slice(0, 4).join(", "))), fdCredito("Idioma", esc(idiomas.slice(0, 3).join(", "))), fdCredito("Género", esc(peli.generos.join(" · ")))])
      : fdDl([fdCredito("Dirección", gente(dirs)), fdCredito("Guion", gente(guion)), fdCredito("Música", gente(musica)),
      fdCredito("Duración", peli.duracion ? `${Math.floor(peli.duracion / 60)} h ${String(peli.duracion % 60).padStart(2, "0")} min` : ""),
      fdCredito("Estreno", anio || ""), fdCredito("País", esc(pais.slice(0, 4).join(", "))), fdCredito("Idioma", esc(idiomas.slice(0, 3).join(", "))), fdCredito("Género", esc(peli.generos.join(" · ")))]),
    enlaces: linksHTML(peli, !futura),
    similares: ((L) => (L.length ? `<div class="sub">Otras ${miaS && /mini/i.test(miaS.tipo || "") ? "miniseries" : "series"} que te gustaron</div><div class="strip">${L.map(serieCard).join("")}</div>` : ""))(
      miaS ? (S.db.series || []).filter((x) => x.id !== miaS.id && (x.tipo || "") === (miaS.tipo || "") && !!x.animacion === !!miaS.animacion && x.nota != null).sort((a, b) => (notaFinal(b) ?? b.nota) - (notaFinal(a) ?? a.nota)).slice(0, 8) : []),
    ...(esSerie || mia || !rapida ? {} : { similares: parecidasHTML(peli) }), // las que no has visto: «Si te interesa esta»
  };
  if (rapida) { v.innerHTML = pintaFicha(B); tintarFichas(v); vigilarRapida($(".fd", v)); }
  else { paginaCompleta(v, { B, e, q, peli, ids, mia, futura, vivo, tab: qs.get("tab") }); vigilarRapida($(".pgc", v)); }
  cargarDonde({ ...peli, futura });
  if (esSerie) cargarEpisodios($("#peEpisodios", v), peli, { q, rapida, vivo, alContar: (n) => { const c = $("#pgN-episodios", v); if (c) c.textContent = fmtInt(n); } }); // episodios.js
  if (ids.imdb && !esSerie) fetch(`${API_WEB}/api/taquilla?imdb=${ids.imdb}`).then((r) => r.json()).then((r) => {
    const { presupuesto, ...t } = r || {}; const box = $("#peTaquilla", v);
    if (box && (t.mundial || presupuesto)) box.innerHTML = taquillaHTML({ ids, taquilla: t, presupuesto });
  }).catch(() => {});
  if (posterIMDb && !peli.poster) posterIMDb.then((r) => {
    if (!vivo() || !r || !r.poster) return;
    peli.poster = r.poster;
    const c = $(".fd-cartel-img", v); if (c) c.innerHTML = posterHTML(peli);
    const h = $(".pgc-hero", v); if (h && !$(".pgc-fondo", h)) h.insertAdjacentHTML("afterbegin", `<div class="pgc-fondo"><img src="${esc(r.poster)}" alt="" referrerpolicy="no-referrer"></div>`);
  });
  // sinopsis sencilla en español (FilmAffinity, TMDb o Wikipedia en español; nunca en inglés)
  cargarSinopsis($("#peTrama", v), { ...peli, futura, ...(mia && mia.sinopsis ? { sinopsis: mia.sinopsis } : {}) }, { esw, corta: rapida, vivo });
  cargarExtras({ ...peli, futura, nota: mia ? mia.nota : miaS ? miaS.nota : null });
  // predicción (solo películas: el modelo aprende de tus notas de películas)
  if (!mia && !esSerie && S.db.peliculas.length) (async () => {
    if (!peli.imdbNota && ids.imdb) try { const r = await notaIMDb(ids.imdb); if (r) peli.imdbNota = [r.v, r.n]; } catch (er) { /* */ }
    const m = predict(peli), box = $("#pePred", v);
    if (box) box.innerHTML = predCifra(m);
    const pq = $("#fdPorque", v); if (pq) pq.outerHTML = porqueHTML(m);
  })();
  // fotos del equipo: el retrato de IMDb (mejorarFotos) y, si no, la de Wikimedia
  if (typeof mejorarFotos === "function") mejorarFotos(v);
  entidadesWD([...dirs, ...guion, ...musica, ...reparto], "claims", "enwiki").then((F) => {
    for (const el of v.querySelectorAll(".pe-foto[data-pq]:not([data-foto-ok])")) { const f = valores(F[el.dataset.pq], "P18")[0]; if (f) el.innerHTML = `<img src="${fotoCommons(f, 200)}" alt="" loading="lazy" referrerpolicy="no-referrer">`; }
  });
  const vista = $("#peVista", v), pend = $("#pePend", v);
  if (vista) vista.onclick = () => (esSerie ? openSerieForm(null, { titulo, anios, tipo: peli.tipo, pais: peli.pais, poster: peli.poster, ids: { imdb: ids.imdb, wikidata: q } }) : openForm(null, { ...peli, poster: peli.poster }));
  if (pend && esSerie) pend.onclick = async () => { pend.disabled = true; await addPending({ ...peli, ids: { ...(ids.imdb ? { imdb: ids.imdb } : {}), wikidata: q } }, "Desde su ficha"); pend.innerHTML = `${icon("check")}En tus pendientes`; };
  else if (pend) pend.onclick = async () => { pend.disabled = true; await addPending({ ...peli, fecha: futura && fechas[0] > todayISO() ? fechas[0] : null }, futura ? "Próximamente" : "Desde su ficha"); pend.innerHTML = `${icon("check")}En tus pendientes`; };
};

// ---------------------------------------------------------------- ficha rápida de CUALQUIER película (dic-2026, petición del usuario)
// Regla: al tocar una película en una lista o rejilla se abre su ficha rápida (la ventana) y sigues donde estabas; si es
// tuya, la de tu colección (openFilm). La página entera solo con «Página completa», Ctrl/Cmd/rueda (pestaña nueva) o al
// llegar por un enlace (#/pelicula en la barra, atrás/adelante). arranque.js desvía los enlaces #/pelicula?… hacia aquí.
const hrefPagina = (qs) => `#/pelicula?${qs.toString()}${qs.get("imdb") && !qs.get("pagina") ? "&pagina=1" : ""}`;
const botonPagina = (qs) => (qs ? `<a class="btn btn-sm fc-pagina" href="${hrefPagina(qs)}" data-pagina data-close>${icon("film")}Página completa</a>` : "");
function abrirRapida(hash) {
  if (fichaPagina()) { location.hash = /[?&]pagina=1/.test(hash) ? hash : `${hash}&pagina=1`; return; } // Personalizar: siempre la página completa
  const qs = new URLSearchParams(String(hash).split("?")[1] || "");
  qs.delete("pagina");
  modal(`<div class="sheet-body fc" id="fdRapida"></div>`, "narrow fc-sheet fd-sheet");
  return VIEWS.pelicula($("#fdRapida"), qs, true);
}
