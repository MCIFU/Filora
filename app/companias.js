/* ============================================================
   Filora · compañías: productoras, distribuidoras y plataformas
   #/compania?q=Q… (o ?n=Nombre)  ·  #/companias (directorio)  ·  «Tus compañías» (también en Estadísticas › Mis gustos)
   Wikidata: P272 productora, P750 distribuidora, P571 fundación, P112 fundadores, P159 sede, P749 matriz, P127 propietario,
   P355 filiales, P154 logotipo, P856 web. En España, el ICAA (campo espana de cada película de tu colección, que
   rellena Filora del PC: server.py completar_icaa → tools/icaa.py).
   ============================================================ */

// el directorio: las principales de EE. UU., las plataformas, España y Europa
const COMP_GRUPOS = [
  ["majors", "Los grandes estudios de Hollywood", "Las cinco majors de hoy (Disney, Warner, Universal, Paramount y Sony) con sus sellos históricos, más MGM y Lionsgate.",
    [["Q126399", "Warner Bros."], ["Q168383", "Universal Pictures"], ["Q159846", "Paramount Pictures"], ["Q186941", "Columbia Pictures"], ["Q191224", "Walt Disney Pictures"],
      ["Q434841", "20th Century Studios"], ["Q179200", "Metro-Goldwyn-Mayer"], ["Q17076072", "Lionsgate"], ["Q219400", "United Artists"], ["Q267282", "RKO Pictures"]]],
  ["sellos", "Sellos y productoras de Hollywood", "Estudios de animación, franquicias y productoras que trabajan con las majors.",
    [["Q127552", "Pixar"], ["Q367466", "Marvel Studios"], ["Q242446", "Lucasfilm"], ["Q192557", "DreamWorks"], ["Q500088", "DreamWorks Animation"], ["Q79202", "New Line Cinema"],
      ["Q621364", "Legendary Pictures"], ["Q457893", "Amblin Entertainment"], ["Q16984664", "Blumhouse"], ["Q28252", "Plan B"], ["Q622668", "Village Roadshow"], ["Q622848", "Castle Rock"]]],
  ["indies", "Independientes de EE. UU.", "Las que se llevan los Óscar sin ser un gran estudio: cine de autor, terror de prestigio y festivales.",
    [["Q16248298", "A24"], ["Q30603559", "Neon"], ["Q649649", "Focus Features"], ["Q953040", "Searchlight Pictures"], ["Q1320443", "Sony Pictures Classics"], ["Q465449", "Miramax"],
      ["Q16242963", "Annapurna Pictures"], ["Q3843364", "Magnolia Pictures"], ["Q2910457", "IFC Films"], ["Q632323", "Summit Entertainment"], ["Q891732", "Orion Pictures"]]],
  ["streaming", "Plataformas", "Producen y, sobre todo, compran derechos: en Wikidata figuran como distribuidoras de miles de títulos.",
    [["Q907311", "Netflix"], ["Q4740868", "Amazon MGM Studios"], ["Q4740856", "Prime Video"], ["Q62446736", "Apple TV"], ["Q54958752", "Disney+"], ["Q23633", "HBO"],
      ["Q1630304", "Hulu"], ["Q16928132", "Movistar Plus+"], ["Q3072105", "Filmin"], ["Q693730", "Mubi"]]],
  ["prodES", "Productoras españolas", "Las que más cine español levantan, con las televisiones (obligadas por ley a invertir en cine) a la cabeza.",
    [["Q5696776", "Atresmedia Cine"], ["Q5641909", "Telecinco Cinema"], ["Q54829", "RTVE"], ["Q1324070", "El Deseo"], ["Q6024105", "Morena Films"], ["Q80177162", "Tornasol"],
      ["Q123377036", "MOD Producciones"], ["Q3100842", "Mediapro"], ["Q41594791", "Kowalski Films"], ["Q114187914", "Atípica Films"], ["Q115489844", "Nostromo Pictures"],
      ["Q20908857", "Bambú Producciones"], ["Q78631420", "Sogecine"], ["Q112769571", "Castelao"], ["Q2429494", "Televisió de Catalunya"]]],
  ["distES", "Distribuidoras en España", "Las que estrenan en los cines españoles. Las majors distribuyen con filiales propias (Warner Bros. España, Disney Iberia, Sony, Universal).",
    [["Q122158517", "A Contracorriente"], ["Q3392176", "Filmax"], ["Q108169003", "Wanda Visión"], ["Q128811757", "BTeam Pictures"], ["Q108851412", "Tripictures"],
      ["Q107711658", "DeAPlaneta"], ["Q107009153", "Alta Films"], ["Q131697405", "Vértice 360"], ["Q1323594", "Walt Disney Studios Motion Pictures"], ["Q40266137", "Sony Pictures Releasing"]]],
  ["europa", "Europa", "Los grandes de Francia, Reino Unido, Italia, Alemania y Dinamarca.",
    [["Q2450848", "StudioCanal"], ["Q913462", "Gaumont"], ["Q1544011", "Pathé"], ["Q2060840", "Working Title"], ["Q5448886", "Film4"], ["Q971446", "BBC Film"],
      ["Q301092", "Aardman"], ["Q191158", "Zentropa"], ["Q1891982", "Nordisk Film"], ["Q564960", "Constantin Film"], ["Q3304113", "Medusa Film"], ["Q3929491", "Rai Cinema"],
      ["Q1375196", "EuropaCorp"], ["Q605307", "Les Films du Losange"], ["Q3567885", "Why Not Productions"], ["Q2864822", "Arte France Cinéma"]]],
];
const COMP_MAX = 1500; // películas que se cargan como mucho (las más conocidas): Netflix o Universal tienen miles

// ---------------------------------------------------------------- nombres de empresa
// «Warner Bros Entertainment España, S.L.» y «Warner Bros.» son la misma: se comparan sin las palabras de relleno
const EMP_RELLENO = new Set("the pictures picture entertainment espana spain iberia international internacional films film distribution distribucion distribuidora studios studio cinema cine producciones produccions productions production company motion group grupo sa sl slu sau inc llc ltd limited media home video releasing de del la el y and co corp corporation".split(" "));
const palabrasEmp = (n) => String(n || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").split(" ").filter((w) => w && !EMP_RELLENO.has(w));
function mismaEmpresa(a, b) {
  const A = palabrasEmp(a), B = palabrasEmp(b);
  if (!A.length || !B.length) return false;
  const [c, l] = A.length <= B.length ? [A, B] : [B, A];
  return c.every((w) => l.includes(w));
}
const enlaceEmp = (n, q) => `<a href="#/compania?${q ? `q=${q}` : `n=${encodeURIComponent(n)}`}">${esc(n)}</a>`;
const eurosCp = (v) => (v == null ? "–" : v >= 1e6 ? `${(v / 1e6).toLocaleString("es-ES", { maximumFractionDigits: 1 })} M€` : `${fmtInt(Math.round(v))} €`);

const anioWD = (t) => { const m = /^[+]?(-?\d{1,4})-/.exec(t || ""); return m ? +m[1] : null; };

// una compañía por su nombre (ICAA, Box Office Mojo…): la primera de Wikidata que sea una empresa
async function resolverCompania(nombre) {
  const k = "qcomp." + palabrasEmp(nombre).join("_"), hit = cacheLeer(k, 60);
  if (hit) return hit;
  const pruebas = [...new Set([nombre, palabrasEmp(nombre).join(" ")])].filter(Boolean);
  for (const t of pruebas) {
    const s = await wdApi({ action: "wbsearchentities", search: t, language: "es", uselang: "es", type: "item", limit: "10" }).catch(() => ({}));
    const L = s.search || [];
    const ok = L.find((x) => /compa[ñn][ií]a|empresa|estudio|productora|distribuidora|company|studio|film|cine|televisi|television|broadcaster|streaming|distribut|media|label/i.test(x.description || "") && mismaEmpresa(x.label || "", nombre))
      || L.find((x) => /compa[ñn][ií]a|empresa|estudio|productora|distribuidora|company|studio|distribut/i.test(x.description || ""));
    if (ok) { cacheGuardar(k, ok.id); return ok.id; }
  }
  return null;
}

// ---------------------------------------------------------------- datos de Wikidata
// nombres en español (o inglés) de varias entidades en una sola consulta SPARQL
async function etiquetasWD(ids) {
  const L = [...new Set(ids)].filter((q) => /^Q\d+$/.test(q || ""));
  const out = {};
  for (let i = 0; i < L.length; i += 200) {
    const filas = await sparqlRapido(`SELECT ?x (SAMPLE(?es) AS ?a) (SAMPLE(?en) AS ?b) (SAMPLE(?mu) AS ?c) WHERE { VALUES ?x { ${L.slice(i, i + 200).map((q) => "wd:" + q).join(" ")} }
      OPTIONAL { ?x rdfs:label ?es FILTER(LANG(?es) = "es") } OPTIONAL { ?x rdfs:label ?en FILTER(LANG(?en) = "en") } OPTIONAL { ?x rdfs:label ?mu FILTER(LANG(?mu) = "mul") } } GROUP BY ?x`).catch(() => []);
    for (const f of filas) { const n = (f.a || f.b || f.c || {}).value; if (n) out[qDe(f.x.value)] = n; }
  }
  return out;
}
// ---------------------------------------------------------------- velocidad
// Copias grandes (películas, premios, carteles de cada compañía) en IndexedDB: localStorage se llena enseguida
// con 1.500 películas por compañía y entonces no guardaba nada. Si la copia ha caducado se usa igual y se renueva detrás.
const CP_IDB = (() => {
  let db = null;
  const abrir = () => db || (db = new Promise((ok, mal) => {
    try { const r = indexedDB.open("filora-cp", 1); r.onupgradeneeded = () => r.result.createObjectStore("c"); r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); }
    catch (e) { mal(e); }
  }).catch(() => null));
  const tx = async (modo, fn) => { const d = await abrir(); if (!d) return null; return new Promise((ok) => { try { const r = fn(d.transaction("c", modo).objectStore("c")); r.onsuccess = () => ok(r.result || null); r.onerror = () => ok(null); } catch (e) { ok(null); } }); };
  return { leer: (k) => tx("readonly", (o) => o.get(k)), guardar: (k, v) => tx("readwrite", (o) => o.put({ t: Date.now(), v }, k)) };
})();
// las copias de antes (en localStorage) ya no se usan: fuera, que ocupaban sitio
try { for (const k of Object.keys(localStorage)) if (/^filora\.x\.(cfilmo1|cpremios1|ccart)\./.test(k)) localStorage.removeItem(k); } catch (e) { /* */ }
// lo mismo pedido dos veces (al pasar el ratón por el enlace y al abrir la página) = una sola carga
const CP_MEM = new Map();
const cpMemo = (k, fn) => { if (!CP_MEM.has(k)) { const p = fn(); CP_MEM.set(k, p); p.catch(() => CP_MEM.delete(k)); } return CP_MEM.get(k); };
// con copia (aunque haya caducado: se renueva detrás); sin copia, se carga
async function cpCopia(k, dias, cargar) {
  const c = await CP_IDB.leer(k);
  const nueva = () => cargar().then((v) => { if (v) CP_IDB.guardar(k, v); return v; });
  if (c && c.v) { if (Date.now() - c.t > dias * 864e5) nueva().catch(() => {}); return c.v; }
  return nueva();
}
// en el PC, server.py lo prepara en paralelo y con copia en disco (tools/companias.py)
async function cpServidor(q, parte) {
  if (STATIC) throw new Error("sin servidor");
  const r = await fetch(`${API}/api/compania?q=${q}&parte=${parte}`);
  const d = r.ok ? await r.json() : {};
  if (!d.ok) throw new Error(d.error || "sin datos");
  return d.ok;
}
// WDQS a veces se queda 30-40 s con una consulta que suele tardar 2: si a los 7 s no ha respondido, se repite
// (otra dirección: un comentario al final) y gana la primera
function sparqlRapido(q, ms = 7000) {
  return new Promise((ok, mal) => {
    let fallos = 0, n = 1, listo = false;
    const una = (qq) => sparqlWD(qq).then((r) => { if (!listo) { listo = true; ok(r); } }, (e) => { if (++fallos >= n && !listo) { listo = true; mal(e); } });
    una(q);
    setTimeout(() => { if (!listo) { n = 2; una(q + "\n#2"); } }, ms);
  });
}

