// Filora · Página de persona (#/persona?q=Q… | ?imdb=nm… | ?n=Nombre), diseño «Ficha»: un modelo (M: datos,
// filmografía, premios, colaboradores, biografía) que se repinta al llegar cada dato, con sus piezas (PZ).
// También mejorarFotos(): cambia las fotos de personas de toda la app por su retrato de IMDb.

// ---------------------------------------------------------------- fotos de personas (IMDb)
// Cualquier elemento con data-foto-n="Nombre" (y data-nm="nm…" si se sabe) recibe, cuando se ve, la foto de IMDb.
// Uso personal en local: se prefiere la mejor foto aunque tenga derechos. Caché 30 días (también «no tiene»).
const FOTOS_IMDB = new Map();
function fotoImdb(nm, nombre) {
  const k = nm || "n:" + norm(nombre || "");
  if (FOTOS_IMDB.has(k)) return FOTOS_IMDB.get(k);
  const hit = typeof cacheLeer === "function" ? cacheLeer("foto." + k, 30) : null;
  if (hit != null) { const p = Promise.resolve(hit || null); FOTOS_IMDB.set(k, p); return p; }
  const p = (typeof buscarWeb === "function" ? buscarWeb(nm || nombre) : Promise.resolve({ personas: [] })).then((r) => {
    const L = (r && r.personas) || [];
    const x = nm ? L.find((y) => y.imdb === nm) || L[0] : L.find((y) => norm(y.nombre) === norm(nombre));
    const u = (x && x.foto) || "";
    if (typeof cacheGuardar === "function") cacheGuardar("foto." + k, u);
    return u || null;
  }).catch(() => null);
  FOTOS_IMDB.set(k, p);
  return p;
}
const fotoGrande = (u, w) => (u ? u.replace(/_UX\d+(_?)\.jpg$/, `_UX${w}$1.jpg`).replace(/UX240/, `UX${w}`) : u);
let OBS_FOTOS = null;
function mejorarFotos(raiz = document) {
  if (!raiz) return;
  const els = raiz.querySelectorAll("[data-foto-n]:not([data-foto-ok]):not([data-foto-pend])");
  if (!els.length) return;
  const cambiar = (el) => {
    el.dataset.fotoPend = "1";
    fotoImdb(el.dataset.nm, el.dataset.fotoN).then((u) => {
      delete el.dataset.fotoPend;
      if (!u || !document.body.contains(el)) return;
      const antes = el.innerHTML;
      el.dataset.fotoOk = "1";
      const img = new Image();
      img.alt = el.dataset.fotoN; img.referrerPolicy = "no-referrer"; img.loading = "lazy";
      img.onerror = () => { el.innerHTML = antes; };
      img.src = fotoGrande(u, +(el.dataset.fotoW || 300));
      el.replaceChildren(img);
    });
  };
  if (!("IntersectionObserver" in window)) { els.forEach(cambiar); return; }
  OBS_FOTOS = OBS_FOTOS || new IntersectionObserver((E) => E.forEach((e) => { if (e.isIntersecting) { OBS_FOTOS.unobserve(e.target); cambiar(e.target); } }), { rootMargin: "300px" });
  els.forEach((el) => OBS_FOTOS.observe(el));
}

