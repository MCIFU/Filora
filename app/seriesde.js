// ================================================================ Series de una persona o de una compañía (dic-2026, petición
// del usuario: «en la página de actor, director… y de productoras, estudios… que salgan a parte de películas, las series»).
// Wikidata: las series (sin episodios ni temporadas sueltas) en las que trabaja una persona —reparto, voz, creación,
// dirección, guion, producción, música— o que produce, distribuye o emite una compañía (P449 = cadena o plataforma).
// La persona (persona.js) y la compañía (companias.js) las enseñan en su pestaña «Series» con seriesPanelHTML.

const SERIES_WD = [...WD_TV].filter((t) => !["Q21191270", "Q3464665"].includes(t)); // sin «episodio» ni «temporada»
const PAPELES_SERIE = { persona: [["P161", "Reparto"], ["P725", "Voz"], ["P170", "Creación"], ["P57", "Dirección"], ["P58", "Guion"], ["P162", "Producción"], ["P1431", "Producción ejecutiva"], ["P86", "Música"]],
  compania: [["P449", "Emisión"], ["P272", "Producción"], ["P750", "Distribución"]] };
const SERIES_MAX = 400; // las más conocidas

async function seriesDe(q, tipo = "persona") {
  const k = `series1.${tipo}.${q}`, hit = cacheLeer(k, 7);
  if (hit) return hit;
  const P = PAPELES_SERIE[tipo];
  const filas = await sparqlWD(`SELECT ?f ?rol (SAMPLE(?s) AS ?sl) WHERE { VALUES (?prop ?rol) { ${P.map(([p, r]) => `(wdt:${p} "${r}")`).join(" ")} }
    ?f ?prop wd:${q} . ?f wdt:P31 ?t . VALUES ?t { ${SERIES_WD.map((x) => "wd:" + x).join(" ")} } OPTIONAL { ?f wikibase:sitelinks ?s } } GROUP BY ?f ?rol`);
  const M = new Map();
  for (const b of filas) { const f = b.f.value.split("/").pop(), x = M.get(f) || { q: f, roles: [], sl: b.sl ? +b.sl.value : 0 }; if (!x.roles.includes(b.rol.value)) x.roles.push(b.rol.value); M.set(f, x); }
  const L = [...M.values()].sort((a, b) => b.sl - a.sl).slice(0, SERIES_MAX);
  const out = [];
  for (let i = 0; i < L.length; i += 150) {
    const T = L.slice(i, i + 150);
    const datos = await sparqlWD(`SELECT ?f (MIN(?a) AS ?desde) (MAX(?z) AS ?hasta) (MIN(?a2) AS ?estreno) (SAMPLE(?i) AS ?imdb) (MAX(?nt) AS ?temps) (SAMPLE(?es) AS ?tes) (SAMPLE(?en) AS ?ten) (SAMPLE(?mu) AS ?tmu) (SAMPLE(?wn) AS ?w) (SAMPLE(?mini) AS ?esMini)
      WHERE { VALUES ?f { ${T.map((x) => "wd:" + x.q).join(" ")} }
      OPTIONAL { ?f wdt:P580 ?d BIND(YEAR(?d) AS ?a) } OPTIONAL { ?f wdt:P582 ?d2 BIND(YEAR(?d2) AS ?z) } OPTIONAL { ?f wdt:P577 ?d3 BIND(YEAR(?d3) AS ?a2) }
      OPTIONAL { ?f wdt:P345 ?i } OPTIONAL { ?f wdt:P2437 ?nt } OPTIONAL { ?f wdt:P31 wd:Q1259759 BIND(1 AS ?mini) }
      OPTIONAL { ?f rdfs:label ?es FILTER(LANG(?es) = "es") } OPTIONAL { ?f rdfs:label ?en FILTER(LANG(?en) = "en") } OPTIONAL { ?f rdfs:label ?mu FILTER(LANG(?mu) = "mul") }
      OPTIONAL { ?wa schema:about ?f ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?wn } } GROUP BY ?f`).catch(() => []);
    const D = new Map(datos.map((b) => [b.f.value.split("/").pop(), b]));
    const val = (b, c) => (b && b[c] ? b[c].value : null);
    for (const x of T) {
      const b = D.get(x.q), w = val(b, "w");
      const t = val(b, "tes") || val(b, "ten") || val(b, "tmu") || (w || "").replace(/\s*\((?:\d{4} )?(?:TV|American|British|Spanish)? ?(?:series|miniseries)\)$/i, "");
      if (!t) continue;
      const desde = val(b, "desde") ? +b.desde.value : val(b, "estreno") ? +b.estreno.value : null, hasta = val(b, "hasta") ? +b.hasta.value : null;
      out.push({ ...x, t, desde, hasta, i: val(b, "imdb"), temps: val(b, "temps") ? Math.round(+b.temps.value) : null, mini: !!val(b, "esMini"), w });
    }
  }
  cacheGuardar(k, out);
  return out;
}