// la ficha de la compañía (todo por SPARQL: la API de Wikidata limita antes)
function datosCompania(q) { return cpMemo("d." + q, () => datosCompania0(q)); }
async function datosCompania0(q) {
  const k = "cdatos1." + q, hit = cacheLeer(k, 14);
  if (hit) return hit;
  try { const I = await cpServidor(q, "datos"); if (I) { cacheGuardar(k, I); return I; } } catch (e) { /* lo hace el navegador */ }
  const lab = (v) => `OPTIONAL { ${v} rdfs:label ?es FILTER(LANG(?es) = "es") } OPTIONAL { ${v} rdfs:label ?en FILTER(LANG(?en) = "en") } OPTIONAL { ${v} rdfs:label ?mu FILTER(LANG(?mu) = "mul") }`;
  const [props, yo, hijas] = await Promise.all([
    sparqlRapido(`SELECT ?p ?v (SAMPLE(?es) AS ?a) (SAMPLE(?en) AS ?b) (SAMPLE(?mu) AS ?c) WHERE {
      VALUES ?p { wdt:P571 wdt:P576 wdt:P112 wdt:P159 wdt:P17 wdt:P749 wdt:P127 wdt:P355 wdt:P31 wdt:P154 wdt:P856 } wd:${q} ?p ?v . ${lab("?v")} } GROUP BY ?p ?v`),
    sparqlRapido(`SELECT (SAMPLE(?es) AS ?a) (SAMPLE(?en) AS ?b) (SAMPLE(?mu) AS ?c) (SAMPLE(?des) AS ?d1) (SAMPLE(?den) AS ?d2) (SAMPLE(?wes) AS ?w1) (SAMPLE(?wen) AS ?w2) WHERE {
      ${lab(`wd:${q}`)} OPTIONAL { wd:${q} schema:description ?des FILTER(LANG(?des) = "es") } OPTIONAL { wd:${q} schema:description ?den FILTER(LANG(?den) = "en") }
      OPTIONAL { ?x1 schema:about wd:${q} ; schema:isPartOf <https://es.wikipedia.org/> ; schema:name ?wes } OPTIONAL { ?x2 schema:about wd:${q} ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?wen } }`),
    sparqlRapido(`SELECT ?v (SAMPLE(?es) AS ?a) (SAMPLE(?en) AS ?b) (SAMPLE(?mu) AS ?c) WHERE { ?v wdt:P749 wd:${q} . ${lab("?v")} } GROUP BY ?v LIMIT 80`).catch(() => []),
  ]);
  const Y = yo[0] || {}, val = (o, k2) => (o[k2] ? o[k2].value : null);
  const nombre = val(Y, "a") || val(Y, "b") || val(Y, "c");
  if (!nombre && !props.length) return null;
  const P = (id) => props.filter((f) => f.p.value.endsWith("/" + id));
  const ents = (id) => P(id).map((f) => ({ q: qDe(f.v.value), n: val(f, "a") || val(f, "b") || val(f, "c") })).filter((x) => x.n && /^Q\d+$/.test(x.q));
  const fecha = (id) => P(id).map((f) => f.v.value).sort()[0] || null;
  const matriz = ents("P749");
  const filiales = [...ents("P355"), ...hijas.map((f) => ({ q: qDe(f.v.value), n: val(f, "a") || val(f, "b") || val(f, "c") }))].filter((x, i, A) => x.n && A.findIndex((y) => y.q === x.q) === i);
  const logo = P("P154")[0];
  const I = {
    q, nombre: nombre || q, desc: val(Y, "d1") || val(Y, "d2") || "",
    alias: [val(Y, "a"), val(Y, "b")].filter(Boolean),
    tipo: ents("P31").map((x) => x.n).slice(0, 2),
    fundada: fecha("P571"), cierre: fecha("P576"),
    fundadores: ents("P112"), sede: ents("P159").map((x) => x.n), pais: ents("P17").map((x) => x.n),
    matriz, duenos: ents("P127").filter((x) => !matriz.some((y) => y.q === x.q)),
    filiales: filiales.sort((a, b) => a.n.localeCompare(b.n, "es")),
    logo: logo ? fotoCommons(decodeURIComponent(logo.v.value.split("/").pop()), 500) : null,
    web: (P("P856")[0] || { v: {} }).v.value || null,
    wikiEs: val(Y, "w1"), wikiEn: val(Y, "w2"),
  };
  cacheGuardar(k, I);
  return I;
}
// el primer párrafo de su artículo de Wikipedia (español y, si no, inglés)
async function resumenCompania(I) {
  for (const [dom, t] of [["es", I.wikiEs], ["en", I.wikiEn]]) {
    if (!t) continue;
    try {
      const d = await wdApi({ action: "query", prop: "extracts", exintro: "1", explaintext: "1", redirects: "1", titles: t }, `${dom}.wikipedia.org`);
      const p = Object.values((d.query || {}).pages || {})[0];
      const txt = ((p && p.extract) || "").trim();
      if (txt) return { txt, dom, t };
    } catch (e) { /* sin conexión */ }
  }
  return null;
}