// ---------------------------------------------------------------- datos de la persona
async function datosPersona(q) {
  const ent = ((await wdApi({ action: "wbgetentities", ids: q, props: "labels|descriptions|claims|sitelinks", languages: "es|en|mul", sitefilter: "eswiki|enwiki" })).entities || {})[q];
  if (!ent) return null;
  const lab = (e) => (e && e.labels && (e.labels.es || e.labels.en || e.labels.mul || {}).value) || "";
  const cv = (p) => ((ent.claims || {})[p] || []).filter((c) => c.rank !== "deprecated").map((c) => c.mainsnak.datavalue && c.mainsnak.datavalue.value).filter(Boolean);
  const refs = [...new Set([...cv("P27"), ...cv("P106"), ...cv("P19"), ...cv("P20")].map((x) => x.id))].slice(0, 40);
  const labs = refs.length ? (await wdApi({ action: "wbgetentities", ids: refs.join("|"), props: "labels", languages: "es|en" })).entities || {} : {};
  const P = { q, nombre: lab(ent) || etiqueta(ent), imdb: cv("P345")[0] || null, desc: (ent.descriptions && (ent.descriptions.es || ent.descriptions.en || {}).value) || "" };
  const p18 = cv("P18")[0];
  // la foto: su retrato de IMDb (suele ser el mejor) y, si no hay, la de Wikimedia. No se espera a IMDb:
  // si en un cuarto de segundo no ha llegado (lo normal es que esté guardada), se pone cuando llegue (P.fotoTarde)
  const fotoP = P.imdb ? fotoImdb(P.imdb, P.nombre) : Promise.resolve(null);
  const imdbFoto = await Promise.race([fotoP, new Promise((ok) => setTimeout(() => ok(undefined), 250))]);
  P.foto = imdbFoto ? (w) => fotoGrande(imdbFoto, w) : p18 ? (w) => fotoCommons(p18, w) : null;
  P.fotoRespaldo = imdbFoto && p18 ? fotoCommons(p18, 400) : "";
  P.fotoTarde = imdbFoto === undefined ? fotoP : null;
  P.p18 = p18 || null;
  const tn = (cv("P569")[0] || {}).time, tm = (cv("P570")[0] || {}).time;
  const lugar = (p) => lab(labs[(cv(p)[0] || {}).id]);
  P.nace = tn ? { f: fechaWD(tn), a: (partesFecha(tn) || {}).a, l: lugar("P19") } : null;
  P.muere = tm ? { f: fechaWD(tm), a: (partesFecha(tm) || {}).a, l: lugar("P20") } : null;
  P.edad = edad(tn, tm);
  P.oficios = [...new Set(cv("P106").map((x) => lab(labs[x.id])).filter(Boolean))].slice(0, 4);
  P.paises = [...new Set(cv("P27").map((x) => lab(labs[x.id])).filter(Boolean))].slice(0, 2);
  P.titEs = ent.sitelinks && ent.sitelinks.eswiki && ent.sitelinks.eswiki.title;
  P.titEn = ent.sitelinks && ent.sitelinks.enwiki && ent.sitelinks.enwiki.title;
  P.mujer = ((cv("P21")[0] || {}).id || "") === "Q6581072";
  P.iniciales = P.nombre.split(" ").map((x) => x[0]).slice(0, 2).join("");
  return P;
}
// premios y candidaturas de las tablas de Filora (tools/premios_personas.py → app/data/ppersonas/NN.json):
// en los 9 grandes certámenes mandan estas (año a año, con nominados de Wikipedia); Wikidata, para el resto
const PPERS = {};
async function premiosLocales(q) {
  const nn = q.slice(1).slice(-2).padStart(2, "0");
  const leer = (u) => (PPERS[u] = PPERS[u] || fetch(u).then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
  const [trozo, cats] = await Promise.all([leer(`data/ppersonas/${nn}.json`), leer("data/ppersonas/categorias.json")]);
  return (trozo[q] || []).map(([f, c, a, g, obra, oq]) => ({ f, n: (cats[c] || [])[1] || "", c, a, g: !!g, oq, obra, local: 1 }));
}
// premios y candidaturas: premio, categoría (para enlazar con su historia), año y película
async function premiosPersona(q) {
  const hit = cacheLeer("ppremios4." + q, 14);
  if (hit) return hit;
  const filas = await sparqlWD(`SELECT ?premio ?premioLabel ?fecha ?tipo ?obra ?obraLabel WHERE {
    { wd:${q} p:P166 ?s . ?s ps:P166 ?premio . BIND("g" AS ?tipo) } UNION { wd:${q} p:P1411 ?s . ?s ps:P1411 ?premio . BIND("n" AS ?tipo) }
    OPTIONAL { ?s pq:P585 ?fecha } OPTIONAL { ?s pq:P1686 ?obra }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en,mul". } }`);
  const lista = [], visto = new Set();
  for (const b of filas) {
    const nom = b.premioLabel.value;
    if (/^Q\d+$/.test(nom)) continue;
    const a = b.fecha ? +b.fecha.value.slice(0, 4) : null, g = b.tipo.value === "g";
    const c = b.premio.value.split("/").pop(), oq = b.obra ? b.obra.value.split("/").pop() : "";
    const k = `${c}|${a}|${oq}`;
    // ganado y candidatura del mismo año y categoría: queda «ganado»
    const prev = lista.find((x) => `${x.c}|${x.a}|${x.oq}` === k);
    if (prev) { prev.g = prev.g || g; continue; }
    if (visto.has(k)) continue;
    visto.add(k);
    const limpio = nom.replace(/^Anexo:/, "").replace(/^./, (x) => x.toUpperCase());
    // los de broma o de fans (Razzie, MTV, Kids' Choice…) ni se enseñan; los que no son de referencia, aparte y sin sumar
    const f = DISTINCION.test(limpio) ? "honor" : clasePremio(limpio);
    if (f === "basura") continue;
    lista.push({ f, n: limpio, c, a, g, oq, obra: b.obraLabel && !/^Q\d+$/.test(b.obraLabel.value) ? b.obraLabel.value : "" });
  }
  // las tablas de Filora sustituyen a lo que Wikidata tenga de esas mismas categorías (±1 año: la candidatura
  // se anuncia en diciembre y el premio llega en enero o febrero)
  const local = await premiosLocales(q).catch(() => []);
  const mismoAnio = (x, y) => x.a == null || y.a == null || Math.abs(x.a - y.a) <= 1;
  for (let i = lista.length - 1; i >= 0; i--) if (local.some((y) => y.c === lista[i].c && mismoAnio(lista[i], y))) lista.splice(i, 1);
  lista.push(...local);
  // en Wikidata, la candidatura de un año y el premio del siguiente (misma categoría y película) son lo mismo: queda el premio
  const obraDe = (x) => x.oq || norm(x.obra || "");
  for (let i = lista.length - 1; i >= 0; i--) { const x = lista[i];
    if (!x.g && lista.some((y) => y !== x && y.g && y.c === x.c && (!obraDe(x) || !obraDe(y) || obraDe(y) === obraDe(x)) && mismoAnio(x, y))) lista.splice(i, 1); }
  // «Premios Óscar» a secas el mismo año que un Óscar concreto: sobra
  for (let i = lista.length - 1; i >= 0; i--) { const x = lista[i];
    if (/^Premios? /i.test(x.n) && !/ (al|a la|a los|a las|a|de honor|honor[ií]fico)\b/i.test(x.n.replace(/^Premios? (del |de la |de los )?/i, "")) && FAMILIAS.some(([k]) => k === x.f) && lista.some((y) => y !== x && y.f === x.f && y.a === x.a)) lista.splice(i, 1); }
  // películas sin título en español ni inglés en Wikidata: el de su artículo de Wikipedia
  const sin = [...new Set(lista.filter((x) => x.oq && !x.obra).map((x) => x.oq))];
  if (sin.length) { const E = await entidadesWD(sin, "labels|sitelinks", "eswiki|enwiki").catch(() => ({})); for (const x of lista) if (x.oq && !x.obra) x.obra = etiqueta(E[x.oq]); }
  lista.sort((x, y) => (y.a || 0) - (x.a || 0) || y.g - x.g);
  // solo suman los premios de referencia (FAMILIAS y PRESTIGIO): ni distinciones ni premios menores
  const cuentan = lista.filter(cuentaPremio);
  const out = { lista, ganados: cuentan.filter((x) => x.g).length, nominaciones: cuentan.length };
  cacheGuardar("ppremios4." + q, out);
  return out;
}
// biografía de Wikipedia: la entrada y los apartados de vida y carrera (no filmografía, premios ni referencias)
async function biografiaPersona(P) {
  const k = "bio3." + P.q, hit = cacheLeer(k, 30);
  if (hit) return hit;
  const una = async (dom, titulo) => {
    const url = `https://${dom}.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&exsectionformat=wiki&redirects=1&format=json&origin=*&titles=${encodeURIComponent(titulo)}`;
    let r = await wmFetch(url).catch(() => null);
    if (!r || !r.ok) { await new Promise((ok) => setTimeout(ok, 1500)); r = await wmFetch(url); } // Wikipedia a veces pide calma: un reintento
    if (!r.ok) throw new Error("Wikipedia no responde");
    const pg = Object.values(((await r.json()).query || {}).pages || {})[0] || {};
    const txt = pg.extract || "";
    if (!txt) return null;
    const trozos = txt.split(/\n(={2,4})\s*(.+?)\s*\1\n/);
    const secciones = [{ t: "", nivel: 1, txt: trozos[0] }];
    for (let i = 1; i < trozos.length; i += 3) secciones.push({ t: trozos[i + 1], nivel: trozos[i].length, txt: trozos[i + 2] || "" });
    const SI = /biograf|vida|infancia|juventud|primeros|inicios|carrera|trayectoria|early|life|career|personal/i;
    const NO = /filmograf|premio|galard|nominac|referenc|enlaces|bibliograf|notas|véase|v[ée]ase|fuentes|discograf|obras|reconoc|awards|filmography|references|see also|external|works|legado|legacy|influenc/i;
    const out = [];
    let dentro = false, total = 0;
    for (const s of secciones) {
      if (s.nivel === 2) dentro = SI.test(s.t) && !NO.test(s.t);
      const vale = s.nivel === 1 || (dentro && !NO.test(s.t));
      const parr = s.txt.split(/\n+/).map((x) => x.trim()).filter((x) => x.length > 40);
      if (!vale || !parr.length || total > 1200 || out.length >= 2) continue; // biografía simple: la entrada y unos párrafos de su vida
      const P2 = [];
      for (const x of parr) { if (total > 1200 || P2.length >= 2) break; P2.push(x); total += x.length; }
      out.push({ t: s.nivel === 1 ? "" : s.t, nivel: s.nivel, p: P2 });
    }
    return out.length ? { dom, titulo, secciones: out } : null;
  };
  let bio = null, fallo = null;
  try { if (P.titEs) bio = await una("es", P.titEs); } catch (e) { fallo = e; }
  try { if (!bio && P.titEn) bio = await una("en", P.titEn); } catch (e) { fallo = e; }
  if (bio && (bio.dom === "es" || !P.titEs)) cacheGuardar(k, bio); // la inglesa por un fallo de la española: no se guarda
  else if (!bio && fallo) throw fallo; // sin conexión no es lo mismo que «no tiene biografía»
  return bio;
}
// notas de IMDb de una lista de películas (troceadas en app/data/imdb/NN.json; una petición por trozo)
async function notasImdbLista(L) {
  const d = await notasImdbIds(L.map((x) => x.i));
  for (const x of L) if (d[x.i]) x.imdb = d[x.i];
}
// premios agrupados por certamen: [{f, nombre, g, n}]
// condecoraciones y homenajes (no son premios de cine): aparte, como «Distinciones»
const DISTINCION = /^(orden|comendador|oficial de la|caballero|miembro de|estrella (del|en el) paseo|doctor honoris|medalla|hijo predilecto|socio de honor)|orden del m[ée]rito|orden de las artes|hollywood walk of fame|kennedy center|afi life achievement|presidential medal|l[ée]gion d.honneur|legi[oó]n de honor|national medal of arts|princesa de asturias|pr[ií]ncipe de asturias|princess of asturias|disney legend/i;
// primero los de FAMILIAS y PRESTIGIO (los que suman), después «Otros premios» (menores, no suman) y las distinciones
const familiasPremios = (lista) => [...FAMILIAS.map(([f, nombre]) => [f, nombre]), ...PRESTIGIO.map(([f, nombre]) => [f, nombre]), ["menor", "Otros premios"], ["honor", "Distinciones"]].map(([f, nombre]) => { const L = lista.filter((x) => x.f === f); return L.length ? { f, nombre, g: L.filter((x) => x.g).length, n: L.length } : null; })
  .filter(Boolean).sort((a, b) => ["menor", "honor"].indexOf(a.f) - ["menor", "honor"].indexOf(b.f) || b.g - a.g || b.n - a.n);
const estatuillaDe = (f) => estatuilla(FAMILIAS.some(([k]) => k === f) ? f : "laurel");
const conHistoria = (f) => PREMIOS_ORDEN.some(([k]) => k === f); // premios con historia completa en Filora

// ---------------------------------------------------------------- piezas
const cartelP = (x) => `<div class="ph" data-fq="${x.q}"><b>${esc(x.t)}</b><span>${x.anio || ""}</span></div>`;
const notaDe = (x) => (x.m && x.m.nota != null ? scoreBadge(x.m.nota) : "");
// (un botón dentro de la tarjeta, como «A pendientes», no abre la película)
// una película suya: tu ficha si la viste; si no, su ficha rápida (con Ctrl/Cmd, la página completa en otra pestaña)
const abrirX = (x) => { if (x.m) return `data-open="${x.m.id}"`; const h = x.href || `#/pelicula?q=${x.q}`;
  return `onclick="if(event.target.closest('button'))return;event.ctrlKey||event.metaKey?open('${h}'):abrirRapida('${h}')"`; };
const enlacesP = (P) => `${P.titEs ? `<a class="ext" href="https://es.wikipedia.org/wiki/${encodeURIComponent(P.titEs)}" target="_blank" rel="noopener"><span class="logo" style="background:#4b4573">W</span>Wikipedia</a>` : ""}${P.imdb ? `<a class="ext" href="https://www.imdb.com/es-es/name/${P.imdb}/" target="_blank" rel="noopener">${logoWeb("IMDb")}IMDb</a>` : ""}<a class="ext" href="https://www.filmaffinity.com/es/search.php?stype=director&stext=${encodeURIComponent(P.nombre)}" target="_blank" rel="noopener">${logoWeb("FA")}FilmAffinity</a>`;
// un premio: certamen, categoría, por qué película, cuándo, y enlace a esa edición en Premios
function filaPremio(x, P, L) {
  const peli = x.oq && L ? L.find((y) => y.q === x.oq) : null;
  const obra = x.obra ? (peli ? `<a ${abrirX(peli)} href="javascript:void 0">${esc(x.obra)}</a>` : x.oq ? `<a href="#/pelicula?q=${x.oq}">${esc(x.obra)}</a>` : esc(x.obra)) : "";
  // cada premio lleva a su historia (los 9 de Filora con sus datos; cualquier otro, desde Wikidata)
  const base = x.f === "honor" ? "" : conHistoria(x.f) ? `#/premios?p=${x.f}&c=${x.c}` : /^Q\d+$/.test(x.c || "") ? `#/premios?p=${x.c}` : "";
  const edicion = base && x.a ? `<a class="pb-ed" href="${base}&a=${x.a}&ver=edicion" title="Todas las categorías de ${x.a}">Edición ${x.a}</a>` : "";
  return `<li class="${x.g ? "gana" : ""}"><span class="pi">${estatuillaDe(x.f)}</span>
    <span class="pb-pr-t">${base ? `<a class="pb-pr-n" href="${base}${x.a ? `&a=${x.a}` : ""}" title="Historia de este premio"><b>${esc(x.n)}</b></a>` : `<b>${esc(x.n)}</b>`}${obra ? `<span>por ${obra}</span>` : ""}</span>
    <span class="pb-gan ${x.g ? "si" : ""}">${x.f === "honor" ? "Distinción" : x.g ? "Ganado" : "Candidatura"}</span>${edicion}</li>`;
}

// ---------------------------------------------------------------- más datos: colaboradores, géneros y personajes
// Una consulta por cosa sobre sus películas (las 150 más conocidas). Caché 14 días.
const ROL_COLAB = { dir: "Dirección", rep: "Reparto", mus: "Música", foto: "Fotografía", mon: "Montaje", gui: "Guion" };
const limpiaGenero = (s) => {
  const t = String(s || "").replace(/^(cine|película|pel[ií]cula de|film)\s+(de\s+)?/i, "").replace(/suspenso/i, "suspense").trim();
  return t ? t[0].toUpperCase() + t.slice(1) : "";
};
async function extraPersona(q, L) {
  const k = "pextra1." + q, hit = cacheLeer(k, 14);
  if (hit) return hit;
  const ids = [...L].sort((a, b) => b.sl - a.sl).slice(0, 150).map((x) => "wd:" + x.q).join(" ");
  if (!ids) return { colab: [], generos: [], pers: {} };
  const V = `VALUES ?f { ${ids} }`, lab = (v) => `OPTIONAL { ?${v} rdfs:label ?es FILTER(LANG(?es)="es") } OPTIONAL { ?${v} rdfs:label ?en FILTER(LANG(?en)="en") }`;
  let bien = 0;
  const vale = (pr) => pr.then((r) => { bien++; return r; }).catch(() => []);
  const [C, G, PJ] = await Promise.all([
    vale(sparqlWD(`SELECT ?p ?rol (COUNT(DISTINCT ?f) AS ?n) (SAMPLE(?es) AS ?nes) (SAMPLE(?en) AS ?nen) (SAMPLE(?i) AS ?nm) (GROUP_CONCAT(DISTINCT STRAFTER(STR(?f), "entity/"); separator=" ") AS ?fs) WHERE { ${V}
      VALUES (?prop ?rol) { (wdt:P57 "dir") (wdt:P161 "rep") (wdt:P86 "mus") (wdt:P344 "foto") (wdt:P1040 "mon") (wdt:P58 "gui") }
      ?f ?prop ?p . FILTER(?p != wd:${q}) ${lab("p")} OPTIONAL { ?p wdt:P345 ?i } } GROUP BY ?p ?rol HAVING (COUNT(DISTINCT ?f) >= 2) ORDER BY DESC(?n) LIMIT 90`)),
    vale(sparqlWD(`SELECT ?g (COUNT(DISTINCT ?f) AS ?n) (SAMPLE(?es) AS ?nes) (SAMPLE(?en) AS ?nen) WHERE { ${V} ?f wdt:P136 ?g . ${lab("g")} } GROUP BY ?g ORDER BY DESC(?n) LIMIT 14`)),
    vale(sparqlWD(`SELECT ?f ?cs ?chLabel WHERE { ${V} ?f p:P161 ?s . ?s ps:P161 wd:${q} . OPTIONAL { ?s pq:P4633 ?cs } OPTIONAL { ?s pq:P453 ?ch }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en,mul". } }`)),
  ]);
  const id = (b) => b.value.split("/").pop();
  const colab = C.map((b) => ({ q: id(b.p), rol: b.rol.value, n: +b.n.value, nombre: (b.nes || b.nen || {}).value || "", nm: b.nm ? b.nm.value : "", fs: b.fs.value.split(" ") }))
    .filter((x) => x.nombre && !/^Q\d+$/.test(x.nombre));
  const vistos = new Set(), generos = [];
  for (const b of G) { const t = limpiaGenero((b.nes || b.nen || {}).value); if (!t || /^Q\d+$/.test(t) || vistos.has(norm(t))) continue; vistos.add(norm(t)); generos.push({ t, n: +b.n.value }); }
  const pers = {};
  for (const b of PJ) { const f = id(b.f), t = (b.cs && b.cs.value) || (b.chLabel && !/^Q\d+$/.test(b.chLabel.value) ? b.chLabel.value : "");
    if (t && !(pers[f] || []).includes(t)) pers[f] = [...(pers[f] || []), t].slice(0, 2); }
  const out = { colab, generos: generos.slice(0, 8), pers };
  if (bien === 3) cacheGuardar(k, out);
  return out;
}

// ---------------------------------------------------------------- piezas de la página (las comparten los 4 diseños)
const cap1 = (s) => (s ? s[0].toUpperCase() + s.slice(1) : "");
const PZ = {
  foto: (M, w, cls = "") => `<div class="pz-foto ${cls}">${M.P.foto ? `<img src="${M.P.foto(w)}" alt="${esc(M.P.nombre)}" referrerpolicy="no-referrer" ${M.P.fotoRespaldo ? `onerror="this.onerror=null;this.src='${M.P.fotoRespaldo}'"` : ""}>` : `<div class="ph"><b>${esc(M.P.iniciales)}</b></div>`}</div>`,
  oficios: (M) => esc(M.P.oficios.map(cap1).join(" · ")),
  enlaces: (M) => `<div class="links pz-links">${enlacesP(M.P)}</div>`,
  // cifras: [valor, etiqueta, clave]
  cifras: (M) => {
    const c = [];
    if (M.L) c.push([M.suyas.length, M.dirige ? "dirigidas" : M.principal ? `de ${M.principal.toLowerCase()}` : "películas", "pel"]);
    if (M.carrera) c.push([M.carrera, "en el cine", "car"]);
    if (M.PR) c.push([M.PR.ganados, M.PR.ganados === 1 ? "premio" : "premios", "pre"], [M.PR.nominaciones, "candidaturas", "can"]);
    if (M.L) c.push([`${M.vistas.length}<small>/${M.suyas.length}</small>`, "vistas por ti", "vis"]);
    if (M.media != null) c.push([fmt1(M.media), "tu media", "med"]);
    const mw = (M.suyas || []).filter((x) => x.imdb && x.imdb[1] >= 1000).map(webV).filter(Boolean); // media de las webs de sus películas conocidas
    if (mw.length >= 3) c.push([fmt1(mean(mw)), "media webs", "imd"]);
    return c;
  },
  cifrasHTML: (M, cls = "") => `<div class="pz-cifras ${cls}">${PZ.cifras(M).map(([x, l, k]) => `<div class="c-${k}"><b>${x}</b><span>${l}</span></div>`).join("")}</div>`,
  // premios por certamen: estatuilla, ganados y candidaturas (lleva a Premios filtrado por ese certamen)
  estante: (M, max = 9) => {
    if (!M.PR) return `<div class="pz-cargando">Buscando sus premios…</div>`;
    const F = familiasPremios(M.PR.lista.filter(cuentaPremio)).slice(0, max);
    if (!F.length) return `<p class="dim">Sin premios registrados.</p>`;
    return `<div class="pz-estante">${F.map((g) => `<button class="${g.g ? "gana" : ""}" data-pzpfam="${g.f}" title="Ver sus ${esc(g.nombre)}"><span class="pi">${estatuillaDe(g.f)}</span><b>${g.g || g.n}</b><span>${esc(g.nombre)}<small>${g.g ? (g.n > g.g ? `de ${g.n} candidaturas` : g.g === 1 ? "ganado" : "ganados") : g.n === 1 ? "candidatura" : "candidaturas"}</small></span></button>`).join("")}</div>`;
  },
  // carátula de una película suya: tu nota o tu %, estatuilla si ganó algo por ella, año y personaje o papel
  insignia: (x) => (x.m ? notaDe(x) : x.pct != null ? matchTag(x.pct, x.crit) : ""),
  // su personaje y, si además hizo otras cosas en esa película (dirigir, producir, la música…), cuáles
  sub: (M, x, R = "") => { const pj = M.X && M.X.pers[x.q];
    const base = R || (M.dirige ? "Dirección" : M.principal || "Reparto");
    const otros = [...x.roles].filter((r) => r !== base && !(pj && (r === "Reparto" || r === "Voz")));
    return [pj ? `como ${esc(pj[0])}` : "", esc(otros.join(" · "))].filter(Boolean).join(" · "); },
  premioDe: (M, x) => { const r = M.porPeli && M.porPeli.get(x.q); return r ? `<span class="pz-gana ${r.g ? "" : "cand"}" title="${esc(r.txt)}">${estatuilla(r.f)}</span>` : ""; },
  // nota de las webs (media sobre 10 de FilmAffinity, IMDb, Letterboxd y SensaCine): la de la caché nw.<tt>, la guardada en
  // tu colección si la viste o, mientras llegan las demás, la de IMDb (en el PC se piden al verse, como en «Por ver»)
  webs: (x) => notaWebsHTML({ ids: { imdb: x.i || "" }, imdbNota: x.imdb, ...(x.m ? { id: x.m.id } : {}) }),
  carta: (M, x, cls = "") => `<div class="pz-pc ${x.m ? "vista" : ""} ${cls}" ${abrirX(x)}><span class="pz-pc-c">${cartelP(x)}${PZ.insignia(x)}${PZ.premioDe(M, x)}</span>
    <b>${esc(x.t)}</b><small class="pz-pc-a">${x.anio || ""}${PZ.webs(x)}</small>${PZ.sub(M, x) ? `<small class="pz-pj">${PZ.sub(M, x)}</small>` : ""}</div>`,
  conocido: (M, n = 6) => (M.L ? `<div class="pz-tira">${M.conocido.filter((x) => !(M.proximas || []).includes(x)).slice(0, n).map((x) => PZ.carta(M, x)).join("")}</div>` : `<div class="pz-cargando">Cargando sus películas…</div>`),
  // tú y esta persona: cuántas has visto, tu media frente a IMDb, la que más te gustó y la siguiente
  tu: (M) => {
    if (!M.L) return "";
    const V = M.vistas, sig = M.faltan[0], pv = M.suyas.length ? Math.round((100 * V.length) / M.suyas.length) : 0;
    const webV_ = V.map(webV).filter(Boolean), dif = M.media != null && webV_.length ? M.media - mean(webV_) : null;
    return `<div class="pz-tu"><div class="pz-tu-f">${V.length ? `Has visto <b>${V.length}</b> de sus <b>${M.suyas.length}</b> ${M.dirige ? "películas como director" + (M.P.mujer ? "a" : "") : "películas"}` : `Aún no has visto ninguna de sus <b>${M.suyas.length}</b> películas`}</div>
      <div class="pz-barra" title="${pv} %"><i style="width:${pv}%"></i></div>
      <dl class="pz-tu-dl">${M.media != null ? `<div><dt>Tu media</dt><dd>${scoreBadge(M.media)}${dif != null ? `<span class="dim">${Math.abs(dif) < 0.15 ? "como las webs" : `${dif > 0 ? "+" : "−"}${fmt1(Math.abs(dif))} frente a las webs`}</span>` : ""}</dd></div>` : ""}
        ${V[0] && V[0].m.nota != null ? `<div><dt>La que más te gustó</dt><dd><a href="javascript:void 0" ${abrirX(V[0])}>${esc(V[0].t)}</a> ${notaDe(V[0])}</dd></div>` : ""}
        ${sig ? `<div><dt>${V.length ? "La siguiente para ti" : "Para empezar"}</dt><dd><a href="javascript:void 0" ${abrirX(sig)}>${esc(sig.t)}</a> ${matchTag(sig.pct, sig.crit)}${PZ.pendBtn(sig)}</dd></div>` : ""}</dl></div>`;
  },
  // colaboradores: con quién repite (fotos de IMDb al verse)
  colab: (M, max = 12, roles = null) => {
    if (!M.X) return `<div class="pz-cargando">Buscando con quién trabaja…</div>`;
    const R = roles || (M.dirige ? ["rep", "foto", "mus", "mon", "gui"] : ["dir", "rep"]);
    // quien sale en dos grupos (un director con un cameo) va solo en el primero
    const ya = new Set(), grupos = R.map((r) => [r, M.X.colab.filter((x) => x.rol === r && !ya.has(x.q))]).map(([r, X]) => { X.forEach((x) => ya.add(x.q)); return [r, X]; }).filter(([, X]) => X.length);
    if (!grupos.length) return `<p class="dim">Wikidata no tiene a sus colaboradores habituales.</p>`;
    const tit = (q) => (M.L.find((y) => y.q === q) || {}).t;
    const per = (x) => `<a class="pz-per" href="#/persona?q=${x.q}${x.nm ? `&imdb=${x.nm}` : ""}" title="${esc(x.fs.map(tit).filter(Boolean).join(", "))}">
      <span class="pz-per-f" data-foto-n="${esc(x.nombre)}" ${x.nm ? `data-nm="${x.nm}"` : ""} data-foto-w="200"><span>${esc(x.nombre.split(" ").map((y) => y[0]).slice(0, 2).join(""))}</span></span>
      <b>${esc(x.nombre)}</b><small>${x.n} películas</small></a>`;
    const nomGrupo = { rep: M.dirige ? "Sus actores" : "Repartos que repite", dir: "Directores con los que repite", foto: "Fotografía", mus: "Música", mon: "Montaje", gui: "Guion" };
    // los actores y directores van en fila; el equipo técnico, juntos y en pequeño
    const grandes = grupos.filter(([r]) => r === "rep" || r === "dir"), equipo = grupos.filter(([r]) => r !== "rep" && r !== "dir");
    return `${grandes.map(([r, X]) => `<div class="pz-colab-g"><h4>${nomGrupo[r]}</h4><div class="pz-pers">${X.slice(0, max).map(per).join("")}</div></div>`).join("")}
      ${equipo.length ? `<div class="pz-colab-g"><h4>Su equipo</h4><div class="pz-equipo">${equipo.map(([r, X]) => X.slice(0, 2).map((x) => `<a href="#/persona?q=${x.q}${x.nm ? `&imdb=${x.nm}` : ""}"><span>${ROL_COLAB[r]}</span><b>${esc(x.nombre)}</b><small>${x.n} películas</small></a>`).join("")).join("")}</div></div>` : ""}`;
  },
  generos: (M) => { if (!M.X || !M.X.generos.length) return ""; const max = M.X.generos[0].n;
    return `<ul class="pz-gen">${M.X.generos.slice(0, 7).map((g) => `<li><span>${esc(g.t)}</span><i style="--w:${((100 * g.n) / max).toFixed(0)}%"></i><b>${g.n}</b></li>`).join("")}</ul>`; },
  // filmografía: papel, orden, lista o carátulas (y por décadas si se ordena por año)
  filmo: (M, st, def = "lista") => {
    if (!M.L) return `<div class="pz-cargando">Cargando sus películas…</div>`;
    if (M.falloF) return `<p class="dim">${SIN_WIKIDATA}</p>`;
    const R = M.roles.includes(st.rol) ? st.rol : "";
    const F = M.L.filter((x) => !R || x.roles.has(R)).sort((PZ_ORDEN[st.orden] || PZ_ORDEN.anio)[1]);
    const modo = (() => { try { return localStorage.getItem("filora.persona.vista") || def; } catch (e) { return def; } })();
    const tu = (x) => (x.m ? notaDe(x) : x.pct != null ? matchTag(x.pct, x.crit) : x.anio && x.anio > new Date().getFullYear() ? `<span class="dim">Próximamente</span>` : "");
    const decadas = st.orden === "anio" || !st.orden;
    const todas = F.length;
    if (todas > 18 && !st.filmoTodo) F.length = 15;
    const verMas = todas > 18 ? `<button class="pz-mas pz-ver" data-pzmas="filmoTodo">${st.filmoTodo ? "Ver menos" : `Ver las ${todas}`}</button>` : "";
    let dec = null;
    const filas = F.map((x) => { const d = x.anio ? Math.floor(x.anio / 10) * 10 : null, cab = decadas && d !== dec ? `<tr class="pz-dec"><td colspan="5">${d ? `Años ${d}` : "Sin fecha"}</td></tr>` : ""; dec = d;
      return `${cab}<tr class="${x.m ? "vista" : ""}" ${abrirX(x)}><td>${x.anio || "—"}</td><td><span class="pb-mc">${cartelP(x)}</span></td><td><b>${esc(x.t)}</b>${PZ.premioDe(M, x)}<small>${PZ.sub(M, x, R)}</small></td><td>${PZ.webs(x)}</td><td>${tu(x)}</td></tr>`; }).join("");
    const lista = `<table class="pb-tabla pz-filmo"><thead><tr><th>Año</th><th></th><th>Título</th><th title="Media sobre 10 de FilmAffinity, IMDb, Letterboxd y SensaCine">Webs</th><th>Tú</th></tr></thead><tbody>${filas}</tbody></table>`;
    const rej = `<div class="pz-rej">${F.map((x) => PZ.carta(M, x)).join("")}</div>`;
    return `<div class="pb-ffil">${M.roles.length > 1 ? `<div class="seg"><button class="${!R ? "on" : ""}" data-psrol="">Todo · ${M.L.length}</button>${M.roles.map((r) => `<button class="${R === r ? "on" : ""}" data-psrol="${r}">${r} · ${M.L.filter((x) => x.roles.has(r)).length}</button>`).join("")}</div>` : ""}
      <div class="pb-ffil-d"><label class="pb-orden">Ordenar <select class="select" id="psOrden">${Object.entries(PZ_ORDEN).map(([k, [l]]) => `<option value="${k}" ${st.orden === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
        <div class="seg" aria-label="Cómo verla"><button class="${modo === "lista" ? "on" : ""}" data-psvista="lista">Lista</button><button class="${modo === "caratulas" ? "on" : ""}" data-psvista="caratulas">Carátulas</button></div></div></div>
      ${modo === "caratulas" ? rej : lista}${verMas}`;
  },
  // todos los premios: por certamen y por año, con enlace a cada edición
  premios: (M, st) => {
    if (!M.PR) return `<div class="pz-cargando">Buscando sus premios…</div>`;
    if (!M.PR.lista.length) return `<p class="dim">${M.falloPR ? SIN_WIKIDATA : "Sin premios registrados en Wikidata."}</p>`;
    const F = familiasPremios(M.PR.lista), sel = F.some((g) => g.f === st.pfam) ? st.pfam : "";
    // sin elegir certamen, solo los que cuentan; los menores y las distinciones, con su botón
    const de = (x) => (sel ? x.f === sel : cuentaPremio(x));
    const X = M.PR.lista.filter((x) => de(x) && (!st.soloG || x.g));
    const porAnio = new Map(); for (const x of X) porAnio.set(x.a || 0, [...(porAnio.get(x.a || 0) || []), x]);
    return `<div class="pb-pfam">${F.map((g) => `<button class="${g.g ? "gana" : ""} ${sel === g.f ? "on" : ""} ${["menor", "honor"].includes(g.f) ? "nocuenta" : ""}" data-pfam="${g.f}"><span class="pi">${estatuillaDe(g.f)}</span><b>${g.g}</b><span>${esc(g.nombre)}<br><small>${["menor", "honor"].includes(g.f) ? "no suman · " : ""}${g.g ? `${g.g} ${g.g === 1 ? "ganado" : "ganados"} · ` : ""}${g.n} ${g.n === 1 ? "candidatura" : "candidaturas"}</small></span></button>`).join("")}</div>
      <div class="pb-pfil"><div class="seg"><button class="${!st.soloG ? "on" : ""}" data-pg="">Todo · ${M.PR.lista.filter(de).length}</button><button class="${st.soloG ? "on" : ""}" data-pg="1">Solo ganados · ${M.PR.lista.filter((x) => x.g && de(x)).length}</button></div>${sel ? `<button class="chip on" data-pfam="${sel}">${esc(F.find((g) => g.f === sel).nombre)} ${icon("x")}</button>` : ""}</div>
      <div class="pb-anios">${[...porAnio].map(([a, Y]) => `<div class="pb-anio"><div class="pb-anio-a">${a || "—"}</div><ul class="pb-prem">${Y.map((x) => filaPremio(x, M.P, M.L)).join("")}</ul></div>`).join("")}</div>`;
  },
  bio: (M) => {
    if (M.bio === undefined) return `<div class="pz-cargando">Leyendo su biografía…</div>`;
    if (M.bio === false) return `<p class="dim">No se ha podido leer su biografía en Wikipedia ahora mismo.</p>`;
    if (!M.bio) return `<p class="dim">Wikipedia no tiene una biografía de ${esc(M.P.nombre)}.</p>`;
    const url = `https://${M.bio.dom}.wikipedia.org/wiki/${encodeURIComponent(M.bio.titulo)}`;
    const fuente = `<p class="pb-fuente">De <a href="${url}" target="_blank" rel="noopener">Wikipedia${M.bio.dom === "en" ? " (en inglés)" : ""}</a> (CC BY-SA)</p>`;
    return `<article class="pb-bio pz-bio">${M.bio.secciones.map((s) => `${s.t ? `<h3 class="${s.nivel > 2 ? "sub3" : ""}">${esc(s.t)}</h3>` : ""}${s.p.map((x) => `<p>${esc(x)}</p>`).join("")}`).join("")}${fuente}</article>`;
  },
  // próximamente: carátula, fecha (la de España si está en los estrenos) y cuánto falta; guardar en pendientes
  proximas: (M) => {
    if (!M.L || !(M.proximas || []).length) return "";
    const cuando = (x) => (x.fecha ? `<b>${fechaLarga(x.fecha)} ${x.fecha.slice(0, 4)}</b><small>${faltaPara(x.fecha)} · en cines</small>` : x.anio ? `<b>${x.anio}</b><small>sin fecha en España</small>` : `<b>Anunciada</b><small>aún sin fecha</small>`);
    return `<h3 class="pz-h3">Próximamente <small class="dim">${M.proximas.length}</small></h3><div class="pz-prox">${M.proximas.slice(0, 8).map((x) => `<div class="pz-px" ${abrirX(x)}>
      <span class="pz-px-c">${cartelP(x)}</span><span class="pz-px-t"><b class="pz-px-n">${esc(x.tEs || x.t)}</b>${PZ.sub(M, x) ? `<small class="pz-pj">${PZ.sub(M, x)}</small>` : ""}<span class="pz-px-f">${cuando(x)}</span></span>${PZ.pendBtn(x)}</div>`).join("")}</div>`;
  },
  pendBtn: (x) => (ro() ? "" : x.pend ? `<span class="pz-ya" title="En tus pendientes">${icon("bookmark", true)}</span>` : `<button class="icon-btn" data-pzpend="${x.q}" title="Guardar en pendientes">${icon("bookmark")}</button>`),
};
// la nota de las webs de una película suya como número (para ordenar y para «Tú»)
function webV(x) {
  const m = mediaWebs(notasYa({ ids: { imdb: x.i || "" }, imdbNota: x.imdb, ...(x.m ? { id: x.m.id } : {}) }));
  return m ? m.v : 0;
}
const PZ_ORDEN = { anio: ["Año", (a, b) => (b.anio || 0) - (a.anio || 0)], fama: ["Más conocidas", (a, b) => b.sl - a.sl], webs: ["Nota de las webs", (a, b) => webV(b) - webV(a)],
  tu: ["Para ti", (a, b) => ((b.m ? (b.m.nota ?? 0) * 10 : b.pct ?? -1)) - ((a.m ? (a.m.nota ?? 0) * 10 : a.pct ?? -1))] };
const pzTabs = (st, T) => `<nav class="pz-tabs" id="pzTabs" role="tablist">${T.map(([k, l, n]) => `<button role="tab" class="${st.tab === k ? "on" : ""}" data-pzt="${k}">${l}${n ? `<span>${n}</span>` : ""}</button>`).join("")}</nav>`;

// ---------------------------------------------------------------- la ficha (diseño B, elegido en dic-2026)
// Columna con sus datos (foto, nacimiento, cifras, géneros, premios y enlaces) y, a la derecha, pestañas.
function pzFicha(M, st) {
  const P = M.P;
  const T = [["pelis", "Películas", M.L && M.L.length], ...(M.S && M.S.length ? [["series", "Series", M.S.length]] : []), ["premios", "Premios", M.PR && M.PR.nominaciones], ["colab", "Colaboradores", M.X && M.X.colab.length], ["bio", "Biografía"]];
  if (!st.tab && M.L && !M.L.length && M.S && M.S.length) st.tab = "series"; // solo ha hecho series
  if (!T.some(([k]) => k === st.tab)) st.tab = "pelis";
  const dl = [P.nace && ["Nacimiento", `${esc(P.nace.f)}${P.nace.l ? `<br><span class="dim">${esc(P.nace.l)}</span>` : ""}`], P.muere ? ["Fallecimiento", `${esc(P.muere.f)}${P.edad != null ? `<br><span class="dim">a los ${P.edad} años</span>` : ""}`] : P.edad != null && ["Edad", `${P.edad} años`],
    P.paises.length && ["Nacionalidad", esc(P.paises.join(" y "))]].filter(Boolean);
  const cuerpo = {
    pelis: () => (M.L ? `<h3 class="pz-h3">${P.mujer ? "Conocida" : "Conocido"} por</h3>${PZ.conocido(M, 6)}
      ${PZ.proximas(M)}
      ${PZ.tu(M)}
      <h3 class="pz-h3">Filmografía</h3>${PZ.filmo(M, st)}` : `<div class="pz-cargando">Cargando sus películas…</div>`),
    premios: () => PZ.premios(M, st),
    series: () => seriesPanelHTML(M.S, st, "persona", P.nombre), // seriesde.js
    colab: () => PZ.colab(M, 18),
    bio: () => PZ.bio(M),
  }[st.tab]();
  return `<div class="pb pz pzb"><aside class="pzb-lado">${PZ.foto(M, 600, "pzb-foto")}
      <h1 class="pz-nombre">${esc(P.nombre)}</h1><div class="pz-ofi">${PZ.oficios(M)}</div>
      <dl class="pzb-dl">${dl.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join("")}</dl>
      ${PZ.cifrasHTML(M, "pzb-cifras")}
      ${M.X && M.X.generos.length ? `<h3 class="pz-h3">Géneros</h3>${PZ.generos(M)}` : ""}
      ${M.PR && M.PR.nominaciones ? `<h3 class="pz-h3">Premios</h3>${PZ.estante(M, 8)}` : ""}
      ${PZ.enlaces(M)}</aside>
    <div class="pzb-main">${pzTabs(st, T)}<div class="pz-panel">${cuerpo}</div></div></div>`;
}

// ---------------------------------------------------------------- la página
S.persona_ = S.persona_ || {};
VIEWS.persona = async (v, qs) => {
  v.innerHTML = `<div class="cargando"><span class="bobina"></span>Buscando su ficha…</div>`;
  if (/^nm\d+$/.test(qs.get("imdb") || "")) fotoImdb(qs.get("imdb"), qs.get("n")); // la foto empieza a llegar ya
  let q = qs.get("q"), caida = false;
  try { if (!q && qs.get("imdb")) q = await qPorImdb(qs.get("imdb")); } catch (e) { caida = true; }
  try { if (!q && qs.get("n")) q = await resolverPersona(qs.get("n")); } catch (e) { caida = true; }
  if (!q) { v.innerHTML = `<div class="empty"><div class="h2">${caida ? "No se ha podido cargar" : `No encuentro a ${esc(qs.get("n") || "esta persona")}`}</div>${caida ? SIN_WIKIDATA : "Puede que Wikidata no la tenga registrada."}</div>`; return; }
  const yo = location.hash, aqui = () => location.hash === yo;
  // en cuanto se sabe quién es, todo a la vez: sus datos, su filmografía y sus premios
  const filmoP = filmografiaRapida(q), premP = premiosPersona(q), seriesP = seriesDe(q, "persona");
  filmoP.catch(() => {}); premP.catch(() => {}); seriesP.catch(() => {});
  let P;
  try { P = await datosPersona(q); } catch (e) { /* */ }
  if (!aqui()) return;
  if (!P) { v.innerHTML = `<div class="empty"><div class="h2">No se ha podido cargar</div>Comprueba tu conexión.</div>`; return; }
  if (S.persona_.q !== q) S.persona_ = { q, tab: qs.get("t") || "", rol: null, orden: "anio", pfam: "" };
  const st = S.persona_;
  const M = { P, q, L: null, PR: null, X: null, S: null, bio: undefined };
  const cart = cacheLeer("pcart." + q, 7) || {}; // carteles ya buscados: salen al momento
  const rellenar = () => v.querySelectorAll("[data-fq]").forEach((ph) => { const u = cart[ph.dataset.fq]; if (!u) return;
    if (!ph.classList.contains("ph")) { ph.style.backgroundImage = `url("${u}")`; return; } // fondos de la cabecera
    ph.outerHTML = `<img src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.outerHTML=this.dataset.ph" data-ph="${esc(ph.outerHTML)}">`; });
  // pinta la página entera con lo que haya (se repinta al llegar cada dato, como mucho una vez por fotograma)
  const pintar = () => {
    if (!aqui()) return;
    const sc = {}; v.querySelectorAll("[data-pzscroll]").forEach((el) => (sc[el.dataset.pzscroll] = el.scrollLeft));
    v.innerHTML = pzFicha(M, st);
    v.querySelectorAll("[data-pzscroll]").forEach((el) => { if (sc[el.dataset.pzscroll]) el.scrollLeft = sc[el.dataset.pzscroll]; });
    rellenar();
    mejorarFotos(v);
    if (typeof pedirNotasWeb === "function") pedirNotasWeb(v); // en el PC, las notas de las webs de las que se ven
  };
  let pend = false;
  const programar = () => { if (pend) return; pend = true; requestAnimationFrame(() => { pend = false; pintar(); }); };
  // lo que se calcula con la filmografía, tus notas y los premios
  const calcular = () => {
    const L = M.L; if (!L) return;
    const hoy = new Date().getFullYear();
    M.dirige = L.filter((x) => x.roles.has("Dirección")).length >= 4;
    // sus películas «de verdad»: las que dirige; si no, en las que actúa (con lo que escribió o dirigió);
    // y si no es ni una cosa ni otra (compositor, productor, director de fotografía…), las de su oficio principal
    const cuantas = (r) => L.filter((x) => x.roles.has(r)).length;
    const actua = L.filter((x) => x.roles.has("Reparto") || x.roles.has("Voz")).length;
    const otro = PAPELES_WD.map(([, r]) => r).filter((r) => !PAPELES_PROPIOS.has(r)).sort((a, b) => cuantas(b) - cuantas(a))[0];
    M.principal = M.dirige ? "Dirección" : actua >= 4 || actua >= cuantas(otro) ? "" : otro;
    M.suyas = M.dirige ? L.filter((x) => x.roles.has("Dirección")) : M.principal ? L.filter((x) => x.roles.has(M.principal))
      : L.filter((x) => [...x.roles].some((r) => PAPELES_PROPIOS.has(r)));
    if (!M.suyas.length) M.suyas = L;
    M.roles = PAPELES_WD.map(([, r]) => r).filter((r) => L.some((x) => x.roles.has(r)));
    if (st.rol == null) st.rol = M.dirige ? "Dirección" : M.principal || "";
    const pendT = new Set(S.db.pendientes.map((w) => norm(w.titulo))), pendI = new Set(S.db.pendientes.map((w) => w.ids && w.ids.imdb).filter(Boolean));
    for (const x of L) {
      x.pend = (x.i && pendI.has(x.i)) || pendT.has(norm(x.t));
      if (!x.m && x.anio && x.anio <= hoy) { const m = predict({ titulo: x.t, anio: x.anio, director: x.roles.has("Dirección") ? P.nombre : "", imdbNota: x.imdb }); x.pct = m.pct; x.crit = m.critica; x.nivel = m.nivel; x.why = m.why; }
    }
    M.vistas = L.filter((x) => x.m).sort((a, b) => (b.m.nota ?? -1) - (a.m.nota ?? -1));
    const notas = M.vistas.map((x) => x.m.nota).filter((n) => n != null);
    M.media = notas.length ? mean(notas) : null;
    const faltan = M.suyas.filter((x) => !x.m && x.pct != null).sort((a, b) => b.pct - a.pct);
    const conocidas = faltan.filter((x) => (x.imdb ? x.imdb[1] >= 3000 : x.sl >= 15));
    M.faltan = conocidas.length >= Math.min(3, faltan.length) ? conocidas : faltan;
    M.conocido = [...M.suyas].sort((a, b) => b.sl - a.sl);
    // sus próximas películas: año que viene o más, o con estreno en España aún por llegar (estrenos de FilmAffinity)
    const H = todayISO();
    for (const x of L) { const e = typeof estrenoDe === "function" ? estrenoDe(x.t, (x.w || x.t).replace(/\s*\([^)]*\)$/, ""), x.anio) : null; x.fecha = e && e.fecha > H ? e.fecha : null; if (e && e.fa) x.fa = e.fa; if (x.fecha) x.tEs = e.titulo; }
    // anunciadas sin fecha: sin año y sin notas en IMDb (cuando ya se han pedido), como «Bond 26»
    const sinFecha = (x) => !x.anio && x.i && !x.imdb && M.imdbHecho;
    M.proximas = (M.dirige ? L.filter((x) => x.roles.has("Dirección") || x.fecha) : L).filter((x) => !x.m && (x.fecha || (x.anio && x.anio > hoy) || sinFecha(x)));
    // y los próximos estrenos de FilmAffinity en los que dirige o sale, aunque Wikidata aún no los tenga en su filmografía
    const nP = norm(P.nombre), esta = (e) => L.some((x) => (e.ids && (x.q === e.ids.wikidata || (x.i && x.i === e.ids.imdb))) || norm(x.t) === norm(e.titulo) || (x.w && norm(x.w) === norm(e.original)));
    for (const e of ((S.est && S.est.estrenos) || [])) {
      if (!(e.fecha > H) || esta(e) || M.proximas.some((x) => x.fa && String(x.fa) === String(e.fa))) continue;
      // un reestreno (como «Dune: Parte dos» en 2026) no es una película nueva: ya tiene votos o premios de años antes
      if ((e.faNota && e.faNota[1] >= 1000) || (e.premios || []).some((t) => +String(t).slice(0, 4) < +e.fecha.slice(0, 4) - 1)) continue;
      const dir = String(e.director || "").split(/\s*(?:,|\/| y )\s*/).some((d) => norm(d) === nP), rep = (Array.isArray(e.reparto) ? e.reparto.map((r) => r.n || r) : String(e.reparto || "").split(/,\s*/)).some((r) => norm(r) === nP);
      if (!dir && !rep) continue;
      const ids = typeof e.ids === "object" && e.ids ? e.ids : {}, k = ids.wikidata || `fa${e.fa}`;
      if (e.poster && !cart[k]) cart[k] = e.poster;
      M.proximas.push({ q: k, t: e.titulo, anio: +e.fecha.slice(0, 4), fecha: e.fecha, fa: e.fa, i: ids.imdb || null, sl: 0, roles: new Set([dir ? "Dirección" : "Reparto"]),
        href: e.fa ? `#/pelicula?fa=${e.fa}` : `#/pelicula?q=${ids.wikidata}`, /* la de FilmAffinity: fecha en España, sinopsis y reparto */ pend: pendT.has(norm(e.titulo)) });
    }
    M.proximas.sort((a, b) => (a.fecha || `${a.anio || 9999}-12-31`).localeCompare(b.fecha || `${b.anio || 9999}-12-31`));
    const anios = M.suyas.map((x) => x.anio).filter((a) => a && a <= hoy + 1);
    M.carrera = anios.length ? (Math.min(...anios) === Math.max(...anios) ? String(anios[0]) : `${Math.min(...anios)}–${Math.max(...anios) >= hoy - 1 ? "hoy" : Math.max(...anios)}`) : null;
    // premios por película (la estatuilla de la carátula): el mejor (ganado antes que candidatura; Óscar antes que el resto)
    M.porPeli = new Map();
    const rango = (f) => { const i = PREMIOS_ORDEN.findIndex(([k]) => k === f); return i < 0 ? 99 : i; };
    if (M.PR) for (const x of M.PR.lista) { if (!x.oq || !cuentaPremio(x)) continue;
      const a = M.porPeli.get(x.oq), mejor = !a || (x.g && !a.g) || (x.g === a.g && rango(x.f) < rango(a.f));
      if (mejor) M.porPeli.set(x.oq, { f: x.f, g: x.g, txt: `${x.g ? "Ganó" : "Candidatura"}: ${x.n}${x.a ? ` (${x.a})` : ""}` }); }
  };

  // ---- clics (uno para toda la página: #view es siempre el mismo elemento)
  const irA = (id) => { const el = document.getElementById(id); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 120, behavior: "smooth" }); };
  v.onclick = async (e) => {
    const b = e.target.closest("[data-pzt],[data-psrol],[data-psvista],[data-pfam],[data-pg],[data-pzpfam],[data-pzmas],[data-pzpend],[data-sd]");
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const d = b.dataset;
    if (d.sd) { if (clicSeries(b, st)) pintar(); return; }
    if (d.pzt) { st.tab = d.pzt; pintar(); return; }
    if ("psrol" in d) { st.rol = d.psrol; pintar(); return; }
    if (d.psvista) { try { localStorage.setItem("filora.persona.vista", d.psvista); } catch (x) { /* */ } pintar(); return; }
    if (d.pfam) { st.pfam = st.pfam === d.pfam ? "" : d.pfam; pintar(); return; }
    if ("pg" in d) { st.soloG = !!d.pg; pintar(); return; }
    if (d.pzpfam) { st.pfam = d.pzpfam; st.tab = "premios"; pintar(); requestAnimationFrame(() => irA("pzTabs")); return; }
    if (d.pzmas) { st[d.pzmas] = !st[d.pzmas]; pintar(); return; }
    if (d.pzpend) { const x = M.L && (M.L.find((y) => y.q === d.pzpend) || (M.proximas || []).find((y) => y.q === d.pzpend)); if (!x || x.pend) return;
      b.disabled = true; x.pend = true;
      await addPending({ titulo: x.t, anio: x.anio, ids: { ...(x.i ? { imdb: x.i } : {}), ...(/^Q\d+$/.test(x.q) ? { wikidata: x.q } : {}), ...(x.fa ? { filmaffinity: String(x.fa) } : {}) }, poster: cart[x.q] || "", director: x.roles.has("Dirección") ? P.nombre : "", imdbNota: x.imdb, fecha: x.fecha || null, ...(x.fa ? { fa: x.fa } : {}) }, x.fecha ? `Se estrena el ${fechaLarga(x.fecha)} ${x.fecha.slice(0, 4)}` : `Desde la página de ${P.nombre}`);
      pintar(); }
  };
  v.onchange = (e) => { if (e.target.id === "psOrden") { st.orden = e.target.value; pintar(); } };

  pintar();
  if (P.fotoTarde) P.fotoTarde.then((u) => { if (!u || !aqui()) return; P.foto = (w) => fotoGrande(u, w); const img = new Image(); img.onload = programar; img.src = fotoGrande(u, 500); });
  biografiaPersona(P).then((bio) => { M.bio = bio || null; programar(); }).catch(() => { M.bio = false; programar(); });
  premP.then((r) => { M.PR = r; calcular(); programar(); }).catch(() => { M.falloPR = true; M.PR = { lista: [], ganados: 0, nominaciones: 0 }; programar(); });
  // sus series (pestaña aparte; solo si tiene)
  seriesP.then((L) => { M.S = L; programar(); prepararSeries(L, programar, aqui); }).catch(() => { M.S = []; programar(); });

  // ---- filmografía
  try { M.L = (await filmoP).map((x) => ({ ...x, roles: new Set(x.roles) })); } catch (e) { M.L = []; M.falloF = true; }
  if (!aqui()) return;
  const mia = indiceColeccion();
  for (const x of M.L) x.m = mia(x.i, x.t);
  calcular(); pintar();
  // después, sin hacer esperar: colaboradores y géneros, notas de IMDb (para la tabla y el %) y carteles
  extraPersona(q, M.suyas).then((X) => { M.X = X; programar(); }).catch(() => { M.X = { colab: [], generos: [], pers: {} }; programar(); });
  await notasImdbLista([...new Set([...M.suyas, ...[...M.L].sort((a, b) => b.sl - a.sl).slice(0, 30)])]);
  if (!aqui()) return;
  M.imdbHecho = true;
  calcular(); programar();
  const L = M.L;
  const lote = await cartelesWiki([...L].sort((a, b) => b.sl - a.sl).map((x) => x.w).filter(Boolean).slice(0, 300)).catch(() => ({}));
  for (const x of L) if (x.w && lote[x.w]) cart[x.q] = lote[x.w];
  if (!aqui()) return;
  rellenar();
  if (typeof posterWeb === "function") {
    const faltan = [...(M.proximas || []), ...M.suyas, ...[...L].sort((a, b) => b.sl - a.sl)].filter((x, i, A) => !cart[x.q] && x.i && A.indexOf(x) === i).slice(0, 60);
    for (let i = 0; i < faltan.length; i += 8) {
      await Promise.all(faltan.slice(i, i + 8).map(async (x) => { const r = await posterWeb({ ids: { imdb: x.i } }).catch(() => ({})); if (r.poster) cart[x.q] = r.poster; }));
      if (!aqui()) break;
      rellenar();
    }
  }
  cacheGuardar("pcart." + q, cart);
};
