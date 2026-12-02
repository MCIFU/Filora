// Filora · Página de persona (#/persona?q=Q… | ?imdb=nm… | ?n=Nombre): «dossier» compacto con pestañas
// Resumen · Filmografía (tabla) · Premios (por año, con enlace a cada edición) · Biografía (Wikipedia).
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
  const hit = cacheLeer("ppremios3." + q, 14);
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
    const fam = DISTINCION.test(limpio) ? ["honor"] : FAMILIAS.find(([, , rx]) => rx.test(limpio.toLowerCase()));
    lista.push({ f: fam ? fam[0] : "otro", n: limpio, c, a, g, oq, obra: b.obraLabel && !/^Q\d+$/.test(b.obraLabel.value) ? b.obraLabel.value : "" });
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
    if (/^Premios? /i.test(x.n) && !/ (al|a la|a los|a las|a|de honor|honor[ií]fico)\b/i.test(x.n.replace(/^Premios? (del |de la |de los )?/i, "")) && x.f !== "otro" && x.f !== "honor" && lista.some((y) => y !== x && y.f === x.f && y.a === x.a)) lista.splice(i, 1); }
  // películas sin título en español ni inglés en Wikidata: el de su artículo de Wikipedia
  const sin = [...new Set(lista.filter((x) => x.oq && !x.obra).map((x) => x.oq))];
  if (sin.length) { const E = await entidadesWD(sin, "labels|sitelinks", "eswiki|enwiki").catch(() => ({})); for (const x of lista) if (x.oq && !x.obra) x.obra = etiqueta(E[x.oq]); }
  lista.sort((x, y) => (y.a || 0) - (x.a || 0) || y.g - x.g);
  const cine = lista.filter((x) => x.f !== "honor");
  const out = { lista, ganados: cine.filter((x) => x.g).length, nominaciones: cine.length };
  cacheGuardar("ppremios3." + q, out);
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
const DISTINCION = /^(orden|comendador|oficial de la|caballero|miembro de|estrella del paseo|doctor honoris|medalla|hijo predilecto|socio de honor)|orden del m[ée]rito|orden de las artes/i;
const familiasPremios = (lista) => [...FAMILIAS.map(([f, nombre]) => [f, nombre]), ["otro", "Otros premios"], ["honor", "Distinciones"]].map(([f, nombre]) => { const L = lista.filter((x) => x.f === f); return L.length ? { f, nombre, g: L.filter((x) => x.g).length, n: L.length } : null; })
  .filter(Boolean).sort((a, b) => ["otro", "honor"].indexOf(a.f) - ["otro", "honor"].indexOf(b.f) || b.g - a.g || b.n - a.n);
const conHistoria = (f) => PREMIOS_ORDEN.some(([k]) => k === f); // premios con historia completa en Filora