// sus películas (producidas y distribuidas): solo películas, las más conocidas primero si son miles.
// Por partes: alTop recibe enseguida las CP_TOP más conocidas (para pintar ya) y luego llega el resto.
const CP_TOP = 60;
function filmografiaCompania(q, alTop) {
  const p = cpMemo("f." + q, () => cpCopia("cfilmo2." + q, 7, () => filmografiaCompania0(q, (r) => { const m = CP_MEM.get("ft." + q); if (m) m.ok(r); })));
  if (alTop) {
    if (!CP_MEM.has("ft." + q)) { let ok; const pr = new Promise((r) => (ok = r)); pr.ok = ok; CP_MEM.set("ft." + q, pr); }
    CP_MEM.get("ft." + q).then(alTop);
  }
  return p;
}
async function filmografiaCompania0(q, alTop) {
  // en el PC: las primeras y el resto, a la vez, al servidor
  if (!STATIC) {
    const top = cpServidor(q, "top").then((r) => { alTop(r); return r; });
    top.catch(() => {});
    try { return await cpServidor(q, "filmo"); } catch (e) { /* lo hace el navegador */ }
  }
  const tipos = [...WD_FILM].map((x) => "wd:" + x).join(" ");
  const filas = await sparqlRapido(`SELECT ?f ?rol (SAMPLE(?s) AS ?sl) WHERE { VALUES (?prop ?rol) { (wdt:P272 "p") (wdt:P750 "d") } ?f ?prop wd:${q} .
    ?f wdt:P31 ?t . VALUES ?t { ${tipos} } OPTIONAL { ?f wikibase:sitelinks ?s } } GROUP BY ?f ?rol`, 12000);
  const M = new Map();
  for (const b of filas) { const f = qDe(b.f.value), x = M.get(f) || { q: f, roles: [], sl: b.sl ? +b.sl.value : 0 }; if (!x.roles.includes(b.rol.value)) x.roles.push(b.rol.value); M.set(f, x); }
  const todas = [...M.values()].sort((a, b) => b.sl - a.sl);
  const base = { total: todas.length, prod: todas.filter((x) => x.roles.includes("p")).length, dist: todas.filter((x) => x.roles.includes("d")).length };
  const L = todas.slice(0, COMP_MAX);
  if (!L.length) return { ...base, L: [] };
  // año, IMDb, dirección (con su nombre) y títulos: primero las más conocidas; el resto en lotes de 150, 3 a la vez
  const primeras = await detallesCp(L.slice(0, CP_TOP));
  alTop({ ...base, L: primeras, parcial: L.length > CP_TOP });
  const lotes = [];
  for (let i = CP_TOP; i < L.length; i += 150) lotes.push(L.slice(i, i + 150));
  const trozos = new Array(lotes.length);
  let sig = 0;
  await Promise.all(Array.from({ length: Math.min(3, lotes.length) }, async () => { while (sig < lotes.length) { const i = sig++; trozos[i] = await detallesCp(lotes[i]).catch(() => []); } }));
  return { ...base, L: [...primeras, ...trozos.flat()] };
}
async function detallesCp(T) {
  const datos = await sparqlRapido(`SELECT ?f (MIN(?a) AS ?anio) (SAMPLE(?i) AS ?imdb) (SAMPLE(?es) AS ?tes) (SAMPLE(?en) AS ?ten) (SAMPLE(?mu) AS ?tmu) (SAMPLE(?wn) AS ?w)
      (GROUP_CONCAT(DISTINCT ?dd; separator="|") AS ?dirs) WHERE { VALUES ?f { ${T.map((x) => "wd:" + x.q).join(" ")} }
      OPTIONAL { ?f wdt:P577 ?d BIND(YEAR(?d) AS ?a) } OPTIONAL { ?f wdt:P345 ?i }
      OPTIONAL { ?f rdfs:label ?es FILTER(LANG(?es) = "es") } OPTIONAL { ?f rdfs:label ?en FILTER(LANG(?en) = "en") } OPTIONAL { ?f rdfs:label ?mu FILTER(LANG(?mu) = "mul") }
      OPTIONAL { ?wa schema:about ?f ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?wn }
      OPTIONAL { ?f wdt:P57 ?di . ?di rdfs:label ?dn FILTER(LANG(?dn) = "en") BIND(CONCAT(STRAFTER(STR(?di), "entity/"), "=", ?dn) AS ?dd) } } GROUP BY ?f`);
  const D = new Map(datos.map((b) => [qDe(b.f.value), b]));
  const val = (b, k) => (b && b[k] ? b[k].value : null);
  const out = [];
  for (const x of T) {
    const b = D.get(x.q), w = val(b, "w");
    const t = val(b, "tes") || val(b, "ten") || val(b, "tmu") || (w || "").replace(/\s*\((?:\d{4} )?film\)$/i, "");
    if (!t) continue;
    const dirs = val(b, "dirs") ? b.dirs.value.split("|").map((s) => { const [dq, ...n] = s.split("="); return { q: dq, n: n.join("=") }; }).slice(0, 3) : [];
    out.push({ q: x.q, t, anio: val(b, "anio") ? +b.anio.value : null, i: val(b, "imdb"), sl: x.sl, roles: x.roles, dirs, w });
  }
  return out;
}

// nombres de premios en español e inglés (clasePremio mira los dos), con caché por premio
async function nombresPremio(ids) {
  const C = cacheLeer("npremio1", 60) || {}, L = [...new Set(ids)].filter((q) => !C[q]);
  const lotes = [];
  for (let i = 0; i < L.length; i += 250) lotes.push(L.slice(i, i + 250));
  await Promise.all(lotes.map(async (T) => {
    const filas = await sparqlRapido(`SELECT ?x (SAMPLE(?es) AS ?a) (SAMPLE(?en) AS ?b) WHERE { VALUES ?x { ${T.map((q) => "wd:" + q).join(" ")} }
      OPTIONAL { ?x rdfs:label ?es FILTER(LANG(?es) = "es") } OPTIONAL { ?x rdfs:label ?en FILTER(LANG(?en) = "en") } } GROUP BY ?x`).catch(() => []);
    for (const f of filas) C[qDe(f.x.value)] = { es: (f.a || {}).value || "", en: (f.b || {}).value || "" };
  }));
  if (L.length) cacheGuardar("npremio1", C);
  return C;
}
// premios y candidaturas de sus películas (solo los que cuentan: clasePremio de extras.js)
function premiosCompania(q) { return cpMemo("p." + q, () => cpCopia("cpremios2." + q, 14, () => premiosCompania0(q))); }
async function premiosCompania0(q) {
  let filas, N;
  try {
    // en el PC: filas y nombres de una vez desde el servidor
    const r = await cpServidor(q, "premios");
    filas = r.filas; N = Object.fromEntries(Object.entries(r.nombres).map(([k, [es, en]]) => [k, { es, en }]));
  } catch (e) {
    // sin nombres en la consulta (con rdfs:label tardaba más de un minuto); los nombres, aparte y una vez por premio
    filas = (await sparqlRapido(`SELECT ?f ?pr ?g WHERE { { ?f wdt:P272 wd:${q} } UNION { ?f wdt:P750 wd:${q} }
      { ?f wdt:P166 ?pr BIND(1 AS ?g) } UNION { ?f wdt:P1411 ?pr BIND(0 AS ?g) } }`)).map((b) => [qDe(b.f.value), qDe(b.pr.value), b.g.value === "1" ? 1 : 0]);
    N = await nombresPremio(filas.map((x) => x[1]));
  }
  const vistos = new Set(), lista = [];
  for (const [f, pr, g1] of filas) {
    const g = !!g1, n = N[pr];
    if (!n || !(n.es || n.en)) continue;
    const c = clasePremio(n.es + " | " + n.en);
    if (c === "basura" || c === "menor") continue;
    const key = `${f}|${pr}`;
    if (vistos.has(key + "|1") || (!g && vistos.has(key + "|0"))) continue;
    if (g && vistos.has(key + "|0")) { const i = lista.findIndex((x) => x.oq === f && x.pr === pr); if (i >= 0) lista.splice(i, 1); }
    vistos.add(key + (g ? "|1" : "|0"));
    lista.push({ oq: f, pr, n: n.es || n.en, g, f: c });
  }
  return lista;
}
// al pasar el ratón por un enlace a una compañía (150 ms), se empieza a cargar: al pulsar ya está en camino
function precargarCompania(q) {
  if (!/^Q\d+$/.test(q || "") || CP_MEM.has("f." + q)) return;
  datosCompania(q).catch(() => {}); filmografiaCompania(q).catch(() => {}); premiosCompania(q).catch(() => {});
}
{
  let t = null;
  document.addEventListener("pointerover", (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#/compania?q="]');
    clearTimeout(t);
    if (a) t = setTimeout(() => precargarCompania((/q=(Q\d+)/.exec(a.getAttribute("href")) || [])[1]), 150);
  }, { passive: true });
  document.addEventListener("touchstart", (e) => { const a = e.target.closest && e.target.closest('a[href^="#/compania?q="]'); if (a) precargarCompania((/q=(Q\d+)/.exec(a.getAttribute("href")) || [])[1]); }, { passive: true });
}