// años de emisión como en tus series: «2008–2013», «2019–» (sigue), «2016» (una temporada)
const aniosSerie = (x) => (!x.desde ? "" : x.hasta && x.hasta !== x.desde ? `${x.desde}–${x.hasta}` : x.hasta ? String(x.desde) : `${x.desde}–`);
// ¿es tuya? (por id de IMDb o título y año)
function serieMia(x) {
  return (S.db.series || []).find((s) => (x.i && (s.ids || {}).imdb === x.i) || (norm(s.titulo) === norm(x.t) && (!x.desde || !parseInt(s.anios, 10) || Math.abs(parseInt(s.anios, 10) - x.desde) <= 1))) || null;
}
// tras cargar: cuáles son tuyas, notas de IMDb y carteles (Wikipedia y, si no, IMDb); repinta con «listo»
async function prepararSeries(L, listo, vivo = () => true) {
  for (const x of L) x.mia = serieMia(x);
  listo();
  try { await notasImdbLista(L.filter((x) => x.i)); } catch (e) { /* sin notas */ }
  if (!vivo()) return;
  listo();
  const top = [...L].sort((a, b) => b.sl - a.sl).slice(0, 160);
  const lote = await cartelesWiki(top.map((x) => x.w).filter(Boolean)).catch(() => ({}));
  for (const x of top) if (!x.poster) x.poster = (x.mia && x.mia.poster) || (x.w && lote[x.w]) || null;
  if (!vivo()) return;
  listo();
  if (typeof posterWeb !== "function") return;
  const faltan = top.filter((x) => !x.poster && x.i).slice(0, 48);
  for (let i = 0; i < faltan.length; i += 8) {
    await Promise.all(faltan.slice(i, i + 8).map(async (x) => { const r = await posterWeb({ ids: { imdb: x.i } }).catch(() => ({})); if (r && r.poster) x.poster = r.poster; }));
    if (!vivo()) return;
    listo();
  }
}

// la carátula: tu nota (o nota final) si la has visto; si no, la de IMDb
// ¿Ya está en tus pendientes? (por id de IMDb o por título y año)
function serieEnPendientes(x) {
  const imdb = (x.ids || {}).imdb || x.i;
  return (S.db.pendientes || []).some((w) => w.serie && ((imdb && (w.ids || {}).imdb === imdb) || (norm(w.titulo) === norm(x.titulo || x.t) && (!w.anio || !x.anio || Math.abs(w.anio - x.anio) <= 1))));
}
const SD_IDX = new Map(); // Q → serie de la pestaña, para el botón «A pendientes»
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-sdpend]");
  if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const x = SD_IDX.get(b.dataset.sdpend);
  if (!x || b.classList.contains("on")) return;
  b.classList.add("on");
  await addPending({ titulo: x.t, anio: x.desde, anios: aniosSerie(x), tipo: x.mini ? "Miniserie" : "Serie", serie: true, poster: x.poster || null,
    ids: { ...(x.i ? { imdb: x.i } : {}), wikidata: x.q } }, x._de ? `Desde la página de ${x._de}` : "Desde sus series");
});
function serieCartaP(x, tipo) {
  const href = `#/pelicula?q=${x.q}${x.mia ? `&serie=${x.mia.id}` : ""}`;
  const fin = x.mia && x.mia.nota != null ? (prefs().notaTarjeta !== "tuya" && notasWebDe(x.mia).length ? notaFinal(x.mia) : x.mia.nota) : null;
  const badge = fin != null ? scoreBadge(fin) : x.imdb ? `<span class="sd-imdb" data-tip="IMDb · ${esc(votos(x.imdb[1]))}">${fmt1(x.imdb[0])}</span>` : "";
  const sub = [aniosSerie(x), x.mini ? "Miniserie" : x.temps ? plural(x.temps, "temporada", "temporadas") : "", tipo === "persona" || x.roles.length > 1 || x.roles[0] !== "Emisión" ? x.roles.join(" · ") : ""].filter(Boolean).join(" · ");
  return `<a class="pcard sd-carta${x.mia ? " sd-mia" : ""}" href="${href}"><div class="frame">${posterHTML({ titulo: x.t, anio: x.desde, poster: x.poster })}${badge}${x.mia ? `<span class="sd-vista" title="La has visto">${icon("check")}</span>` : ro() ? "" : `<button class="icon-btn sd-pend ${serieEnPendientes({ t: x.t, anio: x.desde, i: x.i }) ? "on" : ""}" data-sdpend="${x.q}" title="A pendientes" aria-label="Guardar en pendientes">${icon("bookmark")}</button>`}</div>
    <div class="meta"><div class="t">${esc(x.t)}</div><div class="s">${esc(sub)}</div></div></a>`;
}