// ---------------------------------------------------------------- piezas
const cartelP = (x) => `<div class="ph" data-fq="${x.q}"><b>${esc(x.t)}</b><span>${x.anio || ""}</span></div>`;
const notaDe = (x) => (x.m && x.m.nota != null ? scoreBadge(x.m.nota) : "");
const abrirX = (x) => (x.m ? `data-open="${x.m.id}"` : `onclick="location.hash='#/pelicula?q=${x.q}&pagina=1'"`);
const enlacesP = (P) => `${P.titEs ? `<a class="ext" href="https://es.wikipedia.org/wiki/${encodeURIComponent(P.titEs)}" target="_blank" rel="noopener"><span class="logo" style="background:#4b4573">W</span>Wikipedia</a>` : ""}${P.imdb ? `<a class="ext" href="https://www.imdb.com/es-es/name/${P.imdb}/" target="_blank" rel="noopener">${logoWeb("IMDb")}IMDb</a>` : ""}<a class="ext" href="https://www.filmaffinity.com/es/search.php?stype=director&stext=${encodeURIComponent(P.nombre)}" target="_blank" rel="noopener">${logoWeb("FA")}FilmAffinity</a>`;
function trayectoriaHTML(L) {
  const conA = L.filter((x) => x.anio && x.anio <= new Date().getFullYear() + 3);
  if (conA.length < 6) return "";
  const a0 = Math.min(...conA.map((x) => x.anio)), a1 = Math.max(...conA.map((x) => x.anio));
  const por = new Map(); for (const x of conA) { const c = por.get(x.anio) || { n: 0, m: 0 }; c.n++; if (x.m) c.m++; por.set(x.anio, c); }
  const max = Math.max(...[...por.values()].map((c) => c.n));
  const cols = []; for (let a = a0; a <= a1; a++) cols.push([a, por.get(a) || { n: 0, m: 0 }]);
  const marcas = cols.filter(([a]) => a % 10 === 0 || a === a0 || a === a1).map(([a]) => a);
  return `<div class="ps-tray" style="--n:${cols.length}">${cols.map(([a, c]) => `<div class="ps-ta" title="${a}: ${c.n} ${c.n === 1 ? "película" : "películas"}${c.m ? ` · ${c.m} vistas` : ""}"><i style="height:${(100 * c.n / max).toFixed(0)}%"></i>${c.m ? `<i class="m" style="height:${(100 * c.m / max).toFixed(0)}%"></i>` : ""}</div>`).join("")}</div>
    <div class="ps-tray-ej">${marcas.map((a) => `<span style="left:${(100 * (a - a0 + 0.5) / cols.length).toFixed(2)}%">${a}</span>`).join("")}</div>`;
}
// un premio: certamen, categoría, por qué película, cuándo, y enlace a esa edición en Premios
function filaPremio(x, P, L) {
  const peli = x.oq && L ? L.find((y) => y.q === x.oq) : null;
  const obra = x.obra ? (peli ? `<a ${abrirX(peli)} href="javascript:void 0">${esc(x.obra)}</a>` : x.oq ? `<a href="#/pelicula?q=${x.oq}&pagina=1">${esc(x.obra)}</a>` : esc(x.obra)) : "";
  const edicion = conHistoria(x.f) && x.a ? `<a class="pb-ed" href="#/premios?p=${x.f}&c=${x.c}&a=${x.a}" title="Ver la edición de ${x.a}">Edición ${x.a}</a>` : "";
  return `<li class="${x.g ? "gana" : ""}"><span class="pi">${["otro", "honor"].includes(x.f) ? estatuilla("laurel") : estatuilla(x.f)}</span>
    <span class="pb-pr-t"><b>${esc(x.n)}</b>${obra ? `<span>por ${obra}</span>` : ""}</span>
    <span class="pb-gan ${x.g ? "si" : ""}">${x.f === "honor" ? "Distinción" : x.g ? "Ganado" : "Candidatura"}</span>${edicion}</li>`;
}