// ---------------------------------------------------------------- tus compañías (de tu colección)
// cada película vista con id de Wikidata → sus productoras y distribuidoras; y las distribuidoras en España del ICAA
async function tusCompanias() {
  const P = S.db.peliculas.filter((p) => p.ids && /^Q\d+$/.test(p.ids.wikidata || ""));
  // por película y guardado (IndexedDB, 30 días): al añadir una película solo se pregunta por ella
  const c = await CP_IDB.leer("tuscomp3"), porPeli = c && c.v && Date.now() - c.t < 30 * 864e5 ? c.v : {};
  const nuevas = P.filter((p) => !porPeli[p.ids.wikidata]);
  if (nuevas.length) {
    const lotes = [];
    for (let i = 0; i < nuevas.length; i += 200) lotes.push(nuevas.slice(i, i + 200));
    // distribuidoras: sin las de otros países (Wikidata apunta también la de Hungría, la de Japón…)
    const res = await Promise.all(lotes.map((L) => sparqlRapido(`SELECT ?f ?c ?rol WHERE { VALUES ?f { ${L.map((p) => "wd:" + p.ids.wikidata).join(" ")} }
      { ?f wdt:P272 ?c BIND("p" AS ?rol) } UNION { ?f p:P750 ?st . ?st ps:P750 ?c . OPTIONAL { ?st pq:P17 ?pa } FILTER(!BOUND(?pa) || ?pa IN (wd:Q30, wd:Q29, wd:Q145)) BIND("d" AS ?rol) } }`).then((r) => [L, r], () => [L, null])));
    for (const [L, r] of res) {
      if (!r) continue; // ese lote falló: se vuelve a pedir la próxima vez
      for (const p of L) porPeli[p.ids.wikidata] = [];
      for (const b of r) porPeli[qDe(b.f.value)].push([qDe(b.c.value), b.rol.value]);
    }
    CP_IDB.guardar("tuscomp3", porPeli);
  }
  const filas = P.flatMap((p) => (porPeli[p.ids.wikidata] || []).map(([cq, rol]) => [p.ids.wikidata, cq, rol]));
  const porQ = new Map(P.map((p) => [p.ids.wikidata, p]));
  const C = new Map();
  for (const [f, c, rol] of filas) {
    const p = porQ.get(f); if (!p) continue;
    const x = C.get(c) || { q: c, P: new Set(), p: 0, d: 0 };
    if (!x.P.has(p)) x.P.add(p);
    x[rol]++;
    C.set(c, x);
  }
  const L = [...C.values()].map((x) => { const notas = [...x.P].map((p) => p.nota).filter((n) => n != null); return { ...x, n: x.P.size, media: notas.length ? mean(notas) : null }; })
    .sort((a, b) => b.n - a.n);
  // nombres de compañías: guardados 60 días; solo se piden los que falten
  const nombres = cacheLeer("cpnom1", 60) || {}, faltanN = L.slice(0, 80).map((x) => x.q).filter((q) => !nombres[q]);
  if (faltanN.length) { Object.assign(nombres, await etiquetasWD(faltanN)); cacheGuardar("cpnom1", nombres); }
  for (const x of L) x.nombre = nombres[x.q] || "";
  // fuera las tiendas y servicios de alquiler digital (iTunes, Microsoft Store…), que Wikidata apunta como distribuidoras;
  // y una sola entrada por nombre (Wikidata tiene a veces dos «Warner Bros. Pictures»)
  const unidas = new Map();
  for (const x of L) {
    if (!x.nombre || TIENDAS.test(x.nombre)) continue;
    const k = x.nombre.toLowerCase(), y = unidas.get(k);
    if (!y) { unidas.set(k, x); continue; }
    for (const p of x.P) y.P.add(p);
    y.p += x.p; y.d += x.d;
  }
  const Lu = [...unidas.values()].map((x) => { const notas = [...x.P].map((p) => p.nota).filter((n) => n != null); return { ...x, n: x.P.size, media: notas.length ? mean(notas) : null }; }).sort((a, b) => b.n - a.n);
  // distribuidoras en España (ICAA), por nombre
  const ES = new Map();
  for (const p of S.db.peliculas) {
    const e = p.espana; if (!e || !e.dist) continue;
    for (const n of e.dist.slice(0, 1)) {
      const k = palabrasEmp(n).join(" "); if (!k) continue;
      const x = ES.get(k) || { nombre: n, P: [], esp: 0 };
      x.P.push(p); x.esp += e.esp || 0;
      ES.set(k, x);
    }
  }
  const es = [...ES.values()].map((x) => { const notas = x.P.map((p) => p.nota).filter((n) => n != null); return { ...x, n: x.P.length, media: notas.length ? mean(notas) : null }; }).sort((a, b) => b.n - a.n);
  return { prod: Lu.filter((x) => x.p), dist: Lu.filter((x) => x.d), todas: Lu, es, conIcaa: S.db.peliculas.filter((p) => p.espana && p.espana.id).length, total: S.db.peliculas.length };
}
const TIENDAS = /itunes|microsoft store|google play|amazon video|vudu|xfinity|fandango|youtube|redbox|playstation|xbox|rakuten|\bchili\b|\btubi\b|pluto tv|universal subscription|kanopy|hoopla|\bplex\b|apple tv app|cinema now|cinemanow/i;
// las listas de «Tus compañías» (directorio y Estadísticas)
function tusCompaniasHTML(T, n = 10) {
  const fila = (x, i, cuenta) => `<li><span class="cpt-n">${i + 1}</span>${x.q ? enlaceEmp(x.nombre, x.q) : enlaceEmp(x.nombre)}<span class="cpt-c">${cuenta(x)}</span>${x.media != null ? scoreBadge(x.media) : "<span></span>"}</li>`;
  const pelis = (x) => `${x.n} ${x.n === 1 ? "película" : "películas"}`;
  const bloque = (titulo, pie, L, cuenta = pelis) => (L.length ? `<section class="cpt-b"><h3 class="pz-h3">${titulo}</h3>${pie ? `<p class="cpt-pie">${pie}</p>` : ""}<ol class="cpt-l">${L.slice(0, n).map((x, i) => fila(x, i, cuenta)).join("")}</ol></section>` : "");
  const mejores = T.todas.filter((x) => x.n >= 4 && x.media != null).sort((a, b) => b.media - a.media);
  return `<div class="cpt">
    ${bloque("Productoras que más has visto", "Según Wikidata, de las películas de tu colección", T.prod)}
    ${bloque("Distribuidoras", "Quién las distribuye (en EE. UU. o en el mundo, según Wikidata)", T.dist)}
    ${bloque("Quién te las trajo a España", T.conIcaa ? `Distribuidora en España según el ICAA · ${T.conIcaa} de tus ${T.total} películas` : "", T.es, (x) => `${pelis(x)}${x.esp ? ` · ${fmtInt(x.esp)} espectadores` : ""}`)}
    ${bloque("Las que mejor te tratan", "Tu media en las compañías con 4 películas o más", mejores)}
    ${!T.es.length && !STATIC ? `<p class="dim cpt-nota">Las distribuidoras en España (ICAA) se van completando solas en cada actualización de Filora.</p>` : ""}
  </div>`;
}
async function pintarTusCompanias(box, n = 10) {
  if (!box) return;
  box.innerHTML = `<div class="pz-cargando">Buscando las compañías de tus películas…</div>`;
  try {
    const T = await tusCompanias();
    if (!box.isConnected) return;
    box.innerHTML = T.todas.length || T.es.length ? tusCompaniasHTML(T, n) : `<p class="dim">Aún no hay datos de compañías de tus películas.</p>`;
    return T;
  } catch (e) { if (box.isConnected) box.innerHTML = `<p class="dim">No se ha podido consultar Wikidata ahora mismo.</p>`; }
}

// ---------------------------------------------------------------- piezas de la página
const rolesTxt = (x) => (x.roles.includes("p") && x.roles.includes("d") ? "Producción y distribución" : x.roles.includes("d") ? "Distribución" : "Producción");
const CP_ORDEN = { fama: ["Más conocidas", (a, b) => b.sl - a.sl], anio: ["Más recientes", (a, b) => (b.anio || 0) - (a.anio || 0)], antiguas: ["Más antiguas", (a, b) => (a.anio || 9999) - (b.anio || 9999)],
  webs: ["Nota de las webs", (a, b) => webV(b) - webV(a)], tu: ["Para ti", PZ_ORDEN.tu[1]] };
