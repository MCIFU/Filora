// Filora · Colección ampliada (dic-2026, el usuario eligió la propuesta 2): pestañas Vistas · Por ver · Todas.
// «Vistas» es la colección de siempre (colecciones.js). «Por ver» junta el catálogo de tus plataformas (JustWatch,
// /api/explorar y /api/novedades), tus pendientes, tus cines y los próximos estrenos, con tu % para cada una.
// «Todas» busca en las dos a la vez (también por persona: «Villeneuve» da las que viste y las que te faltan).
// Filtro de premios en las tres: ganadoras o nominadas de cualquier categoría de los 9 certámenes (data/premios).

// ---------------------------------------------------------------- plataformas (códigos de JustWatch)
const PLATS = [
  ["nfx", "Netflix", "207360008/s100/netflix"], ["prv", "Amazon Prime Video", "322992749/s100/amazonprimevideo"], ["dnp", "Disney Plus", "313118777/s100/disneyplus"],
  ["mxx", "HBO Max", "332884837/s100/max"], ["mp9", "Movistar Plus+", "321303679/s100/movistarott"], ["fil", "Filmin", "187161245/s100/filmin"],
  ["atp", "Apple TV", "357333613/s100/appletvplus"], ["sst", "SkyShowtime", "330520548/s100/skyshowtime"], ["mbi", "MUBI", "164970114/s100/mubi"],
  ["flx", "FlixOlé", "273964237/s100/flixole"], ["rtv", "RTVE Play", "337928377/s100/rtve"], ["atr", "Atresplayer", "338298968/s100/atres"],
  ["ptv", "Pluto TV", "312204955/s100/plutotv"], ["plx", "Plex", "301832745/s100/plex"],
  ["itu", "Apple TV Store", "338253243/s100/itunes"], ["amz", "Amazon Video", "340823436/s100/amazon"], ["wki", "Rakuten TV", "128599720/s100/wuaki"],
].map(([k, n, i]) => ({ k, n, i: `https://images.justwatch.com/icon/${i}.webp` }));
const PLAT = Object.fromEntries(PLATS.map((p) => [p.k, p]));
const PLATS_SUSC = PLATS.slice(0, 10).map((p) => p.k); // las de suscripción para elegir como «mis plataformas»
// el nombre que da JustWatch en «Dónde verla» → su código
const ALIAS_PLAT = { rtve: "rtv", "atres player": "atr", "apple tv+": "atp", max: "mxx", "disney+": "dnp", "prime video": "prv" };
const kPlat = (nombre) => (PLATS.find((p) => norm(p.n) === norm(nombre)) || {}).k || ALIAS_PLAT[norm(nombre)] || null;
const nombrePlat = (k) => (PLAT[k] || { n: k }).n.replace(/^Amazon Prime Video$/, "Prime Video").replace(/^Disney Plus$/, "Disney+");
function misPlataformas() {
  const p = S.db && S.db.preferencias && S.db.preferencias.plataformas;
  if (Array.isArray(p) && !ro()) return p;
  try { return JSON.parse(localStorage.getItem("filora.plataformas") || "[]"); } catch (e) { return []; }
}
function guardarPlataformas(L) {
  if (ro()) { try { localStorage.setItem("filora.plataformas", JSON.stringify(L)); } catch (e) { /* */ } return; }
  S.db.preferencias = { ...(S.db.preferencias || {}), plataformas: L };
  enFondo(api("preferencias", { method: "PUT", body: { plataformas: L } }), "No se han guardado tus plataformas");
}
function elegirPlataformas(alGuardar) {
  const sel = new Set(misPlataformas());
  modal(`<div class="sheet-body ex-elegir"><h2 class="h2">Mis plataformas</h2><p class="dim">Marca a qué estás suscrito. «Por ver» y las recomendaciones parten de aquí; se guarda en tu perfil.</p>
    <div class="ex-logos ex-logos-g">${PLATS_SUSC.map((k) => `<button class="ex-pl ${sel.has(k) ? "on" : ""}" data-epl="${k}"><img src="${PLAT[k].i}" alt=""><span>${esc(nombrePlat(k))}</span></button>`).join("")}</div>
    <div class="ex-elegir-pie"><button class="btn btn-primary" id="exGuardaPl">Guardar</button></div></div>`, "narrow");
  $$("[data-epl]").forEach((b) => (b.onclick = () => { const k = b.dataset.epl; sel.has(k) ? sel.delete(k) : sel.add(k); b.classList.toggle("on", sel.has(k)); }));
  $("#exGuardaPl").onclick = () => { guardarPlataformas(PLATS_SUSC.filter((k) => sel.has(k))); closeModal(); if (alGuardar) alGuardar(); };
}

// ---------------------------------------------------------------- géneros y países de JustWatch → los de Filora
const GEN_JW = { act: "Acción", ani: "Animación", cmy: "Comedia", crm: "Crimen", doc: "Documental", drm: "Drama", fnt: "Fantasía", hst: "Histórico", hrr: "Terror", fml: "Familiar", msc: "Musical", trl: "Thriller", rma: "Romance", scf: "Ciencia ficción", war: "Bélico", wsn: "Western" };
const JW_GEN = Object.fromEntries(Object.entries(GEN_JW).map(([k, v]) => [v, k]));
const PAIS_JW = { US: "Estados Unidos", GB: "Reino Unido", ES: "España", FR: "Francia", IT: "Italia", DE: "Alemania", JP: "Japón", KR: "Corea del Sur", MX: "México", AR: "Argentina", CA: "Canadá", AU: "Australia", IN: "India", CN: "China", DK: "Dinamarca", SE: "Suecia", NO: "Noruega", BE: "Bélgica", IE: "Irlanda", NZ: "Nueva Zelanda", BR: "Brasil", CO: "Colombia", CL: "Chile", PL: "Polonia", HK: "Hong Kong", TW: "Taiwán", IR: "Irán", TR: "Turquía", AT: "Austria", CH: "Suiza", NL: "Países Bajos", FI: "Finlandia", IS: "Islandia", PT: "Portugal", RU: "Rusia", TH: "Tailandia" };
// una película del catálogo, en el formato de Filora (y con tu % para ti)
function deJW(x) {
  return { titulo: x.t, tituloOriginal: x.o || x.t, anio: x.a || null, duracion: x.d || null, poster: x.p || null, generos: (x.g || []).map((g) => GEN_JW[g]).filter(Boolean).slice(0, 3),
    pais: PAIS_JW[(x.c || [])[0]] || (x.c || [])[0] || "", director: (x.dir || []).join(" / "), ids: x.tt ? { imdb: x.tt } : {}, imdbNota: x.i || null, pl: x.pl || [], jw: x.jw, nueva: x.nueva, fuente: "jw" };
}
const PRED = new Map();
function conPct(it) {
  const k = (it.ids && (it.ids.imdb || it.ids.wikidata)) || norm(it.titulo) + it.anio;
  if (!PRED.has(k)) { try { PRED.set(k, S.db.peliculas.length ? predict(it) : null); } catch (e) { PRED.set(k, null); } }
  it.m = PRED.get(k);
  return it;
}
function vistaYa(it) {
  const idx = (S.idxColeccion = S.idxColeccion && S.idxColeccion.n === S.db.peliculas.length ? S.idxColeccion : Object.assign(indiceColeccion(), { n: S.db.peliculas.length }));
  return idx((it.ids || {}).imdb, it.titulo) || (it.tituloOriginal ? idx(null, it.tituloOriginal) : null);
}