// ---------------------------------------------------------------- la página
S.persona_ = S.persona_ || {};
VIEWS.persona = async (v, qs) => {
  v.innerHTML = `<div class="cargando"><span class="bobina"></span>Buscando su ficha…</div>`;
  if (/^nm\d+$/.test(qs.get("imdb") || "")) fotoImdb(qs.get("imdb"), qs.get("n")); // la foto empieza a llegar ya
  let q = qs.get("q");
  try { if (!q && qs.get("imdb")) q = await qPorImdb(qs.get("imdb")); } catch (e) { /* sin Wikidata */ }
  try { if (!q && qs.get("n")) q = await resolverPersona(qs.get("n")); } catch (e) { /* sin conexión */ }
  if (!q) { v.innerHTML = `<div class="empty"><div class="h2">No encuentro a ${esc(qs.get("n") || "esta persona")}</div>Puede que Wikidata no la tenga registrada.</div>`; return; }
  const yo = location.hash;
  // en cuanto se sabe quién es, todo a la vez: sus datos, su filmografía y sus premios
  const filmoP = filmografiaRapida(q), premP = premiosPersona(q);
  filmoP.catch(() => {}); premP.catch(() => {});
  let P;
  try { P = await datosPersona(q); } catch (e) { /* */ }
  if (location.hash !== yo) return;
  if (!P) { v.innerHTML = `<div class="empty"><div class="h2">No se ha podido cargar</div>Comprueba tu conexión.</div>`; return; }
  if (S.persona_.q !== q) S.persona_ = { q, tab: qs.get("t") || "resumen", rol: null, orden: "anio", pfam: "" };
  const st = S.persona_;
  const TABS = [["resumen", "Resumen"], ["filmo", "Filmografía"], ["premios", "Premios"], ["bio", "Biografía"]];
  v.innerHTML = `<div class="pb">
    <section class="pb-cab">
      <div class="pb-foto">${P.foto ? `<img src="${P.foto(700)}" alt="${esc(P.nombre)}" referrerpolicy="no-referrer" ${P.fotoRespaldo ? `onerror="this.onerror=null;this.src='${P.fotoRespaldo}'"` : ""}>` : `<div class="ph"><b>${esc(P.iniciales)}</b></div>`}</div>
      <div class="pb-id"><h1 class="pb-nombre">${esc(P.nombre)}</h1><div class="pb-ofi">${esc(P.oficios.map((x) => x[0].toUpperCase() + x.slice(1)).join(" · "))}</div>
        <dl class="pb-dl">${P.nace ? `<div><dt>Nacimiento</dt><dd>${esc(P.nace.f)}${P.nace.l ? `<br><span class="dim">${esc(P.nace.l)}</span>` : ""}</dd></div>` : ""}
          ${P.muere ? `<div><dt>Fallecimiento</dt><dd>${esc(P.muere.f)}${P.edad != null ? `<br><span class="dim">a los ${P.edad} años</span>` : ""}</dd></div>` : P.edad != null ? `<div><dt>Edad</dt><dd>${P.edad} años</dd></div>` : ""}
          ${P.paises.length ? `<div><dt>Nacionalidad</dt><dd>${esc(P.paises.join(" y "))}</dd></div>` : ""}</dl>
        <p class="pb-desc" id="psLema">${esc(P.desc ? P.desc[0].toUpperCase() + P.desc.slice(1) : "")}</p>
        <div class="links">${enlacesP(P)}</div></div>
      <div class="pb-cifras" id="psCifras"></div>
    </section>
    <nav class="pb-tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" class="${st.tab === k ? "on" : ""}" data-pbt="${k}">${l}<span class="pb-cuenta" id="pbc-${k}"></span></button>`).join("")}</nav>
    <div class="pb-panel" data-pbp="resumen">
      <div class="pb-fila"><section id="psBioCorta"></section><section id="psPremCorto"></section></div>
      <section id="psConocido"></section>
      <div class="pb-fila pb-fila2"><section id="psTray"></section><section id="psTuya"></section></div></div>
    <div class="pb-panel" data-pbp="filmo"><div id="psFilmo"><div class="cargando"><span class="bobina"></span>Cargando sus películas…</div></div></div>
    <div class="pb-panel" data-pbp="premios"><div id="psPremios"><div class="cargando"><span class="bobina"></span>Buscando sus premios…</div></div></div>
    <div class="pb-panel" data-pbp="bio"><div id="psBio"><div class="cargando"><span class="bobina"></span>Leyendo su biografía…</div></div></div></div>`;
  if (P.fotoTarde) P.fotoTarde.then((u) => {
    const caja = $(".pb-foto", v);
    if (!u || !caja || location.hash !== yo) return;
    const img = new Image(); img.alt = P.nombre; img.referrerPolicy = "no-referrer";
    img.onload = () => caja.replaceChildren(img); // se cambia cuando ya está cargada: sin parpadeo
    img.src = fotoGrande(u, 700);
  });
  const tab = (k) => { st.tab = k; $$("[data-pbt]").forEach((b) => b.classList.toggle("on", b.dataset.pbt === k)); $$("[data-pbp]").forEach((p) => (p.hidden = p.dataset.pbp !== k)); };
  tab(st.tab);
  $(".pb", v).addEventListener("click", (e) => { const b = e.target.closest("[data-pbt],[data-irtab]"); if (!b) return; e.preventDefault(); tab(b.dataset.pbt || b.dataset.irtab); if (b.dataset.irtab) window.scrollTo({ top: $(".pb-tabs").offsetTop - 80, behavior: "smooth" }); });
  const pon = (id, html) => { const el = $(id); if (el) el.innerHTML = html; };
  const cuenta = (k, n) => pon(`#pbc-${k}`, n ? String(n) : "");
  const cif = {};
  const pintaCif = () => pon("#psCifras", [[cif.peliculas, cif.dirige ? "dirigidas" : "películas", "pel"], [cif.ganados, "premios", "pre"], [cif.nominaciones, "candidaturas", "can"], [cif.tuyas, "vistas por ti", "vis"], [cif.media, "tu media", "med"]]
    .filter(([x]) => x != null).map(([x, l, k]) => `<div class="c-${k}"><b>${x}</b><span>${l}</span></div>`).join(""));
  let L = null, PR = null;

  // ---- biografía
  biografiaPersona(P).then((bio) => {
    if (location.hash !== yo) return;
    if (!bio) { pon("#psBio", `<p class="dim">Wikipedia no tiene una biografía de ${esc(P.nombre)}.</p>`); pon("#psBioCorta", ""); return; }
    const url = `https://${bio.dom}.wikipedia.org/wiki/${encodeURIComponent(bio.titulo)}`;
    pon("#psBio", `<article class="pb-bio">${bio.secciones.map((s) => `${s.t ? `<h3 class="${s.nivel > 2 ? "sub3" : ""}">${esc(s.t)}</h3>` : ""}${s.p.map((x) => `<p>${esc(x)}</p>`).join("")}`).join("")}
      <p class="pb-fuente">Resumen de <a href="${url}" target="_blank" rel="noopener">Wikipedia${bio.dom === "en" ? " (en inglés)" : ""}</a> (CC BY-SA) · <a href="${url}" target="_blank" rel="noopener">leer el artículo completo</a></p></article>`);
    const primero = bio.secciones[0].p.slice(0, 2).join(" ");
    pon("#psBioCorta", `<h3 class="pb-h">Biografía</h3><p class="pb-bio-c">${esc(primero.length > 700 ? primero.slice(0, 700).replace(/\s\S*$/, "") + "…" : primero)}</p><a class="pb-mas" href="#" data-irtab="bio">Leer la biografía completa</a>`);
  }).catch(() => pon("#psBio", `<p class="dim">No se ha podido leer su biografía en Wikipedia ahora mismo. Vuelve a intentarlo en un momento.</p>`));

  // ---- premios
  const pintaPremios = () => {
    if (!PR) return;
    const F = familiasPremios(PR.lista);
    cif.ganados = PR.ganados; cif.nominaciones = PR.nominaciones; pintaCif(); cuenta("premios", PR.lista.length);
    if (!PR.lista.length) { pon("#psPremios", `<p class="dim">Sin premios registrados en Wikidata.</p>`); pon("#psPremCorto", ""); return; }
    const sel = F.some((g) => g.f === st.pfam) ? st.pfam : "";
    const X = PR.lista.filter((x) => (!sel || x.f === sel) && (!st.soloG || x.g));
    const porAnio = new Map(); for (const x of X) porAnio.set(x.a || 0, [...(porAnio.get(x.a || 0) || []), x]);
    pon("#psPremios", `<div class="pb-pfam">${F.map((g) => `<button class="${g.g ? "gana" : ""} ${sel === g.f ? "on" : ""}" data-pfam="${g.f}"><span class="pi">${estatuilla(["otro", "honor"].includes(g.f) ? "laurel" : g.f)}</span><b>${g.g}</b><span>${g.nombre}<br><small>${g.g ? `${g.g} ${g.g === 1 ? "ganado" : "ganados"} · ` : ""}${g.n} ${g.n === 1 ? "candidatura" : "candidaturas"}</small></span></button>`).join("")}</div>
      <div class="pb-pfil"><div class="seg"><button class="${!st.soloG ? "on" : ""}" data-pg="">Todo · ${PR.lista.filter((x) => !sel || x.f === sel).length}</button><button class="${st.soloG ? "on" : ""}" data-pg="1">Solo ganados · ${PR.lista.filter((x) => x.g && (!sel || x.f === sel)).length}</button></div>${sel ? `<button class="chip on" data-pfam="${sel}">${esc(F.find((g) => g.f === sel).nombre)} ${icon("x")}</button>` : ""}</div>
      <div class="pb-anios">${[...porAnio].map(([a, Y]) => `<div class="pb-anio"><div class="pb-anio-a">${a || "—"}</div><ul class="pb-prem">${Y.map((x) => filaPremio(x, P, L)).join("")}</ul></div>`).join("")}</div>`);
    $$("[data-pfam]").forEach((b) => (b.onclick = () => { st.pfam = st.pfam === b.dataset.pfam ? "" : b.dataset.pfam; pintaPremios(); }));
    $$("[data-pg]").forEach((b) => (b.onclick = () => { st.soloG = !!b.dataset.pg; pintaPremios(); }));
    $$("[data-irpfam]").forEach((b) => (b.onclick = () => { st.pfam = b.dataset.irpfam; pintaPremios(); tab("premios"); window.scrollTo({ top: $(".pb-tabs").offsetTop - 80, behavior: "smooth" }); }));
    const top = PR.lista.filter((x) => x.g && !["otro", "honor"].includes(x.f)).slice(0, 5);
    pon("#psPremCorto", `<h3 class="pb-h">Premios destacados</h3><div class="pb-pmini">${[...F.filter((g) => !["otro", "honor"].includes(g.f)).slice(0, 7), ...F.filter((g) => g.f === "otro")].map((g) => `<button class="${g.g ? "gana" : ""}" data-irpfam="${g.f}" title="Ver sus ${g.nombre}"><span class="pi">${estatuilla(g.f === "otro" ? "laurel" : g.f)}</span><b>${g.g || g.n}</b><span>${g.nombre}<small>${g.g ? (g.n > g.g ? `de ${g.n} candidaturas` : g.g === 1 ? "ganado" : "ganados") : g.n === 1 ? "candidatura" : "candidaturas"}</small></span></button>`).join("")}</div>
      ${top.length ? `<ul class="pb-prem pb-prem-c">${top.map((x) => filaPremio(x, P, L)).join("")}</ul>` : ""}<a class="pb-mas" href="#" data-irtab="premios">Todos sus premios y candidaturas</a>`);
  };
  premP.then((r) => { if (location.hash !== yo) return; PR = r; pintaPremios(); }).catch(() => pon("#psPremios", `<p class="dim">No se han podido cargar sus premios.</p>`));

  // ---- filmografía
  try { L = (await filmoP).map((x) => ({ ...x, roles: new Set(x.roles) })); } catch (e) { pon("#psFilmo", `<div class="empty">No se ha podido cargar la filmografía.</div>`); return; }
  if (location.hash !== yo) return;
  const mia = indiceColeccion();
  for (const x of L) x.m = mia(x.i, x.t);
  // si dirige (4 o más), su cine como director va primero; los documentales donde sale como sí mismo, en «Todo»
  const dirige = L.filter((x) => x.roles.has("Dirección")).length >= 4;
  const suyas = dirige ? L.filter((x) => x.roles.has("Dirección")) : L;
  if (st.rol == null) st.rol = dirige ? "Dirección" : "";
  const roles = ["Dirección", "Reparto", "Guion"].filter((r) => L.some((x) => x.roles.has(r)));
  const cart = cacheLeer("pcart." + q, 7) || {}; // carteles ya buscados: salen al momento
  const rellenar = () => document.querySelectorAll("#view [data-fq]").forEach((ph) => { const u = cart[ph.dataset.fq]; if (u) ph.outerHTML = `<img src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.outerHTML=this.dataset.ph" data-ph="${esc(ph.outerHTML)}">`; });
  const pinta = () => {
    const hoy = new Date().getFullYear();
    for (const x of L) if (!x.m && x.anio && x.anio <= hoy) { const m = predict({ titulo: x.t, anio: x.anio, director: x.roles.has("Dirección") ? P.nombre : "", imdbNota: x.imdb }); x.pct = m.pct; x.crit = m.critica; }
    const vistas = L.filter((x) => x.m).sort((a, b) => (b.m.nota ?? -1) - (a.m.nota ?? -1));
    const notas = vistas.map((x) => x.m.nota).filter((n) => n != null);
    const faltan = suyas.filter((x) => x.pct != null).sort((a, b) => b.pct - a.pct);
    Object.assign(cif, { peliculas: suyas.length, dirige, tuyas: vistas.length, media: notas.length ? fmt1(mean(notas)) : null }); pintaCif();
    cuenta("filmo", L.length);
    const conocido = [...suyas].sort((a, b) => b.sl - a.sl).slice(0, 6);
    pon("#psConocido", conocido.length ? `<h3 class="pb-h">Conocido por</h3><div class="pb-top">${conocido.map((x) => `<div class="pb-tc" ${abrirX(x)}><span class="pb-tc-c">${cartelP(x)}${notaDe(x)}</span><span class="pb-tc-t">${esc(x.t)}</span><span class="pb-tc-s">${x.anio || ""}${x.imdb ? ` · IMDb ${fmt1(x.imdb[0])}` : ""}</span></div>`).join("")}</div>` : "");
    const tr = trayectoriaHTML(suyas);
    pon("#psTray", tr ? `<h3 class="pb-h">${dirige ? "Películas dirigidas" : "Películas"} por año</h3>${tr}<div class="ps-tray-ley"><span><i></i>Sus películas</span><span><i class="m"></i>Las que has visto</span></div>` : "");
    pon("#psTuya", `<h3 class="pb-h">Tu historial${vistas.length ? ` · ${vistas.length}` : ""}</h3>${vistas.length ? `<table class="pb-mini">${vistas.slice(0, 8).map((x) => `<tr ${abrirX(x)}><td>${x.anio || ""}</td><td>${esc(x.t)}</td><td>${notaDe(x)}</td></tr>`).join("")}</table>` : `<p class="dim">Aún no has visto ninguna de sus películas.</p>`}
      ${faltan.length ? `<h3 class="pb-h">Siguientes para ti</h3><table class="pb-mini">${faltan.slice(0, 6).map((x) => `<tr ${abrirX(x)}><td>${x.anio || ""}</td><td>${esc(x.t)}</td><td>${matchTag(x.pct, x.crit)}</td></tr>`).join("")}</table>` : ""}`);
    filmo();
    if (PR) pintaPremios();
    rellenar();
  };
  // tabla de la filmografía: papel y orden
  const ORDEN = { anio: ["Año", (a, b) => (b.anio || 0) - (a.anio || 0)], fama: ["Más conocidas", (a, b) => b.sl - a.sl], imdb: ["Nota IMDb", (a, b) => ((b.imdb || [])[0] || 0) - ((a.imdb || [])[0] || 0)],
    tu: ["Para ti", (a, b) => ((b.m ? (b.m.nota ?? 0) * 10 : b.pct ?? -1)) - ((a.m ? (a.m.nota ?? 0) * 10 : a.pct ?? -1))] };
  const vistaF = () => { try { return localStorage.getItem("filora.persona.vista") || "lista"; } catch (e) { return "lista"; } };
  const tuCelda = (x) => (x.m ? notaDe(x) : x.pct != null ? matchTag(x.pct, x.crit) : x.anio && x.anio > new Date().getFullYear() ? `<span class="dim">Próximamente</span>` : "");
  const votos = (n) => (n >= 1e6 ? `${fmt1(n / 1e6)} M` : n >= 1000 ? `${Math.round(n / 1000)} mil` : n);
  function filmo() {
    const R = roles.includes(st.rol) ? st.rol : "";
    const F = L.filter((x) => !R || x.roles.has(R)).sort(ORDEN[st.orden] ? ORDEN[st.orden][1] : ORDEN.anio[1]);
    const modo = vistaF();
    const lista = `<table class="pb-tabla pb-filmo"><thead><tr><th>Año</th><th></th><th>Título</th><th>Como</th><th>IMDb</th><th>Tú</th></tr></thead><tbody>${F.map((x) => `<tr class="${x.m ? "vista" : ""}" ${abrirX(x)}>
        <td>${x.anio || "—"}</td><td><span class="pb-mc">${cartelP(x)}</span></td><td><b>${esc(x.t)}</b></td><td class="dim">${[...x.roles].join(" · ")}</td><td>${x.imdb ? `<b class="pb-imdb">${fmt1(x.imdb[0])}</b><small class="dim"> ${votos(x.imdb[1])}</small>` : ""}</td><td>${tuCelda(x)}</td></tr>`).join("")}</tbody></table>`;
    const caratulas = `<div class="pb-rej">${F.map((x) => `<div class="pb-fc ${x.m ? "vista" : ""}" ${abrirX(x)}><span class="pb-fc-c">${cartelP(x)}${x.m ? notaDe(x) : ""}</span>
        <span class="pb-fc-t">${esc(x.t)}</span><span class="pb-fc-s">${[x.anio, [...x.roles].join(" · ")].filter(Boolean).join(" · ")}</span>
        <span class="pb-fc-n">${x.imdb ? `<span>IMDb <b>${fmt1(x.imdb[0])}</b></span>` : "<span></span>"}${x.m ? "" : tuCelda(x)}</span></div>`).join("")}</div>`;
    pon("#psFilmo", `<div class="pb-ffil">${roles.length > 1 ? `<div class="seg"><button class="${!R ? "on" : ""}" data-psrol="">Todo · ${L.length}</button>${roles.map((r) => `<button class="${R === r ? "on" : ""}" data-psrol="${r}">${r} · ${L.filter((x) => x.roles.has(r)).length}</button>`).join("")}</div>` : ""}
      <div class="pb-ffil-d"><label class="pb-orden">Ordenar <select class="select" id="psOrden">${Object.entries(ORDEN).map(([k, [l]]) => `<option value="${k}" ${st.orden === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
        <div class="seg" aria-label="Cómo verla"><button class="${modo === "lista" ? "on" : ""}" data-psvista="lista">Lista</button><button class="${modo === "caratulas" ? "on" : ""}" data-psvista="caratulas">Carátulas</button></div></div></div>
      ${modo === "caratulas" ? caratulas : lista}`);
    $$("[data-psvista]").forEach((b) => (b.onclick = () => { try { localStorage.setItem("filora.persona.vista", b.dataset.psvista); } catch (e) { /* */ } filmo(); rellenar(); }));
    $$("[data-psrol]").forEach((b) => (b.onclick = () => { st.rol = b.dataset.psrol; filmo(); rellenar(); }));
    const o = $("#psOrden"); if (o) o.onchange = () => { st.orden = o.value; filmo(); rellenar(); };
  }
  pinta();
  // después, sin hacer esperar: notas de IMDb (para la tabla y el % de las que te faltan) y carteles
  await notasImdbLista([...new Set([...suyas, ...[...L].sort((a, b) => b.sl - a.sl).slice(0, 30)])]);
  if (location.hash !== yo) return;
  pinta();
  const lote = await cartelesWiki([...L].sort((a, b) => b.sl - a.sl).map((x) => x.w).filter(Boolean).slice(0, 300)).catch(() => ({}));
  for (const x of L) if (x.w && lote[x.w]) cart[x.q] = lote[x.w];
  if (location.hash !== yo) return;
  rellenar();
  if (typeof posterWeb === "function") {
    const faltan = [...suyas, ...[...L].sort((a, b) => b.sl - a.sl)].filter((x, i, A) => !cart[x.q] && x.i && A.indexOf(x) === i).slice(0, 60);
    for (let i = 0; i < faltan.length; i += 8) {
      await Promise.all(faltan.slice(i, i + 8).map(async (x) => { const r = await posterWeb({ ids: { imdb: x.i } }).catch(() => ({})); if (r.poster) cart[x.q] = r.poster; }));
      if (location.hash !== yo) break;
      rellenar();
    }
  }
  cacheGuardar("pcart." + q, cart);
};