const CP = {
  premio: (M, x) => { const r = M.porPeli && M.porPeli.get(x.q); return r ? `<span class="pz-gana ${r.g ? "" : "cand"}" title="${esc(r.txt)}">${estatuilla(r.f)}</span>` : ""; },
  carta: (M, x) => `<div class="pz-pc ${x.m ? "vista" : ""}" ${abrirX(x)}><span class="pz-pc-c">${cartelP(x)}${PZ.insignia(x)}${CP.premio(M, x)}</span>
    <b>${esc(x.t)}</b><small class="pz-pc-a">${x.anio || ""}${PZ.webs(x)}</small><small class="pz-pj">${esc([x.dirs.map((d) => d.n).slice(0, 2).join(" y "), M.ambas && x.roles.length === 1 && x.roles[0] === "d" ? "Distribución" : ""].filter(Boolean).join(" · "))}</small></div>`,
  cifras: (M) => {
    const F = M.F, V = M.vistas || [];
    const c = [[F ? fmtInt(F.total) : "…", "Películas", ""], F && F.prod && F.dist ? [fmtInt(F.prod), "Producidas", ""] : null, F && F.prod && F.dist ? [fmtInt(F.dist), "Distribuidas", ""] : null,
      F ? [fmtInt(V.length), "Has visto", "c-vis"] : null, M.media != null ? [fmt1(M.media), "Tu media", "c-med"] : null, M.webMedia != null ? [fmt1(M.webMedia), "Las webs", ""] : null,
      M.PR ? [fmtInt(M.PR.filter((x) => x.g).length), "Premios", "c-pre"] : null].filter(Boolean);
    return `<div class="pz-cifras">${c.map(([b, s, cls]) => `<div class="${cls}"><b>${b}</b><span>${s}</span></div>`).join("")}</div>`;
  },
  tu: (M) => {
    if (!M.L) return "";
    const V = M.vistas, sig = M.faltan[0], n = M.L.length, pv = n ? Math.max(V.length ? 1 : 0, Math.round((100 * V.length) / n)) : 0;
    const webV_ = V.map(webV).filter(Boolean), dif = M.media != null && webV_.length ? M.media - mean(webV_) : null;
    return `<div class="pz-tu"><div class="pz-tu-f">${V.length ? `Has visto <b>${V.length}</b> de sus <b>${fmtInt(M.F.total)}</b> películas` : `Aún no has visto ninguna de sus <b>${fmtInt(M.F.total)}</b> películas`}</div>
      <div class="pz-barra" title="${pv} %"><i style="width:${pv}%"></i></div>
      <dl class="pz-tu-dl">${M.media != null ? `<div><dt>Tu media</dt><dd>${scoreBadge(M.media)}${dif != null ? `<span class="dim">${Math.abs(dif) < 0.15 ? "como las webs" : `${dif > 0 ? "+" : "−"}${fmt1(Math.abs(dif))} frente a las webs`}</span>` : ""}</dd></div>` : ""}
        ${V[0] && V[0].m.nota != null ? `<div><dt>La que más te gustó</dt><dd><a href="javascript:void 0" ${abrirX(V[0])}>${esc(V[0].t)}</a> ${notaDe(V[0])}</dd></div>` : ""}
        ${V.length > 2 && V[V.length - 1].m.nota != null ? `<div><dt>La que menos</dt><dd><a href="javascript:void 0" ${abrirX(V[V.length - 1])}>${esc(V[V.length - 1].t)}</a> ${notaDe(V[V.length - 1])}</dd></div>` : ""}
        ${sig ? `<div><dt>${V.length ? "La siguiente para ti" : "Para empezar"}</dt><dd><a href="javascript:void 0" ${abrirX(sig)}>${esc(sig.t)}</a> ${matchTag(sig.pct, sig.crit)}</dd></div>` : ""}</dl></div>`;
  },
  // películas por década (o por año, si su historia cabe en 30 años): una barra por tramo; al pulsarla, filtra
  tramo: (M) => { const A = M.L.map((x) => x.anio).filter((a) => a && a <= new Date().getFullYear() + 1); return A.length && Math.max(...A) - Math.min(...A) <= 30 ? 1 : 10; },
  decadas: (M) => {
    const u = CP.tramo(M), D = new Map();
    for (const x of M.L) if (x.anio && x.anio <= new Date().getFullYear() + 1) { const d = Math.floor(x.anio / u) * u; D.set(d, (D.get(d) || 0) + 1); }
    if (D.size < 2) return "";
    const ini = Math.min(...D.keys()), fin = Math.max(...D.keys()), L = [];
    for (let d = ini; d <= fin; d += u) L.push([d, D.get(d) || 0]);
    const max = Math.max(...L.map((x) => x[1])), cada = u === 1 ? Math.ceil(L.length / 12) : 1;
    const nombre = (d) => (u === 1 ? String(d) : `los años ${d}`);
    return `<div class="cp-dec" title="Películas por ${u === 1 ? "año" : "década"}${M.F.total > M.L.length ? ` (de las ${fmtInt(M.L.length)} más conocidas)` : ""}">${L.map(([d, n], i) => `<button class="${M.st.dec === d ? "on" : ""}" data-cpdec="${d}" title="${n} en ${nombre(d)}"${n ? "" : " disabled"}><i style="height:${n ? Math.max(4, Math.round((100 * n) / max)) : 0}%"></i><span>${i % cada === 0 || M.st.dec === d ? (u === 1 ? `’${String(d).slice(2)}` : String(d)) : ""}</span></button>`).join("")}</div>`;
  },
  pelis: (M, st) => {
    if (!M.L) return `<div class="pz-cargando">Cargando sus películas…</div>`;
    if (!M.L.length) return `<p class="dim">Wikidata no tiene películas suyas como productora ni como distribuidora.</p>`;
    const R = st.rol, hoy = new Date().getFullYear(), u = CP.tramo(M);
    let F = M.L.filter((x) => (!R || x.roles.includes(R)) && (!st.dec || (x.anio && Math.floor(x.anio / u) * u === st.dec))
      && (st.ver === "vistas" ? x.m : st.ver === "faltan" ? !x.m && !(x.anio > hoy) : true));
    F = F.sort((CP_ORDEN[st.orden] || CP_ORDEN.fama)[1]);
    const n = F.length, tope = st.tope || 60;
    const seg = (k, opc) => `<div class="seg">${opc.map(([v, l]) => `<button class="${(st[k] || "") === v ? "on" : ""}" data-cpst="${k}" data-v="${v}">${l}</button>`).join("")}</div>`;
    const cuenta = (f) => M.L.filter(f).length;
    return `<div class="pb-ffil cp-fil">
        ${M.ambas ? seg("rol", [["", `Todas · ${fmtInt(M.L.length)}`], ["p", `Producidas · ${fmtInt(cuenta((x) => x.roles.includes("p")))}`], ["d", `Distribuidas · ${fmtInt(cuenta((x) => x.roles.includes("d")))}`]]) : ""}
        ${seg("ver", [["", "Todas"], ["vistas", `Vistas · ${M.vistas.length}`], ["faltan", "Te faltan"]])}
        <label class="pb-orden">Ordenar <select class="select" id="cpOrden">${Object.entries(CP_ORDEN).map(([k, [l]]) => `<option value="${k}" ${st.orden === k ? "selected" : ""}>${l}</option>`).join("")}</select></label></div>
      ${CP.decadas(M)}
      ${st.dec ? `<p class="cp-filtro">${u === 1 ? `En ${st.dec}` : `Años ${st.dec}`} · ${n} ${n === 1 ? "película" : "películas"} <button class="chip" data-cpdec="${st.dec}">Quitar ${icon("x")}</button></p>` : ""}
      ${n ? `<div class="pz-rej">${F.slice(0, tope).map((x) => CP.carta(M, x)).join("")}</div>` : `<p class="dim">No hay ninguna con estos filtros.</p>`}
      ${n > tope ? `<button class="pz-mas pz-ver" data-cpmas="1">Ver ${Math.min(60, n - tope)} más · quedan ${fmtInt(n - tope)}</button>` : ""}
      ${M.F.parcial ? `<p class="pz-cargando cp-nota">Cargando el resto de sus películas…</p>` : M.F.total > M.L.length ? `<p class="dim cp-nota">Se muestran las ${fmtInt(M.L.length)} más conocidas de sus ${fmtInt(M.F.total)} películas en Wikidata.</p>` : ""}`;
  },
  directores: (M) => {
    if (!M.L) return `<div class="pz-cargando">Cargando…</div>`;
    const D = M.dirs;
    if (!D.length) return `<p class="dim">Sin datos de dirección.</p>`;
    return `<p class="cp-pie">Quién ha dirigido más películas suyas${M.F.total > M.L.length ? ` (entre las ${fmtInt(M.L.length)} más conocidas)` : ""}.</p>
      <div class="cp-dirs">${D.slice(0, 30).map((d) => `<a class="cp-dir" href="#/persona?q=${d.q}">${fotoPersona({ n: d.n }, 200)}<b>${esc(d.n)}</b>
        <small>${d.c} ${d.c === 1 ? "película" : "películas"}${d.v ? ` · has visto ${d.v}` : ""}</small>${d.media != null ? `<small>Tu media ${fmt1(d.media)}</small>` : ""}
        <small class="cp-dir-t">${esc(d.L.slice(0, 3).map((x) => x.t).join(" · "))}</small></a>`).join("")}</div>`;
  },
  premios: (M) => {
    if (!M.PR) return `<div class="pz-cargando">Buscando los premios de sus películas…</div>`;
    if (!M.PR.length) return `<p class="dim">Sin premios importantes registrados en Wikidata para sus películas.</p>`;
    const fams = familiasPremios(M.PR).filter((g) => g.f !== "menor" && g.f !== "honor");
    const porF = new Map();
    for (const x of M.PR) { const y = porF.get(x.oq) || { q: x.oq, g: 0, n: 0, L: [] }; y.n++; if (x.g) { y.g++; y.L.push(x.n); } porF.set(x.oq, y); }
    const peli = (q) => (M.L || []).find((x) => x.q === q);
    const top = [...porF.values()].filter((y) => peli(y.q)).sort((a, b) => b.g - a.g || b.n - a.n).slice(0, 12);
    const oscar = M.PR.filter((x) => x.f === "oscar" && /best picture|mejor pel[ií]cula/i.test(x.n));
    return `<div class="pz-estante">${fams.map((g) => `<div class="${g.g ? "gana" : ""}"><span class="pi">${estatuillaDe(g.f)}</span><b>${g.g || g.n}</b><span>${esc(g.nombre)}<small>${g.g ? `ganados · ${g.n} candidaturas` : g.n === 1 ? "candidatura" : "candidaturas"}</small></span></div>`).join("")}</div>
      ${oscar.length ? `<h3 class="pz-h3">Óscar a la mejor película</h3><p class="cp-oscar">${oscar.sort((a, b) => b.g - a.g).map((x) => { const p = peli(x.oq); return p ? `<a href="javascript:void 0" ${abrirX(p)} class="${x.g ? "gana" : ""}">${esc(p.t)}${p.anio ? ` <span class="dim">${p.anio}</span>` : ""}${x.g ? " · ganó" : ""}</a>` : ""; }).filter(Boolean).join("")}</p>` : ""}
      <h3 class="pz-h3">Sus películas más premiadas</h3>
      <table class="pb-tabla cp-tp"><thead><tr><th>Año</th><th>Película</th><th class="r">Premios</th><th class="r">Candidaturas</th></tr></thead><tbody>
      ${top.map((y) => { const p = peli(y.q); return `<tr ${abrirX(p)}><td>${p.anio || ""}</td><td><b>${esc(p.t)}</b><small>${esc([...new Set(y.L.map(corto))].slice(0, 3).join(" · "))}</small></td><td class="r">${y.g}</td><td class="r">${y.n}</td></tr>`; }).join("")}</tbody></table>
      <p class="dim cp-nota">Solo los premios que cuentan (Óscar, Goya, festivales, sindicatos, crítica de referencia…), según Wikidata.</p>`;
  },
  espana: (M) => {
    const E = M.es;
    if (!E.length) return `<p class="dim">Ninguna de tus películas figura en el ICAA con esta compañía.</p>`;
    const esp = E.reduce((t, x) => t + (x.e.esp || 0), 0), rec = E.reduce((t, x) => t + (x.e.rec || 0), 0);
    return `<div class="cp-es-top"><div><b>${E.length}</b><span>de tus películas</span></div>${esp ? `<div><b>${fmtInt(esp)}</b><span>espectadores en España</span></div>` : ""}${rec ? `<div><b>${eurosCp(rec)}</b><span>recaudación en España</span></div>` : ""}</div>
      <table class="pb-tabla cp-es"><thead><tr><th>Estreno</th><th>Película</th><th>Papel</th><th class="r">Espectadores</th><th class="r">Recaudación</th><th>Tú</th></tr></thead><tbody>
      ${E.sort((a, b) => (b.e.esp || 0) - (a.e.esp || 0)).map((x) => `<tr data-open="${x.p.id}"><td>${x.e.estreno ? fechaPg(x.e.estreno) : x.p.anio || ""}</td><td><b>${esc(x.p.titulo)}</b></td><td>${esc(x.rol)}</td><td class="r">${x.e.esp ? fmtInt(x.e.esp) : "—"}</td><td class="r">${x.e.rec ? eurosCp(x.e.rec) : "—"}</td><td>${x.p.nota != null ? scoreBadge(x.p.nota) : ""}</td></tr>`).join("")}</tbody></table>
      <p class="dim cp-nota">Datos del catálogo del ICAA (Ministerio de Cultura) de las películas que has visto: distribuidora en España, productoras con su porcentaje, espectadores y recaudación.</p>`;
  },
  sobre: (M) => {
    const I = M.I;
    const bio = M.bio === undefined ? `<div class="pz-cargando">Leyendo su historia…</div>` : M.bio ? `<div class="ps-bio cp-bio">${M.bio.txt.split(/\n+/).filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join("")}</div>
      <p class="dim cp-nota">De <a href="https://${M.bio.dom}.wikipedia.org/wiki/${encodeURIComponent(M.bio.t.replace(/ /g, "_"))}" target="_blank" rel="noopener">Wikipedia${M.bio.dom === "en" ? " en inglés" : ""}</a>.</p>` : `<p class="dim">Wikipedia no tiene un artículo sobre ella.</p>`;
    const familia = [I.matriz.length && ["Pertenece a", I.matriz], I.duenos.length && ["Propietarios", I.duenos], I.filiales.length && [`Filiales y sellos · ${I.filiales.length}`, I.filiales]].filter(Boolean);
    return `${bio}${familia.length ? `<h3 class="pz-h3">Su familia</h3><dl class="pgc-dl cp-fam">${familia.map(([t, L]) => `<div><dt>${t}</dt><dd>${L.map((x) => enlaceEmp(x.n, x.q)).join(" · ")}</dd></div>`).join("")}</dl>` : ""}`;
  },
};