// la pestaña «Series»: cifras, papel (si hay varios), vistas/te faltan, orden y la rejilla
function seriesPanelHTML(L, st, tipo, nombre) {
  if (!L) return `<div class="pz-cargando">Cargando sus series…</div>`;
  if (!L.length) return `<div class="empty"><div class="h2">Sin series</div>Wikidata no tiene series de ${esc(nombre || "esta ficha")}.</div>`;
  for (const x of L) SD_IDX.set(x.q, Object.assign(x, { _de: nombre || "" }));
  const roles = [...new Set(L.flatMap((x) => x.roles))];
  const sd = (st.sd = st.sd || { rol: "", ver: "", orden: tipo === "persona" ? "anio" : "fama" });
  if (sd.rol && !roles.includes(sd.rol)) sd.rol = "";
  const vistas = L.filter((x) => x.mia);
  let V = L.filter((x) => (!sd.rol || x.roles.includes(sd.rol)) && (!sd.ver || (sd.ver === "vistas" ? x.mia : !x.mia)));
  const ORD = { anio: ["Año", (a, b) => (b.desde || 0) - (a.desde || 0)], fama: ["Más conocidas", (a, b) => b.sl - a.sl], imdb: ["Nota en IMDb", (a, b) => ((b.imdb || [0])[0]) - ((a.imdb || [0])[0])] };
  V = [...V].sort((ORD[sd.orden] || ORD.fama)[1]);
  const tope = sd.tope || 60;
  const chip = (k, v, txt, n) => `<button class="chip${sd[k] === v ? " on" : ""}" data-sd="${k}:${v}">${txt}${n != null ? ` <small>${n}</small>` : ""}</button>`;
  const notas = vistas.map((x) => x.mia.nota).filter((n) => n != null);
  return `<p class="sd-linea">${plural(L.length, "serie", "series")}${L.length >= SERIES_MAX ? " (las más conocidas)" : ""}${vistas.length ? ` · has visto <b>${vistas.length}</b>${notas.length ? ` · tu media <b>${fmt1(mean(notas))}</b>` : ""}` : ""}</p>
    <div class="sd-filtros">${roles.length > 1 ? `<span class="sd-g">${chip("rol", "", "Todas")}${roles.map((r) => chip("rol", r, r, L.filter((x) => x.roles.includes(r)).length)).join("")}</span>` : ""}
      ${vistas.length ? `<span class="sd-g">${chip("ver", "", "Vistas y no")}${chip("ver", "vistas", "Las que has visto", vistas.length)}${chip("ver", "faltan", "Te faltan", L.length - vistas.length)}</span>` : ""}
      <span class="sd-g">${Object.entries(ORD).map(([k, [t]]) => chip("orden", k, t)).join("")}</span></div>
    ${V.length ? `<div class="posters sd-rej">${V.slice(0, tope).map((x) => serieCartaP(x, tipo)).join("")}</div>${V.length > tope ? `<button class="btn btn-sm sd-mas" data-sd="tope:${tope + 60}">Ver ${Math.min(60, V.length - tope)} más</button>` : ""}`
      : `<div class="empty">Ninguna con estos filtros.</div>`}`;
}
// clic en un filtro de la pestaña (data-sd="clave:valor"); devuelve true si hay que repintar
function clicSeries(el, st) {
  const [k, ...r] = el.dataset.sd.split(":"), v = r.join(":");
  st.sd = st.sd || {};
  st.sd[k] = k === "tope" ? +v : v;
  if (k !== "tope") st.sd.tope = 60;
  return true;
}