// ---------------------------------------------------------------- estado y datos
const EXP_VACIO = { pk: null, tipos: ["suscripcion"], pend: false, cines: false, prox: false, generos: [], dec: "", anio: "", dur: 0, imdb: 0, pct: 0, pais: "", q: "",
  premio: "", cat: "", gano: "", temas: [], lugar: "", basada: "", prod: "", dist: "", dinero: "", taq: false };
S.exp = S.exp || { ...EXP_VACIO, generos: [], temas: [], orden: "parati" };
// plataformas elegidas: las que marques (e.pk) o, si no, «mis plataformas» o, si no hay, todas
const pksActivos = () => { const e = S.exp; const L = e.pk || misPlataformas(); return L.length ? L : PLATS_SUSC; };
const hayFiltroPlat = () => !!(S.exp.pk || misPlataformas().length);
const PKS_GRATIS = ["rtv", "ptv", "plx"], PKS_TIENDA = ["itu", "amz", "wki"];
// ¿se puede ver en lo elegido? suscripción en tus plataformas; gratis o alquiler solo si los marcas
function ofertasValidas(it) {
  const e = S.exp, pks = new Set(pksActivos());
  return (it.pl || []).filter((x) => (x.t === "suscripcion" && e.tipos.includes("suscripcion") && pks.has(x.k)) || (x.t === "gratis" && e.tipos.includes("gratis")) || (x.t === "alquiler" && e.tipos.includes("alquiler")));
}
const coincide = (it) => ofertasValidas(it).length > 0;
const CAT_JW = new Map();
async function catalogo(params) {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== "" && v != null && v !== 0));
  const k = String(q);
  if (CAT_JW.has(k)) return CAT_JW.get(k);
  const p = fetch(`${API_WEB}/api/explorar?${q}`, { signal: AbortSignal.timeout(25000) }).then((r) => (r.ok ? r.json() : { total: 0, items: [] })).catch(() => ({ total: 0, items: [], error: 1 }));
  CAT_JW.set(k, p);
  p.then((d) => { if (d.error) CAT_JW.delete(k); });
  return p;
}
function paramsPorVer(extra = {}) {
  const e = S.exp, dec = +e.dec || 0, an = +e.anio || 0;
  const pk = [...pksActivos(), ...(e.tipos.includes("gratis") ? PKS_GRATIS : []), ...(e.tipos.includes("alquiler") ? PKS_TIENDA : [])];
  return { pk: [...new Set(pk)].join(","), tipo: e.tipos.join(","), gen: e.generos.map((g) => JW_GEN[g]).filter(Boolean).join(","), desde: an || dec || "", hasta: an || (dec ? dec + 9 : ""),
    imdb: e.imdb || "", pais: e.pais || "", orden: e.orden === "parati" ? "popular" : e.orden, q: e.q || "", ...extra };
}
// pendientes, tus cines y los próximos estrenos, en el mismo formato
function fuentesPropias() {
  const e = S.exp, out = [], hoy = todayISO();
  if (e.pend) for (const w of S.db.pendientes || []) if (!w.serie && !String(w.id).startsWith("tmp")) out.push({ ...w, pend: w.id, pl: ((w.plataformas || {}).l || []).map((x) => ({ k: kPlat(x.plataforma), t: x.tipo, pr: x.precio })).filter((x) => x.k), fuente: "pend" });
  if (e.cines && typeof carteleraIdx === "function" && S.cart) for (const c of carteleraIdx().values()) out.push({ titulo: c.titulo, tituloOriginal: c.original, anio: c.anio, poster: c.poster, generos: c.generos || [], director: c.director, pais: c.pais, fa: c.fa, ids: { filmaffinity: c.fa }, faNota: c.faNota, faCrit: c.faCrit, premios: c.premios, enCines: c.cines.map((x) => x.nombre), fuente: "cine" });
  if (e.prox) for (const x of (S.est && S.est.estrenos) || []) if (x.fecha > hoy) out.push({ titulo: x.titulo, tituloOriginal: x.original, anio: +x.fecha.slice(0, 4), poster: x.poster, generos: x.generos || [], director: x.director, pais: x.pais, fa: x.fa, ids: { filmaffinity: x.fa }, faNota: x.faNota, estreno: x.fecha, duracion: x.duracion, fuente: "prox" });
  return out;
}
const pasaFiltros = (it, conTexto = true) => {
  const e = S.exp;
  if (e.generos.length && (it.generos || []).length && !it.generos.some((g) => e.generos.includes(g))) return false;
  if (e.dec && it.anio && Math.floor(it.anio / 10) * 10 !== +e.dec) return false;
  if (e.anio && it.anio && it.anio !== +e.anio) return false;
  if (e.dur && it.duracion && it.duracion > e.dur) return false;
  if (e.imdb && it.imdbNota && it.imdbNota[0] < e.imdb) return false;
  if (e.pais && it.fuente !== "jw" && it.pais && !norm(it.pais).includes(norm(PAIS_JW[e.pais] || e.pais))) return false; // las del catálogo ya vienen filtradas
  if (conTexto && e.q && ![it.titulo, it.tituloOriginal, it.director].some((x) => x && norm(x).includes(norm(e.q)))) return false;
  return true;
};