function cpFicha(M, st) {
  const I = M.I;
  const T = [["pelis", "Películas", M.F && fmtInt(M.F.total)], ...(M.S && M.S.length ? [["series", "Series", fmtInt(M.S.length)]] : []), ["dirs", "Directores", M.dirs && M.dirs.length ? M.dirs.length : ""], ["premios", "Premios", M.PR && M.PR.length ? `${M.PR.filter((x) => x.g).length} / ${M.PR.length}` : ""],
    ...(M.es.length ? [["espana", "En España", M.es.length]] : []), ["sobre", "Su historia"]];
  if (!st.tab && M.F && !M.F.total && M.S && M.S.length) st.tab = "series"; // una cadena sin películas: sus series
  if (!T.some(([k]) => k === st.tab)) st.tab = "pelis";
  const fund = anioWD(I.fundada), cierre = anioWD(I.cierre), hoy = new Date().getFullYear();
  const dl = [fund && ["Fundada", `${fund}${!cierre ? ` <span class="dim">· hace ${hoy - fund} años</span>` : ""}`], cierre && ["Cerró", String(cierre)],
    I.fundadores.length && ["Fundadores", I.fundadores.map((x) => `<a href="#/persona?q=${x.q}">${esc(x.n)}</a>`).join(", ")],
    I.sede.length && ["Sede", esc(I.sede.join(", "))], I.pais.length && ["País", esc(I.pais.join(", "))],
    I.matriz.length && ["Pertenece a", I.matriz.map((x) => enlaceEmp(x.n, x.q)).join(", ")],
    I.duenos.length && ["Propietario", I.duenos.slice(0, 3).map((x) => enlaceEmp(x.n, x.q)).join(", ")]].filter(Boolean);
  const cuerpo = {
    pelis: () => (M.L ? `${M.conocida.length ? `<h3 class="pz-h3">Conocida por</h3><div class="pz-tira">${M.conocida.slice(0, 6).map((x) => CP.carta(M, x)).join("")}</div>` : ""}
      ${CP.tu(M)}<h3 class="pz-h3">Sus películas</h3>${CP.pelis(M, st)}` : `<div class="pz-cargando">Cargando sus películas…</div>`),
    series: () => seriesPanelHTML(M.S, st, "compania", I.nombre), // seriesde.js
    dirs: () => CP.directores(M), premios: () => CP.premios(M), espana: () => CP.espana(M), sobre: () => CP.sobre(M),
  }[st.tab]();
  const ini = esc(I.nombre.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join(""));
  return `<div class="pb pz pzb cpb"><aside class="pzb-lado">
      <div class="cp-logo">${I.logo ? `<img src="${esc(I.logo)}" alt="${esc(I.nombre)}" referrerpolicy="no-referrer" onerror="this.outerHTML='<b>${ini}</b>'">` : `<b>${ini}</b>`}</div>
      <h1 class="pz-nombre">${esc(I.nombre)}</h1><div class="pz-ofi">${esc(M.oficio)}</div>
      ${I.desc ? `<p class="cp-desc">${esc(I.desc)}</p>` : ""}
      <dl class="pzb-dl">${dl.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join("")}</dl>
      ${CP.cifras(M)}
      ${I.filiales.length ? `<h3 class="pz-h3">Filiales y sellos</h3><p class="cp-fil-l">${I.filiales.slice(0, 14).map((x) => enlaceEmp(x.n, x.q)).join("")}${I.filiales.length > 14 ? `<a href="javascript:void 0" data-cptab="sobre">y ${I.filiales.length - 14} más</a>` : ""}</p>` : ""}
      <div class="links pz-links">${I.web ? `<a class="ext" href="${esc(I.web)}" target="_blank" rel="noopener">${icon("globe")}Web oficial</a>` : ""}${I.wikiEs || I.wikiEn ? `<a class="ext" href="https://${I.wikiEs ? "es" : "en"}.wikipedia.org/wiki/${encodeURIComponent((I.wikiEs || I.wikiEn).replace(/ /g, "_"))}" target="_blank" rel="noopener"><span class="logo" style="background:#4b4573">W</span>Wikipedia</a>` : ""}<a class="ext" href="https://www.wikidata.org/wiki/${I.q}" target="_blank" rel="noopener">${icon("ext")}Wikidata</a></div>
      <a class="cp-volver" href="#/companias">${icon("layers")}Todas las compañías</a></aside>
    <div class="pzb-main">${pzTabs(st, T).replace(/data-pzt=/g, "data-cptab=")}<div class="pz-panel">${cuerpo}</div></div></div>`;
}

// ---------------------------------------------------------------- la página de una compañía
S.compania_ = S.compania_ || {};
VIEWS.compania = async (v, qs) => {
  v.innerHTML = `<div class="cargando"><span class="bobina"></span>Buscando la compañía…</div>`;
  const h0 = location.hash, aqui = () => location.hash === h0 && v.isConnected;
  let q = qs.get("q");
  const nombre = qs.get("n");
  if (!/^Q\d+$/.test(q || "") && nombre) q = await resolverCompania(nombre).catch(() => null);
  if (!aqui()) return;
  if (!/^Q\d+$/.test(q || "")) {
    // sin Wikidata: lo que diga tu colección (ICAA)
    const E = espanaDe(nombre || "");
    v.innerHTML = `<div class="pb pz cpb-solo"><h1 class="pz-nombre">${esc(nombre || "Compañía")}</h1><p class="dim">Wikidata no la tiene (o no con ese nombre).</p>
      ${E.length ? `<h3 class="pz-h3">En España</h3>${CP.espana({ es: E })}` : ""}<p><a class="btn btn-sm" href="#/companias">${icon("layers")}Todas las compañías</a></p></div>`;
    v.onclick = null;
    return;
  }
  if (S.compania_.q !== q) S.compania_ = { q, tab: qs.get("t") || "", rol: "", ver: "", orden: "fama", dec: null, tope: 60 };
  const st = S.compania_;
  // todo a la vez: ficha, películas (las más conocidas llegan antes) y premios
  const M = { I: null, q, st, F: null, L: null, PR: null, S: null, bio: undefined, es: [], oficio: "" };
  const mia = indiceColeccion();
  const prep = (F) => F.L.map((x) => ({ ...x, roles: [...x.roles], dirs: x.dirs || [], m: mia(x.i, x.t) }));
  let completa = false;
  const datosP = datosCompania(q);
  const filmoP = filmografiaCompania(q, (top) => { if (completa || !aqui()) return; M.F = top; M.L = prep(top); calcular(); notasYCarteles(); programar(); });
  const premP = premiosCompania(q), seriesP = seriesDe(q, "compania");
  filmoP.catch(() => {}); premP.catch(() => {}); datosP.catch(() => {}); seriesP.catch(() => {});
  // mientras llega la ficha: el nombre y el logotipo del directorio, si es de las conocidas
  const delDir = COMP_GRUPOS.flatMap((g) => g[3]).find((x) => x[0] === q), dir = (cacheLeer("compdir1", 365) || {})[q] || {};
  const provisional = (n) => ({ q, nombre: n, desc: "", alias: [], tipo: [], fundada: dir.fund ? `+${dir.fund}-01-01` : null, cierre: null, fundadores: [], sede: [], pais: [], matriz: [], duenos: [], filiales: [],
    logo: dir.logo ? fotoCommons(dir.logo, 500) : null, web: null, wikiEs: null, wikiEn: null, provisional: true });
  if (delDir || nombre) M.I = provisional(delDir ? delDir[1] : nombre);
  const cart = {};
  const rellenar = () => v.querySelectorAll("[data-fq]").forEach((ph) => { const u = cart[ph.dataset.fq]; if (!u) return;
    ph.outerHTML = `<img src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.outerHTML=this.dataset.ph" data-ph="${esc(ph.outerHTML)}">`; });
  const pintar = () => {
    if (!aqui()) return;
    if (!M.I) { v.innerHTML = `<div class="cargando"><span class="bobina"></span>Cargando la compañía…</div>`; return; }
    M.oficio = M.F && !M.F.total && M.S && M.S.length ? (M.S.some((x) => x.roles.includes("Emisión")) ? "Cadena y plataforma de series" : "Productora de series") : !M.F ? (M.I.tipo[0] || "Compañía") : M.F.prod && M.F.dist ? (M.F.dist > M.F.prod * 3 ? "Distribuidora y productora" : "Productora y distribuidora") : M.F.dist ? "Distribuidora" : M.F.prod ? "Productora" : M.I.tipo[0] || "Compañía";
    v.innerHTML = cpFicha(M, st);
    rellenar();
    mejorarFotos(v);
    if (typeof pedirNotasWeb === "function") pedirNotasWeb(v);
  };
  let pend = false;
  const programar = () => { if (pend) return; pend = true; requestAnimationFrame(() => { pend = false; pintar(); }); };
  const calcular = () => {
    const L = M.L; if (!L) return;
    const hoy = new Date().getFullYear();
    M.ambas = L.some((x) => x.roles.includes("p")) && L.some((x) => x.roles.includes("d"));
    for (const x of L) if (!x.m && x.anio && x.anio <= hoy && (x.pct == null || x.imdb !== x._imdbPct)) { const m = predict({ titulo: x.t, anio: x.anio, director: x.dirs.map((d) => d.n).join(", "), imdbNota: x.imdb }); x.pct = m.pct; x.crit = m.critica; x._imdbPct = x.imdb; }
    M.vistas = L.filter((x) => x.m).sort((a, b) => (b.m.nota ?? -1) - (a.m.nota ?? -1));
    const notas = M.vistas.map((x) => x.m.nota).filter((n) => n != null);
    M.media = notas.length ? mean(notas) : null;
    const wv = M.vistas.map(webV).filter(Boolean);
    M.webMedia = wv.length ? mean(wv) : null;
    const faltan = L.filter((x) => !x.m && x.pct != null).sort((a, b) => b.pct - a.pct);
    const conocidas = faltan.filter((x) => (x.imdb ? x.imdb[1] >= 3000 : x.sl >= 15));
    M.faltan = conocidas.length ? conocidas : faltan;
    M.conocida = [...L].filter((x) => !(x.anio > hoy)).sort((a, b) => b.sl - a.sl);
    // directores que más repiten
    const D = new Map();
    for (const x of L) for (const d of x.dirs) { const y = D.get(d.q) || { q: d.q, n: d.n, c: 0, v: 0, notas: [], L: [] }; y.c++; y.L.push(x); if (x.m) { y.v++; if (x.m.nota != null) y.notas.push(x.m.nota); } D.set(d.q, y); }
    M.dirs = [...D.values()].filter((d) => d.c >= 2).map((d) => ({ ...d, media: d.notas.length ? mean(d.notas) : null, L: d.L.sort((a, b) => b.sl - a.sl) })).sort((a, b) => b.c - a.c || b.v - a.v);
    // premios por película (la estatuilla de la carátula)
    M.porPeli = new Map();
    const rango = (f) => { const i = PREMIOS_ORDEN.findIndex(([k]) => k === f); return i < 0 ? 99 : i; };
    for (const x of M.PR || []) { const a = M.porPeli.get(x.oq), mejor = !a || (x.g && !a.g) || (x.g === a.g && rango(x.f) < rango(a.f));
      if (mejor) M.porPeli.set(x.oq, { f: x.f, g: x.g, txt: `${x.g ? "Ganó" : "Candidatura"}: ${x.n}` }); }
  };
  // notas de IMDb (para el % y la nota de las webs) y carteles de Wikipedia, a la vez; primero las que se ven
  const pedidosCart = new Set();
  let cartGuardar = null;
  const guardarCart = () => { clearTimeout(cartGuardar); cartGuardar = setTimeout(() => CP_IDB.guardar("ccart2." + q, cart), 1500); };
  async function notasYCarteles() {
    const L = M.L; if (!L) return;
    const sinNota = L.filter((x) => x.i && x.imdb === undefined);
    if (sinNota.length) notasImdbLista(sinNota).then(() => { for (const x of sinNota) if (x.imdb === undefined) x.imdb = null; if (aqui()) { calcular(); programar(); } }).catch(() => {});
    const orden = [...L].sort((a, b) => b.sl - a.sl).filter((x) => x.w && !cart[x.q] && !pedidosCart.has(x.w)).slice(0, 300);
    orden.forEach((x) => pedidosCart.add(x.w));
    for (let i = 0; i < orden.length; i += 100) {
      const T = orden.slice(i, i + 100);
      cartelesWiki(T.map((x) => x.w)).then((lote) => { let n = 0; for (const x of T) if (lote[x.w]) { cart[x.q] = lote[x.w]; n++; } if (n && aqui()) { rellenar(); guardarCart(); } }).catch(() => {});
    }
  }
  // los que siguen sin cartel y se ven ahora: el de IMDb
  let faltanEnCurso = false;
  async function cartelesQueFaltan() {
    if (typeof posterWeb !== "function" || faltanEnCurso || !M.L) return;
    faltanEnCurso = true;
    try {
      const vis = [...v.querySelectorAll("[data-fq]")].map((ph) => M.L.find((x) => x.q === ph.dataset.fq)).filter((x) => x && x.i && !cart[x.q]).slice(0, 60);
      for (let i = 0; i < vis.length; i += 8) {
        await Promise.all(vis.slice(i, i + 8).map(async (x) => { const r = await posterWeb({ ids: { imdb: x.i } }).catch(() => ({})); if (r && r.poster) cart[x.q] = r.poster; }));
        if (!aqui()) return;
        rellenar(); guardarCart();
      }
    } finally { faltanEnCurso = false; }
  }
  // clics (uno para toda la página)
  v.onclick = (e) => {
    const b = e.target.closest("[data-cptab],[data-cpst],[data-cpdec],[data-cpmas],[data-sd]");
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const d = b.dataset;
    if (d.sd) { if (clicSeries(b, st)) pintar(); return; }
    if (d.cptab) { st.tab = d.cptab; pintar(); const n = $(".pz-tabs", v); if (n && scrollY > n.getBoundingClientRect().top + scrollY - 70) scrollTo({ top: n.getBoundingClientRect().top + scrollY - 70 }); return; }
    if (d.cpst) { st[d.cpst] = d.v; st.tope = 60; pintar(); return; }
    if (d.cpdec) { st.dec = st.dec === +d.cpdec ? null : +d.cpdec; st.tope = 60; pintar(); return; }
    if (d.cpmas) { st.tope = (st.tope || 60) + 60; pintar(); cartelesQueFaltan(); }
  };
  v.onchange = (e) => { if (e.target.id === "cpOrden") { st.orden = e.target.value; st.tope = 60; pintar(); cartelesQueFaltan(); } };

  pintar();
  CP_IDB.leer("ccart2." + q).then((c) => { if (c && c.v && Date.now() - c.t < 14 * 864e5) { for (const [k, u] of Object.entries(c.v)) cart[k] = cart[k] || u; if (aqui()) rellenar(); } });
  // la ficha
  datosP.then((I) => {
    if (!aqui()) return;
    if (!I) { if (!M.I) v.innerHTML = `<div class="empty"><div class="h2">No se ha podido cargar</div>Wikidata no tiene esta compañía.</div>`; return; }
    M.I = I; M.es = espanaDe(I.nombre, I.alias);
    programar();
    resumenCompania(I).then((r) => { M.bio = r; if (st.tab === "sobre") programar(); }).catch(() => { M.bio = null; programar(); });
  }).catch(() => { if (aqui() && !M.I) v.innerHTML = `<div class="empty"><div class="h2">No se ha podido cargar</div>Wikidata no responde ahora mismo. Prueba dentro de un rato.</div>`; });
  premP.then((r) => { M.PR = r; calcular(); programar(); }).catch(() => { M.PR = []; programar(); });
  // sus series (cadena o plataforma, producción, distribución): pestaña aparte, solo si tiene
  seriesP.then((L) => { M.S = L; programar(); prepararSeries(L, programar, aqui); }).catch(() => { M.S = []; programar(); });
  // todas sus películas
  try { M.F = await filmoP; } catch (e) { M.F = M.F || { total: 0, prod: 0, dist: 0, L: [] }; }
  completa = true;
  if (!aqui()) return;
  // conserva lo ya calculado de las primeras (notas de IMDb, %)
  const antes = new Map((M.L || []).map((x) => [x.q, x]));
  M.L = prep(M.F).map((x) => { const y = antes.get(x.q); return y ? Object.assign(x, { imdb: y.imdb, pct: y.pct, crit: y.crit, _imdbPct: y._imdbPct }) : x; });
  calcular(); programar();
  await notasYCarteles();
  setTimeout(() => { if (aqui()) cartelesQueFaltan(); }, 1200);
};