// ---------------------------------------------------------------- premios: ganadoras o nominadas de una categoría
async function pelisDePremio(id, cat, soloGanadoras) {
  const D = await cargarPremio(id);
  const out = new Map();
  for (const [anio, cats] of Object.entries(D.ediciones)) for (const [cid, L] of Object.entries(cats)) {
    if (cat && cid !== cat) continue;
    if (!cat && D.categorias.find((c) => c.id === cid && c.persona)) continue; // sin categoría: las de película
    for (const e of L) {
      const f = e.o ? { n: e.o.t, q: e.o.q, i: e.o.i, p: e.o.p } : e;
      if (!f.n || (soloGanadoras && !e.g)) continue;
      const k = f.q || f.i || norm(f.n), x = out.get(k);
      const persona = e.o ? e.n : "";
      if (x) { x.gano = x.gano || !!e.g; if (persona && !x.quien.includes(persona)) x.quien.push(persona); continue; }
      out.set(k, { titulo: f.n, anio: +anio - 1, edicion: +anio, poster: f.p || null, ids: { ...(f.q ? { wikidata: f.q } : {}), ...(/^tt/.test(f.i || "") ? { imdb: f.i } : {}) }, gano: !!e.g, quien: persona ? [persona] : [], fuente: "premio" });
    }
  }
  return [...out.values()].sort((a, b) => b.edicion - a.edicion);
}
const PREMIO_SET = { k: "", set: null };
async function conjuntoPremio() {
  const e = S.exp;
  if (!e.premio) return null;
  const k = [e.premio, e.cat, e.gano].join("|");
  if (PREMIO_SET.k !== k) {
    const L = await pelisDePremio(e.premio, e.cat, e.gano === "ganadoras");
    PREMIO_SET.k = k; PREMIO_SET.lista = L;
    PREMIO_SET.set = new Set(L.flatMap((x) => [x.ids.imdb, x.ids.wikidata, norm(x.titulo) + "|" + x.anio, norm(x.titulo) + "|" + (x.anio + 1), norm(x.titulo) + "|" + (x.anio - 1)].filter(Boolean)));
  }
  return PREMIO_SET;
}
const enPremio = (p) => { const s = PREMIO_SET.set; if (!S.exp.premio || !s) return true; const ids = p.ids || {}; return s.has(ids.imdb) || s.has(ids.wikidata) || s.has(norm(p.titulo) + "|" + p.anio) || (p.tituloOriginal && s.has(norm(p.tituloOriginal) + "|" + p.anio)); };
function premioFiltroHTML() {
  const e = S.exp;
  return `<div class="cl-grupo ex-premio"><h4>Premios</h4>
    <select class="select" id="exPremio"><option value="">Cualquiera</option>${PREMIOS_ORDEN.map(([k, n]) => `<option value="${k}" ${e.premio === k ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>
    ${e.premio ? `<select class="select" id="exCat"><option value="">Todas las de película</option>${((S.premios[e.premio] || {}).categorias || []).filter((c) => c.total >= 15).map((c) => `<option value="${c.id}" ${e.cat === c.id ? "selected" : ""}>${esc(corto(c.n))}</option>`).join("")}</select>
      <div class="seg ex-seg"><button class="${e.gano !== "ganadoras" ? "on" : ""}" data-egano="">Nominadas</button><button class="${e.gano === "ganadoras" ? "on" : ""}" data-egano="ganadoras">Ganadoras</button></div>` : ""}</div>`;
}
function enlazarPremioFiltro(raiz, otra) {
  const e = S.exp, p = $("#exPremio", raiz), c = $("#exCat", raiz);
  if (p) p.onchange = async () => { e.premio = p.value; e.cat = ""; if (e.premio) { try { await cargarPremio(e.premio); } catch (er) { /* */ } } otra(true); };
  if (c) c.onchange = () => { e.cat = c.value; otra(); };
  $$("[data-egano]", raiz).forEach((b) => (b.onclick = () => { e.gano = b.dataset.egano; otra(true); }));
}

// ---------------------------------------------------------------- carátulas
const enlaceDe = (it) => (it.mia ? null : it.ids && it.ids.wikidata ? `#/pelicula?q=${it.ids.wikidata}` : it.ids && it.ids.imdb ? `#/pelicula?imdb=${it.ids.imdb}` : it.fa ? `#/pelicula?fa=${it.fa}` : `#/buscar?q=${encodeURIComponent(it.titulo)}`);
function logosDe(it) {
  const V = ofertasValidas(it);
  const ver = V.filter((x) => x.t !== "alquiler" && PLAT[x.k]).filter((x, i, A) => A.findIndex((y) => y.k === x.k) === i).slice(0, 3);
  if (ver.length) return ver.map((x) => `<img src="${PLAT[x.k].i}" alt="" title="${esc(nombrePlat(x.k))}${x.t === "gratis" ? " · gratis" : ""}">`).join("");
  const alq = V.filter((x) => x.t === "alquiler" && x.pr != null).sort((a, b) => a.pr - b.pr)[0];
  return alq ? `<span class="ex-alq">Alquiler ${euros(alq.pr).replace(",00", "")}</span>` : "";
}
function ecard(it) {
  const m = it.m, mia = it.mia;
  const insignia = it._dinero != null ? `<span class="pc-dinero" title="Taquilla en todo el mundo${mia && (mia.taquilla || {}).mundial ? " (Box Office Mojo)" : " (Wikidata)"}">${esc(money(it._dinero))}</span>${it._puesto ? `<span class="pc-puesto">${it._puesto}</span>` : ""}`
    : mia ? scoreBadge(prefs().notaTarjeta === "tuya" ? mia.nota : notaFinal(mia))
    : `<span class="ex-ins">${m ? `<span class="ex-pct nivel-${m.nivel.cls}" title="${esc(m.nivel.txt)} · ${m.pct} % de que te guste">${m.pct}%</span>` : ""}${notaWebsHTML(it)}</span>`;
  const sub = [it.anio, String(it.director || "").split(" / ")[0], it.duracion ? durTxt(it.duracion) : ""].filter(Boolean).join(" · ");
  const etiqueta = it.fuente === "cine" ? `<span class="ex-tag cine">En cines</span>` : it.estreno ? `<span class="ex-tag prox"><b>${+it.estreno.slice(8)}</b>${MESES[+it.estreno.slice(5, 7) - 1].slice(0, 3)}</span>`
    : it.nueva ? `<span class="ex-tag nueva">Nueva</span>` : it.pend ? `<span class="ex-tag pend">Pendiente</span>` : mia ? `<span class="ex-tag vista">Vista</span>` : "";
  const premio = it.fuente === "premio" ? `<span class="ex-premio-s ${it.gano ? "gana" : ""}" title="${it.gano ? "Ganadora" : "Nominada"} ${it.edicion}${it.quien.length ? ` · ${esc(it.quien.slice(0, 2).join(", "))}` : ""}">${estatuilla(S.exp.premio)}<em>${it.gano ? "Ganadora" : "Nominada"}</em></span>${it.gano ? `<span class="ia-marco"></span>` : ""}` : "";
  const href = enlaceDe(it);
  return `<div class="ec ${mia ? "vista" : ""}" ${mia ? `data-open="${mia.id}"` : ""} data-ek="${esc((it.ids || {}).imdb || "")}" ${!mia && !it.plOk && (it.fuente === "premio" || it.fuente === "persona") ? "data-sinpl=\"1\"" : ""}>
    <${href ? `a href="${href}"` : "div"} class="ec-c">${posterHTML({ ...it, poster: it.poster })}${insignia}${etiqueta}${premio}<span class="ec-pl">${mia ? "" : logosDe(it)}</span></${href ? "a" : "div"}>
    ${!mia ? `<span class="ec-acc">${!it.pend && !ro() ? `<button class="ec-mas" data-epend="${esc(it.titulo)}" title="Guardar en pendientes">${icon("bookmark")}</button>` : ""}${typeof botonAListas === "function" ? botonAListas(it).replace('class="icon-btn"', 'class="ec-mas"') : ""}<button class="ec-mas" data-enoint="${esc(it.titulo)}" title="No me interesa: no volver a proponérmela">${icon("eyeoff")}</button></span>` : ""}
    <div class="ec-t">${esc(tit(it))}</div><div class="ec-s">${esc(sub)}${it.fuente === "premio" && it.quien.length ? `<br>${esc(it.quien.slice(0, 2).join(", "))}` : ""}</div></div>`;
}

// «No me interesa»: no se vuelve a proponer en Por ver, Todas, Para ti ni Inicio (localStorage cine.desc, como en Para ti)
function noMeInteresa(it) {
  const k = norm(it.tituloOriginal || it.titulo), d = descartadas();
  d.add(k); if (it.titulo) d.add(norm(it.titulo));
  try { localStorage.setItem("cine.desc", JSON.stringify([...d])); } catch (e) { /* lleno */ }
  toast(`«${it.titulo}» no te la volveremos a proponer`, "eyeoff");
}

// ---------------------------------------------------------------- la nota de las webs en cada carátula
// Media sobre 10 de FilmAffinity, IMDb, Letterboxd, SensaCine, Metacritic y TMDb (como en la ficha). Al principio, la de IMDb que trae el
// catálogo; las carátulas que se ven piden las demás al PC por lotes (/api/notasweb; se guardan una semana).
// Lo guardado está en el almacén común (extras.js notasYa/guardarNotas): la carátula y la ficha leen lo mismo.
const leerNW = (k) => notasGuardadas(k); // (persona y listas)
// Clave: el id de IMDb o, en la cartelera y los estrenos (que solo traen el de FilmAffinity), «fa:<id>».
const META_NW = new Map();
function notaWebsHTML(it) {
  const tt = (it.ids || {}).imdb, k = tt || (it.fa ? "fa:" + it.fa : "");
  if (k.startsWith("fa:") && !META_NW.has(k) && it.titulo) META_NW.set(k, { fa: String(it.fa), t: it.titulo, o: it.original || "", y: it.anio || null });
  const n = notasYa(it), m = mediaWebs(n);
  const viejo = k && notasViejas(n) ? "1" : "";
  if (!m) return `<span class="ex-web vacia" data-nwtt="${esc(k)}" data-nwv="${viejo}"></span>`;
  const webs = websDeN(n).map(([w, v]) => `${w} ${fmt1(v)}`);
  return `<span class="ex-web ${m.n < 2 ? "prov" : ""}" data-nwtt="${esc(k)}" data-nwv="${viejo}" style="--c:${colorNota(m.v)}" data-tip="Nota de las webs: ${fmt1(m.v)} · ${esc(webs.join(" · "))}">${fmt1(m.v)}</span>`;
}
const colorNota = (v) => (v >= 7.5 ? "var(--salida)" : v >= 6.5 ? "#9be3b9" : v >= 5.5 ? "var(--bombilla)" : "var(--telon-2)");
let OBS_NW = null, COLA_NW = new Set(), T_NW = null, PEDIDO_NW = new Set(); // PEDIDO_NW: ya preguntadas en esta visita (aunque no tuvieran nota)
function pedirNotasWeb(raiz) {
  if (STATIC) return; // en la web solo la de IMDb (las demás las pide el PC)
  OBS_NW = OBS_NW || new IntersectionObserver((E) => {
    for (const en of E) if (en.isIntersecting) { OBS_NW.unobserve(en.target); const tt = en.target.dataset.nwtt; if (tt && en.target.dataset.nwv && !PEDIDO_NW.has(tt)) COLA_NW.add(tt); }
    clearTimeout(T_NW); T_NW = setTimeout(vaciarNW, 350);
  }, { rootMargin: "300px" });
  raiz.querySelectorAll("[data-nwtt]").forEach((el) => { if (el.dataset.nwtt && el.dataset.nwv && !PEDIDO_NW.has(el.dataset.nwtt)) OBS_NW.observe(el); }); // solo las que faltan o están viejas
}
let NW_EN_CURSO = false;
async function vaciarNW() {
  if (NW_EN_CURSO || !COLA_NW.size) return;
  NW_EN_CURSO = true;
  const lote = [...COLA_NW].slice(0, 12);
  lote.forEach((t) => { COLA_NW.delete(t); PEDIDO_NW.add(t); });
  try {
    const tts = lote.filter((k) => k.startsWith("tt")), fas = lote.filter((k) => k.startsWith("fa:")).map((k) => META_NW.get(k)).filter(Boolean);
    const pedir = (q) => fetch(`${API}/api/notasweb?${q}`, { signal: AbortSignal.timeout(90000) }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
    const [a, b] = await Promise.all([tts.length ? pedir(`tt=${tts.join(",")}`) : {}, fas.length ? pedir(`fa=${encodeURIComponent(JSON.stringify(fas))}`) : {}]);
    for (const [k, n] of Object.entries({ ...a, ...b })) {
      if (!n) continue;
      const i = n.ids || {}, it = k.startsWith("fa:") ? { fa: k.slice(3), ids: i.imdb ? { imdb: i.imdb } : {} } : { ids: { imdb: k, ...(i.fa ? { filmaffinity: i.fa } : {}) } };
      guardarNotas(it, n);
      for (const el of document.querySelectorAll(`[data-nwtt="${k}"]`)) el.outerHTML = notaWebsHTML(k.startsWith("fa:") ? { fa: k.slice(3) } : { ids: { imdb: k } });
    }
  } catch (e) { /* se queda la de IMDb */ }
  NW_EN_CURSO = false;
  if (COLA_NW.size) setTimeout(vaciarNW, 300);
}

// ---------------------------------------------------------------- cabecera común: Colección · Vistas · Por ver · Todas
function pestanasColeccion(ver) {
  const L = [["vistas", "Vistas", S.db.peliculas.length], ["porver", "Por ver", null], ["todas", "Todas", null]];
  return `<nav class="ex-tabs">${L.map(([k, n, c]) => `<a class="${ver === k ? "on" : ""}" href="#/coleccion?ver=${k}">${n}${c != null ? ` <small>${c}</small>` : ""}</a>`).join("")}</nav>`;
}

// ---------------------------------------------------------------- Por ver y Todas
async function vistaPorVer(v, qs, ver) {
  const e = S.exp, yo = location.hash;
  if (qs.has("q")) e.q = qs.get("q");
  if (qs.has("genre") && qs.get("genre") in JW_GEN) e.generos = [qs.get("genre")];
  if (qs.has("premio")) { e.premio = qs.get("premio"); e.cat = qs.get("cat") || ""; e.gano = qs.get("gano") || ""; }
  if (e.premio) { try { await cargarPremio(e.premio); } catch (er) { e.premio = ""; } }
  const mias = misPlataformas(), pks = new Set(pksActivos());
  const genres = Object.keys(GEN_JW);
  const chk = (id, on, txt) => `<label><input type="checkbox" data-ef="${id}" ${on ? "checked" : ""}>${txt}</label>`;
  const opt = (val, txt, on) => `<option value="${esc(val)}" ${on ? "selected" : ""}>${esc(txt)}</option>`;
  const campo = (txt, id, ops, ancho) => `<label class="cl-f${ancho ? " cl-ancho" : ""}"><span>${txt}</span><select class="select" id="${id}">${ops}</select></label>`;
  const hoyA = new Date().getFullYear() + 2;
  const anios = e.dec ? Array.from({ length: 10 }, (_, i) => +e.dec + 9 - i).filter((a) => a <= hoyA) : Array.from({ length: hoyA - 1919 }, (_, i) => hoyA - i);
  const IMDB_MIN = [8.5, 8, 7.5, 7, 6.5, 6, 5], PCT_MIN = [90, 80, 70, 60, 50];
  const PAISES = Object.entries(PAIS_JW).sort((a, b) => a[1].localeCompare(b[1], "es"));
  v.innerHTML = `
  <div class="page-head ex-head"><div><h1 class="h1">Colección</h1>${pestanasColeccion(ver)}</div></div>
  <div class="col">
    <aside class="col-lado">
      <nav class="col-pest"><a class="on" href="#/coleccion?ver=${ver}">${icon("film")}Películas</a><a href="#/coleccion?t=series">${icon("tv")}Series <small>${S.db.series.length}</small></a></nav>
      <details class="col-filtros" ${matchMedia("(min-width: 861px)").matches ? "open" : ""}><summary>${icon("spark")}Filtros</summary>
        <div class="cl-grupo"><h4>Dónde verla</h4>
          <div class="ex-logos ${!hayFiltroPlat() ? "todas" : ""}">${PLATS_SUSC.map((k) => `<button class="ex-pl ${hayFiltroPlat() && pks.has(k) ? "on" : ""}" data-epk="${k}" title="${esc(nombrePlat(k))}"><img src="${PLAT[k].i}" alt="${esc(nombrePlat(k))}"></button>`).join("")}</div>
          <p class="ex-plat-txt">${e.pk ? `Solo ${esc(e.pk.map(nombrePlat).join(", "))}` : mias.length ? `Tus plataformas: ${esc(mias.map(nombrePlat).join(", "))}` : "Todas. Toca una para ver solo esa"}</p>
          <div class="ex-mias">${mias.length ? `<button class="chip ${!e.pk ? "on" : ""}" id="exMias">Mis plataformas</button>` : ""}${e.pk || mias.length ? `<button class="chip" id="exTodas">Todas</button>` : ""}<button class="chip" id="exElegir">${mias.length ? "Cambiar las mías" : "Guardar mis plataformas"}</button></div>
          <div class="cl-checks">${chk("t-suscripcion", e.tipos.includes("suscripcion"), "Suscripción")}${chk("t-gratis", e.tipos.includes("gratis"), "Gratis")}${chk("t-alquiler", e.tipos.includes("alquiler"), "Alquiler")}</div>
          <div class="cl-checks">${chk("cines", e.cines, "En tus cines")}${chk("prox", e.prox, "Próximos estrenos")}${chk("pend", e.pend, "Mis pendientes")}</div></div>
        <div class="cl-rej">
          ${campo("Género", "exGen", opt("", "Todos", !e.generos.length) + genres.map((g) => opt(GEN_JW[g], GEN_JW[g], e.generos[0] === GEN_JW[g])).join(""), true)}
          ${campo("Década", "exDec", opt("", "Todas", !e.dec) + [2020, 2010, 2000, 1990, 1980, 1970, 1960, 1950, 1940, 1930, 1920].map((d) => opt(d, `${d}s`, String(e.dec) === String(d))).join(""))}
          ${campo("Año", "exAnio", opt("", "Todos", !e.anio) + anios.map((a) => opt(a, a, String(e.anio) === String(a))).join(""))}
          ${campo("Tu % mín.", "exPct", opt(0, "Cualquiera", !e.pct) + PCT_MIN.map((n) => opt(n, `Desde ${n} %`, +e.pct === n)).join(""))}
          ${campo("Nota IMDb mín.", "exImdb", opt(0, "Cualquiera", !e.imdb) + IMDB_MIN.map((n) => opt(n, `Desde ${fmt1(n)}`, +e.imdb === n)).join(""))}
          ${campo("País", "exPais", opt("", "Todos", !e.pais) + PAISES.map(([k, n]) => opt(k, n, e.pais === k)).join(""))}
          ${campo("Duración máx.", "exDur", [[0, "Sin límite"], [90, "1 h 30"], [100, "1 h 40"], [120, "2 h"], [150, "2 h 30"]].map(([n, l]) => opt(n, l, e.dur === n)).join(""))}
          ${campo("Recaudación", "exDinero", opt("", "Ninguna", !e.dinero) + opt("mundial", "Total mundial", e.dinero === "mundial"), true)}
          <div id="exExtra" class="cl-sub"></div>
        </div>
        ${premioFiltroHTML()}
        <div class="cl-checks"><label title="Recaudó al menos 5 veces su presupuesto (y más de 50 M$), o más de 1.000 M$"><input type="checkbox" id="exTaq" ${e.taq ? "checked" : ""}>Taquillazos</label></div>
        <button class="btn btn-sm btn-ghost" id="exLimpiar">Quitar filtros</button>
      </details>
    </aside>
    <div class="col-main">
      <div class="col-barra">
        <label class="search">${icon("search")}<input class="input" id="exQ" placeholder="${ver === "todas" ? "Busca en todo: «Nolan», «Dune», «Zendaya»…" : "Buscar película…"}" value="${esc(e.q)}" autocomplete="off"></label>
        <select class="select" id="exOrden">${[["parati", "Para ti"], ["popular", "Más populares"], ["imdb", "Mejor nota IMDb"], ["nuevas", "Más nuevas"], ["titulo", "Título A–Z"]].map(([k, l]) => `<option value="${k}" ${e.orden === k ? "selected" : ""}>${l}</option>`).join("")}</select>
      </div>
      <div id="exRes"><div class="cargando"><span class="bobina"></span>Buscando en tus plataformas…</div></div>
    </div>
  </div>`;
  // ---- eventos del panel
  const otra = (repinta) => { if (repinta) { render._keep = true; render(); } else pintar(); };
  $$("[data-epk]", v).forEach((b) => (b.onclick = () => {
    const k = b.dataset.epk;
    if (!e.pk || e.pk.length === PLATS_SUSC.length) e.pk = [k]; // desde «todas» o «mis plataformas»: solo la que tocas
    else { e.pk = e.pk.includes(k) ? e.pk.filter((x) => x !== k) : [...e.pk, k]; if (!e.pk.length) e.pk = null; }
    otra(true);
  }));
  const mb = $("#exMias"); if (mb) mb.onclick = () => { e.pk = null; otra(true); };
  const tb = $("#exTodas"); if (tb) tb.onclick = () => { e.pk = PLATS_SUSC.slice(); otra(true); };
  $("#exElegir").onclick = () => elegirPlataformas(() => { e.pk = null; otra(true); });
  $$("[data-ef]", v).forEach((cb) => (cb.onchange = () => { const k = cb.dataset.ef; if (k.startsWith("t-")) { const t = k.slice(2); e.tipos = cb.checked ? [...new Set([...e.tipos, t])] : e.tipos.filter((x) => x !== t); if (!e.tipos.length) e.tipos = ["suscripcion"]; } else e[k] = cb.checked; pintar(); }));
  $("#exGen").onchange = (ev) => { e.generos = ev.target.value ? [ev.target.value] : []; pintar(); };
  $("#exDec").onchange = (ev) => { e.dec = ev.target.value; e.anio = ""; otra(true); };
  $("#exDur").onchange = (ev) => { e.dur = +ev.target.value || 0; pintar(); };
  $("#exAnio").onchange = (ev) => { e.anio = ev.target.value; pintar(); };
  $("#exImdb").onchange = (ev) => { e.imdb = +ev.target.value || 0; pintar(); };
  $("#exPct").onchange = (ev) => { e.pct = +ev.target.value || 0; pintar(); };
  $("#exPais").onchange = (ev) => { e.pais = ev.target.value; pintar(); };
  $("#exDinero").onchange = (ev) => { e.dinero = ev.target.value; pintar(); };
  $("#exTaq").onchange = (ev) => { e.taq = ev.target.checked; pintar(); };
  $("#exOrden").onchange = (ev) => { e.orden = ev.target.value; pintar(); };
  let tq; $("#exQ").oninput = (ev) => { clearTimeout(tq); tq = setTimeout(() => { e.q = ev.target.value.trim(); pintar(); }, 350); };
  $("#exLimpiar").onclick = () => { Object.assign(e, { ...EXP_VACIO, generos: [], temas: [], tipos: ["suscripcion"] }); otra(true); };
  enlazarPremioFiltro(v, otra);
  v.onclick = async (ev) => {
    const b = ev.target.closest("[data-epend]");
    if (b) { ev.preventDefault(); ev.stopPropagation(); const it = (vistaPorVer.items || []).find((x) => x.titulo === b.dataset.epend); if (it) { b.disabled = true; await addPending({ titulo: it.titulo, tituloOriginal: it.tituloOriginal, anio: it.anio, poster: it.poster, ids: it.ids, director: it.director, generos: it.generos, imdbNota: it.imdbNota }, "Desde Por ver"); b.classList.add("on"); } return; }
    const ni = ev.target.closest("[data-enoint]");
    if (ni) { ev.preventDefault(); ev.stopPropagation(); const it = (vistaPorVer.items || []).find((x) => x.titulo === ni.dataset.enoint) || { titulo: ni.dataset.enoint };
      noMeInteresa(it); const c = ni.closest(".ec"); if (c) { c.classList.add("fuera"); setTimeout(() => c.remove(), 260); } return; }
  };

  // ---- resultados
  let seq = 0;
  async function pintar() {
    const mio = ++seq, res = $("#exRes");
    if (!res) return;
    const intensa = clasifXActiva(e); // tema, lugar, basada en, compañías, recaudación o taquillazos: se mira mucho más catálogo
    const filtros = e.generos.length || e.dec || e.anio || e.dur || e.imdb || e.pct || e.pais || e.q || e.premio || e.pk || intensa;
    const aviso = (t) => { const c = $(".cargando", res); if (c && mio === seq) c.innerHTML = `<span class="bobina"></span>${t}`; };
    res.innerHTML = `<div class="cargando"><span class="bobina"></span>${e.premio ? "Buscando las películas del premio…" : intensa ? "Buscando a fondo en el catálogo…" : "Buscando en tus plataformas…"}</div>`;
    const prem = await conjuntoPremio().catch(() => null);
    if (mio !== seq || location.hash !== yo) return;
    let porVer = [];
    if (e.premio && prem) {
      // con un premio elegido: sus películas (no vistas) y, al verse, dónde verlas
      porVer = prem.lista.map((x) => ({ ...x })).filter((x) => !vistaYa(x) && pasaFiltros(x));
      // su nota de IMDb (de los datos de Filora) para afinar tu %
      if (typeof notasImdbIds === "function") { const d = await notasImdbIds(porVer.map((x) => x.ids.imdb).filter(Boolean)).catch(() => ({})); for (const x of porVer) if (d[x.ids.imdb]) x.imdbNota = d[x.ids.imdb]; }
      if (mio !== seq || location.hash !== yo) return;
      if (e.pk) { // has elegido plataformas: solo las que se pueden ver ahí
        let hechas = 0;
        const cola = [...porVer];
        await Promise.all([0, 1, 2, 3].map(async () => {
          for (let x = cola.shift(); x; x = cola.shift()) {
            try { const l = await plataformasPeli({ titulo: x.titulo, anio: x.anio, ids: x.ids }); x.pl = l.map((o) => ({ k: kPlat(o.plataforma), t: o.tipo, pr: o.precio })).filter((o) => o.k); x.plOk = 1; } catch (er) { /* */ }
            hechas++;
            if (mio === seq && hechas % 6 === 0) { const c = $(".cargando", res); if (c) c.innerHTML = `<span class="bobina"></span>Comprobando dónde ver cada una… ${hechas} de ${porVer.length}`; }
          }
        }));
        if (mio !== seq || location.hash !== yo) return;
        porVer = porVer.filter(coincide);
      }
    } else {
      const propias = fuentesPropias().filter((x) => !vistaYa(x) && pasaFiltros(x) && (x.fuente !== "pend" || coincide(x) || !hayFiltroPlat()));
      const pag1 = await catalogo(paramsPorVer());
      const pags = [pag1];
      // normalmente 2 páginas («Para ti» las reordena); con filtros de Wikidata, hasta 6 (600 películas) para encontrar más
      const maxPags = intensa ? 6 : e.orden === "parati" ? 2 : 1;
      while (pags.length < maxPags && pags[pags.length - 1].tras) {
        if (mio !== seq || location.hash !== yo) return;
        aviso(`Buscando a fondo en el catálogo… ${fmtInt(pags.length * 100)} de ${fmtInt(pag1.total)} películas`);
        pags.push(await catalogo(paramsPorVer({ tras: pags[pags.length - 1].tras })));
      }
      if (mio !== seq || location.hash !== yo) return;
      vistaPorVer.total = pag1.total; vistaPorVer.tras = pags[pags.length - 1].tras || null;
      const jw = pags.flatMap((p) => p.items).map(deJW).filter((x) => !vistaYa(x) && pasaFiltros(x) && coincide(x));
      const vistos = new Set(propias.map((x) => norm(x.titulo)));
      porVer = [...propias, ...jw.filter((x) => !vistos.has(norm(x.titulo)))];
    }
    const desc = descartadas();
    porVer = porVer.filter((x) => !desc.has(norm(x.tituloOriginal || x.titulo)) && !vetada(x));
    porVer.forEach(conPct);
    if (e.pct) porVer = porVer.filter((x) => x.m && x.m.pct >= e.pct);
    const base = porVer; // antes de los filtros de Wikidata: de aquí salen las opciones de Tema, Lugar, Productora…
    if (intensa) {
      await clasifX(porVer, (h, t) => aviso(`Mirando temas, compañías y taquilla en Wikidata… ${fmtInt(h)} de ${fmtInt(t)}`)).catch(() => null);
      if (ver === "todas") await clasifVistas();
      if (mio !== seq || location.hash !== yo) return;
      clasificarX(porVer);
      porVer = porVer.filter((x) => pasaClasifX(x, e));
    }
    const orden = { parati: (a, b) => ((b.m || {}).pct ?? 0) - ((a.m || {}).pct ?? 0), imdb: (a, b) => ((b.imdbNota || [])[0] || 0) - ((a.imdbNota || [])[0] || 0),
      nuevas: (a, b) => (b.anio || 0) - (a.anio || 0), titulo: (a, b) => a.titulo.localeCompare(b.titulo, "es"), popular: () => 0 };
    if (e.premio || e.orden !== "popular") porVer.sort(orden[e.orden] || orden.parati);
    if (e.dinero) { porVer.forEach((x) => (x._dinero = dineroX(x))); porVer.sort((a, b) => b._dinero - a._dinero); porVer.forEach((x, i) => (x._puesto = i + 1)); }
    vistaPorVer.items = porVer;
    const quitar = [e.premio ? ["premio", `${PREMIOS_ORDEN.find(([k]) => k === e.premio)[1]}${e.cat ? ` · ${corto(((S.premios[e.premio] || {}).categorias || []).find((c) => c.id === e.cat)?.n || "")}` : ""}${e.gano === "ganadoras" ? " · ganadoras" : " · nominadas"}`] : null,
      ...e.generos.map((g) => ["g:" + g, g]), e.dec ? ["dec", `años ${String(e.dec).slice(2)}`] : null, e.anio ? ["anio", `de ${e.anio}`] : null, e.dur ? ["dur", `hasta ${durTxt(e.dur)}`] : null, e.imdb ? ["imdb", `IMDb ≥ ${fmt1(e.imdb)}`] : null,
      e.pct ? ["pct", `tu % ≥ ${e.pct}`] : null, e.pais ? ["pais", PAIS_JW[e.pais] || e.pais] : null, ...e.temas.map((t) => ["t:" + t, t]), e.lugar ? ["lugar", `en ${e.lugar}`] : null,
      e.basada ? ["basada", basadaTxt(e.basada)] : null, e.prod ? ["prod", `producida por ${empNombre(e.prod)}`] : null, e.dist ? ["dist", `distribuida por ${empNombre(e.dist)}`] : null,
      e.dinero ? ["dinero", "recaudación: total mundial"] : null, e.taq ? ["taq", "taquillazos"] : null, e.q && ver !== "todas" ? ["q", `«${e.q}»`] : null].filter(Boolean);
    const chipsQuitar = quitar.length ? `<div class="chips cl-activos">${quitar.map(([k, t]) => `<button class="chip on cl-quita" data-equita="${esc(k)}">${esc(t)} ×</button>`).join("")}</div>` : "";
    const donde = e.premio ? "" : ` · en ${pksActivos().length > 4 ? `${pksActivos().length} plataformas` : pksActivos().map(nombrePlat).join(", ")}`;
    let html = "";
    if (ver === "todas") {
      // Todas: las que viste (tu colección con los mismos filtros) y las que te faltan
      const persona = e.q && e.q.length >= 3 ? await personaDe(e.q) : null;
      if (mio !== seq || location.hash !== yo) return;
      const vistasBase = S.db.peliculas.filter((p) => enPremio(p) && (!e.q || [p.titulo, p.tituloOriginal, p.director, ...(p.reparto || []).map((x) => x.n)].some((x) => x && norm(x).includes(norm(e.q)))) && pasaFiltros({ ...p, imdbNota: notaImdb(p) }, false));
      vistaPorVer.vistasBase = vistasBase;
      let vistas = vistasBase.filter((p) => !intensa || pasaClasifX({ ...p, mia: p }, e)).sort((a, b) => (notaFinal(b) ?? 0) - (notaFinal(a) ?? 0));
      if (e.dinero) { vistas.sort((a, b) => dineroX({ mia: b }) - dineroX({ mia: a })); vistas = vistas.map((p, i) => ({ ...p, _dinero: dineroX({ mia: p }), _puesto: i + 1 })); }
      let faltan = porVer;
      vistaPorVer.persona = persona;
      // la misma película por dos caminos (su filmografía y el catálogo o tus cines): una sola vez
      const primera = (t) => String(t || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)[0] || "";
      const igual = (x, y) => (x.ids && y.ids && x.ids.imdb && x.ids.imdb === y.ids.imdb) || norm(x.titulo) === norm(y.titulo) || (x.anio && x.anio === y.anio && primera(x.titulo) === primera(y.titulo));
      if (persona) {
        let pf = persona.faltan.map((x) => ({ ...x }));
        if (intensa) { await clasifX(pf).catch(() => null); if (mio !== seq || location.hash !== yo) return; clasificarX(pf); pf = pf.filter((x) => pasaClasifX(x, e)); }
        faltan = pf.concat(porVer.filter((x) => !pf.some((y) => igual(x, y))));
        if (e.dinero) { faltan.forEach((x) => (x._dinero = dineroX(x))); faltan.sort((a, b) => b._dinero - a._dinero); faltan.forEach((x, i) => (x._puesto = i + 1)); }
      }
      html = `${chipsQuitar}${persona ? `<div class="ex-persona"><a href="#/persona?q=${persona.q}">${esc(persona.nombre)}</a> · has visto <b>${persona.vistas}</b> de sus <b>${persona.total}</b> películas</div>` : ""}
        ${filtros ? `<h3 class="ex-h">Has visto <small>${vistas.length}</small></h3>${vistas.length ? `<div class="ex-rej">${vistas.slice(0, 60).map((p) => ecard({ ...p, mia: S.db.peliculas.find((y) => y.id === p.id) || p })).join("")}</div>${vistas.length > 60 ? `<p class="ex-vermas"><a href="#/coleccion?ver=vistas">Ver las ${vistas.length} en Vistas</a></p>` : ""}` : `<p class="dim">Ninguna con estos filtros.</p>`}`
          : `<h3 class="ex-h">Has visto <small>${vistas.length} · tus mejores notas · <a href="#/coleccion?ver=vistas">ver todas</a></small></h3><div class="ex-tira">${vistas.slice(0, 14).map((p) => ecard({ ...p, mia: p })).join("")}</div>`}
        <h3 class="ex-h">Te faltan <small>${faltan.length}${donde}</small></h3>${faltan.length ? `<div class="ex-rej">${faltan.slice(0, 90).map(ecard).join("")}</div>` : `<p class="dim">Ninguna con estos filtros.</p>`}`;
    } else {
      const portada = !filtros && e.orden === "parati";
      html = `${portada ? `<div id="exFilas"></div>` : ""}
        <h3 class="ex-h">${e.premio ? (e.gano === "ganadoras" ? "Ganadoras que te faltan" : "Nominadas que te faltan") : "Por ver"} <small>${porVer.length}${vistaPorVer.total && !e.premio ? ` de ${fmtInt(vistaPorVer.total)}` : ""}${donde}${e.orden === "parati" ? " · por tu %" : ""}</small></h3>
        ${chipsQuitar}
        ${porVer.length ? `<div class="ex-rej">${porVer.slice(0, 150).map(ecard).join("")}</div>` : `<div class="empty"><div class="h2">Nada por aquí</div>Prueba con otras plataformas o quita algún filtro.</div>`}
        ${!e.premio && vistaPorVer.tras ? `<div class="more"><button class="btn" id="exMas">Cargar más del catálogo</button></div>` : ""}`;
    }
    res.innerHTML = html;
    $$("[data-equita]", res).forEach((b) => (b.onclick = () => { const k = b.dataset.equita;
      if (k === "premio") Object.assign(e, { premio: "", cat: "", gano: "" }); else if (k.startsWith("g:")) e.generos = e.generos.filter((x) => x !== k.slice(2));
      else if (k.startsWith("t:")) e.temas = e.temas.filter((x) => x !== k.slice(2)); else e[k] = EXP_VACIO[k];
      otra(true); }));
    const mas = $("#exMas");
    if (mas) mas.onclick = async () => {
      mas.disabled = true; mas.textContent = "Cargando…";
      const d = await catalogo(paramsPorVer({ tras: vistaPorVer.tras }));
      vistaPorVer.tras = d.tras;
      const nuevas = d.items.map(deJW).filter((x) => !vistaYa(x) && pasaFiltros(x) && coincide(x) && !vistaPorVer.items.some((y) => norm(y.titulo) === norm(x.titulo))).map(conPct);
      vistaPorVer.items.push(...nuevas);
      $(".ex-rej:last-of-type", res).insertAdjacentHTML("beforeend", nuevas.map(ecard).join(""));
      pedirNotasWeb(res);
      if (d.tras) { mas.disabled = false; mas.textContent = "Cargar más del catálogo"; } else mas.remove();
    };
    // «Cargar más» solo al llegar abajo (hasta 6 páginas; luego, con el botón)
    if (mas) { let n = 0; const ob = new IntersectionObserver((E) => { if (E[0].isIntersecting && !mas.disabled && n < 6 && document.body.contains(mas)) { n++; mas.click(); } }, { rootMargin: "600px" }); ob.observe(mas); }
    if ($("#exFilas")) pintarFilas();
    completarTarjetas(res);
    pedirNotasWeb(res);
    opcionesWD(base, mio);
  }
  // Tema, Lugar, Basada en, Productora y Distribuidora: de las películas cargadas (y en Todas, también de las que viste)
  async function opcionesWD(base, mio) {
    const box = $("#exExtra"); if (!box) return;
    if (!box.innerHTML) box.innerHTML = `<p class="cl-cargando cl-ancho"><span class="bobina"></span>Cargando temas y compañías…</p>`;
    await clasifX(base).catch(() => null);
    if (ver === "todas") await clasifVistas();
    if (mio !== seq || !box.isConnected) return;
    const propias = ver === "todas" && CLF.datos ? (vistaPorVer.vistasBase || []).map((p) => CLF.datos.porPeli.get(p.id)).filter(Boolean) : [];
    const D = clasificarX(base, propias);
    box.innerHTML = D.conWd ? clasifXHTML(D, e) : "";
    const ft = $("#exTema", box); if (ft) ft.onchange = () => { e.temas = ft.value ? [ft.value] : []; pintar(); };
    for (const [id, k] of [["exLugar", "lugar"], ["exBasada", "basada"], ["exProd", "prod"], ["exDist", "dist"]]) { const x = $("#" + id, box); if (x) x.onchange = () => { e[k] = x.value; pintar(); }; }
  }
  // la clasificación de tu colección (la de Vistas), para «Has visto» en Todas
  async function clasifVistas() {
    if (CLF.datos) return;
    try { const r = await cargarClasif(); CLF.raw = r; CLF.datos = clasificar(r); } catch (er) { /* sin Wikidata */ }
  }
  // ---- portada: tus cines y los próximos estrenos (las recién llegadas a tus plataformas están en Para ti)
  async function pintarFilas() {
    const box = $("#exFilas"); if (!box) return;
    const cines = [...fuentesPropias().filter((x) => x.fuente === "cine"), ...((S.est && S.est.estrenos) || []).filter((x) => x.fecha > todayISO()).slice(0, 10).map((x) => ({ titulo: x.titulo, tituloOriginal: x.original, anio: +x.fecha.slice(0, 4), poster: x.poster, generos: x.generos || [], director: x.director, fa: x.fa, ids: { filmaffinity: x.fa }, faNota: x.faNota, estreno: x.fecha, fuente: "prox" }))]
      .filter((x) => !vistaYa(x)).map(conPct).slice(0, 14);
    if (!document.body.contains(box)) return;
    box.innerHTML = cines.length ? `<h3 class="ex-h">En tus cines y próximos estrenos</h3><div class="ex-tira">${cines.map(ecard).join("")}</div>` : "";
    pedirNotasWeb(box);
    vistaPorVer.items = [...(vistaPorVer.items || []), ...cines];
  }
  pintar();
}
// «Recién llegadas a tus plataformas» (Para ti): las novedades de la semana, de más a menos %
async function recienLlegadas(n = 14) {
  const nov = await fetch(`${API_WEB}/api/novedades?pk=${pksActivos().join(",")}&dias=7`, { signal: AbortSignal.timeout(25000) }).then((r) => (r.ok ? r.json() : [])).catch(() => []);
  const desc = descartadas();
  return nov.map(deJW).filter((x) => !vistaYa(x) && !desc.has(norm(x.tituloOriginal || x.titulo)) && !vetada(x)).map(conPct).sort((a, b) => ((b.m || {}).pct ?? 0) - ((a.m || {}).pct ?? 0)).slice(0, n);
}
// las películas de un premio o de una persona no traen plataformas (y alguna, tampoco cartel): se piden al verse
let OBS_EX = null;
function completarTarjetas(raiz) {
  const pend = [...raiz.querySelectorAll(".ec[data-ek]:not(.vista)")].filter((el) => !el.dataset.pl && (el.dataset.sinpl || el.querySelector(".ec-c .ph")));
  OBS_EX = OBS_EX || new IntersectionObserver((E) => E.forEach(async (en) => {
    if (!en.isIntersecting) return;
    OBS_EX.unobserve(en.target);
    const el = en.target, it = [...(vistaPorVer.items || []), ...((vistaPorVer.persona || {}).faltan || [])].find((x) => (x.ids || {}).imdb === el.dataset.ek || tit(x) === el.querySelector(".ec-t").textContent);
    if (!it) return;
    // cartel que falta o que no carga (Wikimedia): el de IMDb
    setTimeout(() => { if (it.ids && it.ids.imdb && el.querySelector(".ec-c .ph") && typeof posterWeb === "function") posterWeb({ ids: it.ids }).then((r) => { if (r && r.poster) { it.poster = r.poster; const c = el.querySelector(".ec-c .ph"); if (c) c.outerHTML = `<img src="${esc(r.poster)}" alt="" loading="lazy" referrerpolicy="no-referrer">`; } }); }, it.poster ? 1500 : 0);
    if (!el.dataset.sinpl || it.plOk) return;
    try {
      const l = await plataformasPeli({ titulo: it.titulo, anio: it.anio, ids: it.ids });
      it.pl = l.map((x) => ({ k: kPlat(x.plataforma), t: x.tipo, pr: x.precio })).filter((x) => x.k);
      el.dataset.pl = "1";
      const c = el.querySelector(".ec-pl"); if (c) c.innerHTML = logosDe(it);
      if (S.exp.pk && !coincide(it)) el.hidden = true; // has elegido plataformas y ahí no está
    } catch (er) { /* sin JustWatch */ }
  }), { rootMargin: "200px" });
  pend.forEach((el) => OBS_EX.observe(el));
}
// «Villeneuve» → su filmografía: las que viste y las que te faltan (Wikidata, con caché)
const PERS_EX = new Map();
async function personaDe(q) {
  const k = norm(q);
  if (PERS_EX.has(k)) return PERS_EX.get(k);
  const p = (async () => {
    const r = await buscarWeb(q).catch(() => null);
    const x = ((r && r.personas) || []).find((y) => norm(y.nombre).includes(k) || k.split(" ").every((w) => norm(y.nombre).includes(w)));
    if (!x) return null;
    const Q = await qPorImdb(x.imdb).catch(() => null);
    if (!Q) return null;
    const L = (await filmografiaRapida(Q)).filter((f) => f.anio && f.anio <= new Date().getFullYear() && (f.roles || []).some((r) => PAPELES_PROPIOS.has(r)));
    const faltan = [], vistas = [];
    for (const f of L) { const it = { titulo: f.t, anio: f.anio, ids: { wikidata: f.q, ...(f.i ? { imdb: f.i } : {}) }, director: (f.roles || []).includes("Dirección") ? x.nombre : "", fuente: "persona" }; (vistaYa(it) ? vistas : faltan).push(it); }
    if (typeof notasImdbLista === "function") { const T = faltan.map((y) => ({ i: y.ids.imdb, y })); await notasImdbLista(T).catch(() => {}); for (const t of T) if (t.imdb) t.y.imdbNota = t.imdb; }
    const lote = await cartelesWiki(L.map((f) => f.w).filter(Boolean)).catch(() => ({}));
    for (const it of faltan) { const f = L.find((y) => y.q === it.ids.wikidata); if (f && f.w && lote[f.w]) it.poster = lote[f.w]; }
    // fuera cortos y rarezas: solo lo que tiene al menos 1.500 votos en IMDb (o cartel)
    const conocidas = faltan.filter((y) => (y.imdbNota && y.imdbNota[1] >= 1500) || (!y.imdbNota && y.poster));
    return { nombre: x.nombre, q: Q, total: L.length, vistas: vistas.length, faltan: conocidas.map(conPct).sort((a, b) => ((b.m || {}).pct ?? 0) - ((a.m || {}).pct ?? 0)) };
  })();
  PERS_EX.set(k, p);
  p.catch(() => PERS_EX.delete(k));
  return p;
}