// tus películas en las que el ICAA dice que esta compañía la distribuyó en España o la produjo
function espanaDe(nombre, alias = []) {
  const nombres = [nombre, ...alias].filter(Boolean);
  const es = (n) => nombres.some((x) => mismaEmpresa(x, n));
  const out = [];
  for (const p of S.db.peliculas) {
    const e = p.espana; if (!e) continue;
    const d = (e.dist || []).find(es), pr = (e.prod || []).find((x) => es(x[0]));
    if (d || pr) out.push({ p, e, rol: [d ? "Distribución en España" : "", pr ? `Producción${pr[1] != null ? ` ${String(pr[1]).replace(".", ",")} %` : ""}` : ""].filter(Boolean).join(" · ") });
  }
  return out;
}

// ---------------------------------------------------------------- el directorio
S.companias_ = S.companias_ || {};
async function datosDirectorio() {
  const hit = cacheLeer("compdir1", 30);
  if (hit) return hit;
  const ids = COMP_GRUPOS.flatMap((g) => g[3].map((x) => x[0]));
  const filas = await sparqlRapido(`SELECT ?c (SAMPLE(?l) AS ?logo) (MIN(?f) AS ?fund) WHERE { VALUES ?c { ${ids.map((x) => "wd:" + x).join(" ")} }
    OPTIONAL { ?c wdt:P154 ?l } OPTIONAL { ?c wdt:P571 ?f } } GROUP BY ?c`);
  const out = {};
  for (const b of filas) out[qDe(b.c.value)] = { logo: b.logo ? decodeURIComponent(b.logo.value.split("/").pop()) : null, fund: b.fund ? anioWD(b.fund.value) : null };
  cacheGuardar("compdir1", out);
  return out;
}
VIEWS.companias = async (v) => {
  const st = S.companias_;
  const plato = (q, n, D, T) => {
    const d = (D || {})[q] || {}, tus = T && T.todas.find((x) => x.q === q);
    const ini = esc(n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join(""));
    return `<a class="cpd" href="#/compania?q=${q}"><span class="cpd-logo">${d.logo ? `<img src="${esc(fotoCommons(d.logo, 300))}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.outerHTML='<b>${ini}</b>'">` : `<b>${ini}</b>`}</span>
      <span class="cpd-t"><b>${esc(n)}</b><small>${d.fund ? `Desde ${d.fund}` : ""}${tus ? `${d.fund ? " · " : ""}<em>has visto ${tus.n}</em>` : ""}</small></span></a>`;
  };
  const pintar = (D, T) => {
    v.innerHTML = `<div class="cpdir">
      <div class="page-head"><div><h1 class="h1">Compañías</h1><p>Productoras, distribuidoras y plataformas: qué han hecho, cuántas has visto y cuáles te gustan más.</p></div></div>
      <div class="cpd-busca"><span>${icon("search")}</span><input id="cpBusca" class="input" type="search" placeholder="Buscar cualquier compañía (A24, Pathé, Bteam…)" autocomplete="off" value="${esc(st.q || "")}"><div id="cpRes" class="cpd-res"></div></div>
      <nav class="cpd-nav">${[["tus", "Tus compañías"], ...COMP_GRUPOS.map((g) => [g[0], g[1]])].map(([k, l]) => `<a href="javascript:void 0" data-cpir="${k}">${l}</a>`).join("")}</nav>
      <section class="cpd-g" id="cpg-tus"><h2 class="cpd-h">Tus compañías</h2><div id="cpTus">${T ? tusCompaniasHTML(T, 8) : `<div class="pz-cargando">Buscando las compañías de tus películas…</div>`}</div></section>
      ${COMP_GRUPOS.map(([k, t, pie, L]) => `<section class="cpd-g" id="cpg-${k}"><h2 class="cpd-h">${t}</h2><p class="cpd-pie">${pie}</p><div class="cpd-rej">${L.map(([q, n]) => plato(q, n, D, T)).join("")}</div></section>`).join("")}
    </div>`;
  };
  pintar(null, null);
  v.onclick = (e) => {
    const b = e.target.closest("[data-cpir]");
    if (!b) return;
    e.preventDefault();
    const el = document.getElementById("cpg-" + b.dataset.cpir);
    if (el) scrollTo({ top: el.getBoundingClientRect().top + scrollY - 80, behavior: "smooth" });
  };
  // buscador de Wikidata (lo que no está en el directorio)
  let tm = null;
  v.oninput = (e) => {
    if (e.target.id !== "cpBusca") return;
    st.q = e.target.value;
    clearTimeout(tm);
    tm = setTimeout(async () => {
      const box = $("#cpRes", v), t = st.q.trim();
      if (!box) return;
      if (t.length < 2) { box.innerHTML = ""; return; }
      const s = await wdApi({ action: "wbsearchentities", search: t, language: "es", uselang: "es", type: "item", limit: "12" }).catch(() => ({}));
      if (st.q.trim() !== t) return;
      const L = (s.search || []).filter((x) => !/^(Wikimedia|página de desambiguación)/i.test(x.description || ""));
      const emp = L.filter((x) => /compa[ñn][ií]a|empresa|estudio|productora|distribuidora|company|studio|film|cine|televisi|television|broadcaster|streaming|distribut|media/i.test(x.description || ""));
      box.innerHTML = (emp.length ? emp : L).slice(0, 8).map((x) => `<a href="#/compania?q=${x.id}"><b>${esc(x.label || x.id)}</b><small>${esc(x.description || "")}</small></a>`).join("") || `<p class="dim">Nada con ese nombre.</p>`;
    }, 350);
  };
  // logotipos y tus compañías llegan cada uno por su lado: se repinta con lo que haya (sin perder el sitio ni el buscador)
  const h0 = location.hash, aqui = () => location.hash === h0 && v.isConnected;
  let D = null, T = null;
  const repintar = () => {
    if (!aqui()) return;
    const y = scrollY, foco = document.activeElement && document.activeElement.id === "cpBusca";
    pintar(D, T);
    if (T && !T.todas.length && !T.es.length) { const b = $("#cpTus", v); if (b) b.innerHTML = `<p class="dim">${S.db.peliculas.length ? "Aún no hay datos de compañías de tus películas." : "Cuando tengas películas en tu colección, aquí verás qué compañías ves más."}</p>`; }
    scrollTo({ top: y });
    if (foco) { const i = $("#cpBusca", v); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
  };
  datosDirectorio().catch(() => ({})).then((d) => { D = d; repintar(); });
  (S.db.peliculas.length ? tusCompanias().catch(() => null) : Promise.resolve(null)).then((t) => { T = t || { todas: [], prod: [], dist: [], es: [], conIcaa: 0, total: 0 }; repintar(); });
};
