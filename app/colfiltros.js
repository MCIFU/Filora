// Colección · más filtros (dic-2026, petición del usuario): temas, dónde transcurre, en qué se basa, productora y
// distribuidora (Wikidata, de las películas con id de Wikidata, guardado en IndexedDB) y recaudación (Box Office Mojo e
// ICAA, ya en tu colección): al elegir una cifra se ordena por ella y las carátulas enseñan ese dinero en vez de la nota.

// ---------------------------------------------------------------- recaudación
const DINERO = [
  ["mundial", "Total mundial", "Taquilla en todo el mundo (Box Office Mojo)"],
  ["apertura", "Estreno en EE. UU.", "Primer fin de semana en EE. UU. y Canadá"],
  ["domestica", "EE. UU. y Canadá", "Lo que recaudó en EE. UU. y Canadá"],
  ["internacional", "Internacional", "Fuera de EE. UU. y Canadá"],
  ["espRec", "España · recaudación", "Recaudación en cines de España (ICAA, en euros)"],
  ["espEsp", "España · espectadores", "Espectadores en cines de España (ICAA)"],
];
function dineroDe(p, k) {
  if (!k) return null;
  const t = p.taquilla || {}, e = p.espana || {};
  const v = k.startsWith("pais:") ? (t.paises || {})[k.slice(5)] : k === "espRec" ? e.rec : k === "espEsp" ? e.esp : t[k];
  return typeof v === "number" && v > 0 ? v : null;
}
function dineroTxt(v, k) {
  if (v == null) return "–";
  if (k === "espRec") return eurosCp(v);
  if (k === "espEsp") return v >= 1e6 ? `${(v / 1e6).toLocaleString("es-ES", { maximumFractionDigits: 1 })} M esp.` : `${fmtInt(v)} esp.`;
  return money(v);
}
const dineroNombre = (k) => (k && k.startsWith("pais:") ? (typeof paisEs === "function" ? paisEs(k.slice(5)) : k.slice(5)) : (DINERO.find((d) => d[0] === k) || [])[1] || "");
// el desplegable: las cifras generales y luego cada país con las películas que tienen dato
function dineroSelectHTML(c) {
  const P = S.db.peliculas, cuenta = (k) => P.filter((p) => dineroDe(p, k) != null).length;
  const gen = DINERO.map(([k, l, tip]) => [k, l, tip, cuenta(k)]).filter((x) => x[3]);
  const paises = new Map();
  for (const p of P) for (const [n, v] of Object.entries((p.taquilla || {}).paises || {})) if (v > 0) paises.set(n, (paises.get(n) || 0) + 1);
  const L = [...paises].map(([n, k]) => [n, typeof paisEs === "function" ? paisEs(n) : n, k]).sort((a, b) => (a[1] === "España" ? -1 : b[1] === "España" ? 1 : b[2] - a[2] || a[1].localeCompare(b[1], "es")));
  if (!gen.length && !L.length) return `<p class="cl-nota">Aún no hay taquilla en tu colección: se completa sola al abrir cada película o con «Completar».</p>`;
  return `<select class="select" id="fdinero" aria-label="Recaudación"><option value="">Sin ordenar por dinero</option>
    ${gen.map(([k, l, tip, n]) => `<option value="${k}" title="${esc(tip)}" ${c.dinero === k ? "selected" : ""}>${esc(l)} (${n})</option>`).join("")}
    ${L.length ? `<optgroup label="Por países (Box Office Mojo)">${L.map(([n, es, k]) => `<option value="pais:${esc(n)}" ${c.dinero === "pais:" + n ? "selected" : ""}>${esc(es)} (${k})</option>`).join("")}</optgroup>` : ""}</select>
    <p class="cl-nota">Ordena de más a menos y las carátulas enseñan esa cifra en vez de la nota.</p>`;
}

// ---------------------------------------------------------------- clasificación de Wikidata
// por película (Q): [valor, tipo, obra] con tipo g = género (P136), t = tema (P921), l = dónde transcurre (P840),
// b = clase de la obra en que se basa (P144 → P31), p = productora (P272), d = distribuidora (P750, sin las de otros países)
const CLF = { prom: null, n: -1, datos: null };
const BASADA = [
  ["una novela", ["Q8261", "Q1667921", "Q149537", "Q7725310", "Q112983"]],
  ["un cómic", ["Q1004", "Q14406742", "Q838795", "Q21198342", "Q8274", "Q725377", "Q1760610", "Q74262765", "Q20650540"]],
  ["un videojuego", ["Q7889", "Q7058673"]],
  ["una obra de teatro", ["Q25379", "Q2743", "Q1344", "Q7777570", "Q116476516"]],
  ["un cuento o relato", ["Q49084", "Q699", "Q1640824", "Q17991521"]],
  ["otra película", ["Q11424", "Q24869", "Q202866", "Q506240", "Q24856", "Q229390", "Q1261214"]],
  ["una serie", ["Q5398426", "Q581714", "Q1259759", "Q15416", "Q526877", "Q63952888"]],
  ["hechos reales", ["Q5", "Q1190554", "Q1656682", "Q178561", "Q198", "Q3839081", "Q13418847", "Q8065", "Q2223653", "Q3882219"]],
  ["un libro", ["Q571", "Q7725634", "Q47461344", "Q277759", "Q36279", "Q1279564", "Q17518461"]],
  ["un poema", ["Q5185279", "Q482"]],
  ["una canción", ["Q7366", "Q105543609", "Q134556"]],
  ["un artículo", ["Q191067", "Q5707594", "Q13442814", "Q1092563", "Q17633526"]],
  ["un personaje", ["Q95074", "Q15632617", "Q15773347", "Q1114461"]],
];
const BASADA_DE = new Map(BASADA.flatMap(([n, L], i) => L.map((q) => [q, i])));
// géneros que ya están en el filtro de Género (o combinaciones de ellos): no son «temas»
const GEN_AMPLIOS = new Set(("drama dramatico dramatica comedia comico comica accion aventura aventuras animacion animada animado ciencia ficcion fantasia fantastico fantastica " +
  "terror horror thriller suspense suspenso romance romantico romantica musical belico belica western superheroes superheroe misterio biografico biografica biografia " +
  "historico historica familiar infantil documental crimen criminal policiaco policiaca independiente arte ensayo largometraje cortometraje genero ficcion " +
  "film films movie pelicula peliculas cine filme de del la las los el y e o en con sobre a").split(" "));
const normT = (s) => String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9ñ]+/g, " ").trim();
const mayus = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
// «película de zombis» → «Zombis»; «cine negro» se queda; «película dramática» o «comedia romántica» → nada (ya es Género)
function temaDeGenero(n) {
  if (!n) return null;
  if (/^(pel[ií]cula|film|filme|cine)s? basad[ao]s? en/i.test(n) && !/hechos|real/i.test(n)) return null; // eso es «Basada en»
  if (normT(n).split(" ").every((w) => GEN_AMPLIOS.has(w))) return null;
  const m = /^(?:pel[ií]culas?|cine|filmes?|films?)\s+(?:de\s+la|de\s+las|de\s+los|del|de|sobre)\s+(.+)$/i.exec(n);
  return mayus((m ? m[1] : n).trim());
}
async function cargarClasif() {
  const P = S.db.peliculas.filter((p) => /^Q\d+$/.test((p.ids || {}).wikidata || ""));
  if (CLF.prom && CLF.n === P.length) return CLF.prom;
  CLF.n = P.length;
  CLF.prom = (async () => {
    const c = await CP_IDB.leer("clasif1");
    const guard = c && c.v && c.v.t0 && Date.now() - c.v.t0 < 30 * 864e5 ? c.v : { t0: Date.now(), d: {} }; // se renueva entera al mes
    const raw = guard.d;
    const nuevas = [...new Set(P.map((p) => p.ids.wikidata))].filter((q) => !raw[q]);
    if (nuevas.length) {
      const lotes = [];
      for (let i = 0; i < nuevas.length; i += 150) lotes.push(nuevas.slice(i, i + 150));
      const res = await Promise.all(lotes.map((L) => sparqlRapido(`SELECT ?f ?v ?k ?o WHERE { VALUES ?f { ${L.map((q) => "wd:" + q).join(" ")} }
        { ?f wdt:P136 ?v BIND("g" AS ?k) } UNION { ?f wdt:P921 ?v BIND("t" AS ?k) } UNION { ?f wdt:P840 ?v BIND("l" AS ?k) }
        UNION { ?f wdt:P144 ?o . ?o wdt:P31 ?v BIND("b" AS ?k) } UNION { ?f wdt:P272 ?v BIND("p" AS ?k) }
        UNION { ?f p:P750 ?st . ?st ps:P750 ?v . OPTIONAL { ?st pq:P17 ?pa } FILTER(!BOUND(?pa) || ?pa IN (wd:Q30, wd:Q29, wd:Q145)) BIND("d" AS ?k) } }`).then((r) => [L, r], () => [L, null])));
      for (const [L, r] of res) {
        if (!r) continue; // ese lote falló: se pide otra vez la próxima
        for (const q of L) raw[q] = [];
        for (const b of r) { const f = qDe(b.f.value), v = qDe(b.v.value); if (raw[f] && v) raw[f].push(b.o ? [v, b.k.value, qDe(b.o.value)] : [v, b.k.value]); }
      }
      CP_IDB.guardar("clasif1", guard);
    }
    // nombres (guardados 60 días): solo los que falten
    const e = await CP_IDB.leer("clasifet1"), et = e && e.v && Date.now() - e.t < 60 * 864e5 ? e.v : {};
    const faltan = [...new Set(Object.values(raw).flat().filter((x) => x[1] !== "b").map((x) => x[0]))].filter((q) => !(q in et));
    if (faltan.length) {
      const n = await etiquetasWD(faltan).catch(() => null);
      if (n) { for (const q of faltan) et[q] = n[q] || ""; CP_IDB.guardar("clasifet1", et); }
    }
    return { raw, et };
  })();
  CLF.prom.catch(() => { CLF.prom = null; CLF.n = -1; });
  return CLF.prom;
}
// de lo guardado a lo que usa el filtro: por película, conjuntos de temas, lugares, «basada en», productoras y distribuidoras
function clasificar({ raw, et }) {
  const porPeli = new Map(), nombresEmp = new Map(), vistos = { p: new Map(), d: new Map() };
  const clave = (n) => palabrasEmp(n).filter((w) => w.length > 1).join(" "); // «S.L.», «S.A.U.»: fuera
  const anotaEmp = (rol, n) => { const k = clave(n); if (!k || TIENDAS.test(n)) return null; const m = vistos[rol].get(k) || new Map(); m.set(n, (m.get(n) || 0) + 1); vistos[rol].set(k, m); return k; };
  for (const p of S.db.peliculas) {
    const q = (p.ids || {}).wikidata, F = q && raw[q];
    const x = { temas: new Set(), lugares: new Set(), basada: new Set(), prod: new Set(), dist: new Set(), wd: !!F };
    if (F) {
      const obras = new Map();
      for (const [v, k, o] of F) {
        const n = et[v];
        if (k === "g") { const t = temaDeGenero(n); if (t) x.temas.add(t); }
        else if (k === "t" && n && !/^Q\d+$/.test(n)) x.temas.add(mayus(n));
        else if (k === "l" && n) x.lugares.add(n);
        else if (k === "b") { const i = BASADA_DE.has(v) ? BASADA_DE.get(v) : 99; obras.set(o, Math.min(obras.get(o) ?? 99, i)); }
        else if ((k === "p" || k === "d") && n) { const c = anotaEmp(k, n); if (c) x[k === "p" ? "prod" : "dist"].add(c); }
      }
      for (const i of obras.values()) x.basada.add(i === 99 ? "otra obra" : BASADA[i][0]);
      if (!F.some((f) => f[1] === "b")) x.basada.add("_orig");
    }
    // España (ICAA): productoras con su porcentaje y la distribuidora
    const e = p.espana || {};
    for (const [n] of e.prod || []) { const c = anotaEmp("p", n); if (c) x.prod.add(c); }
    for (const n of (e.dist || []).slice(0, 1)) { const c = anotaEmp("d", n); if (c) x.dist.add(c); }
    porPeli.set(p.id, x);
  }
  // el nombre que más se repite para cada empresa
  for (const rol of ["p", "d"]) for (const [k, m] of vistos[rol]) if (!nombresEmp.has(k)) nombresEmp.set(k, [...m].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0][0]);
  const cuenta = (campo) => { const m = new Map(); for (const x of porPeli.values()) for (const v of x[campo]) m.set(v, (m.get(v) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), "es")); };
  return { porPeli, nombresEmp, temas: cuenta("temas"), lugares: cuenta("lugares"), basada: cuenta("basada"), prod: cuenta("prod"), dist: cuenta("dist"), conWd: [...porPeli.values()].filter((x) => x.wd).length };
}
const clasifActiva = (c) => !!((c.temas || []).length || c.lugar || c.basada || c.prod || c.dist);
function pasaClasif(p, c) {
  if (!clasifActiva(c)) return true;
  const D = CLF.datos; if (!D) return true; // aún cargando: se vuelve a pintar al llegar
  const x = D.porPeli.get(p.id); if (!x) return false;
  if ((c.temas || []).length && !c.temas.some((t) => x.temas.has(t))) return false;
  if (c.lugar && !x.lugares.has(c.lugar)) return false;
  if (c.basada && !x.basada.has(c.basada)) return false;
  if (c.prod && !x.prod.has(c.prod)) return false;
  if (c.dist && !x.dist.has(c.dist)) return false;
  return true;
}
const basadaTxt = (b) => (b === "_orig" ? "Guion original" : `Basada en ${b}`);
const empNombre = (k) => (CLF.datos && CLF.datos.nombresEmp.get(k)) || k;
// las etiquetas de filtros activos (se quitan con un clic, como las demás)
function clasifChips(c, quita) {
  return [...(c.temas || []).map((t) => quita("tema", t, t)), c.lugar ? quita("lugar", null, `en ${c.lugar}`) : "", c.basada ? quita("basada", null, basadaTxt(c.basada)) : "",
    c.prod ? quita("prod", null, `producida por ${empNombre(c.prod)}`) : "", c.dist ? quita("dist", null, `distribuida por ${empNombre(c.dist)}`) : "",
    c.dinero ? quita("dinero", null, `recaudación: ${dineroNombre(c.dinero)}`) : ""].join("");
}
const clasifCuenta = (c) => (c.temas || []).length + ["lugar", "basada", "prod", "dist", "dinero"].filter((k) => c[k]).length;
// el bloque del panel lateral: se pinta «Cargando…» y luego con los datos; redibuja si había filtros puestos
function pintarClasif(v, c, otra, draw) {
  const box = v.querySelector("#clExtra");
  if (!box) return;
  const pinta = () => {
    const D = CLF.datos;
    if (!D.conWd) { box.innerHTML = `<p class="cl-nota">Temas, productoras y distribuidoras salen de Wikidata: ninguna película tiene aún su ficha (se completa sola).</p>`; return; }
    const chk = ([t, n]) => `<label class="cl-check" data-tnom="${esc(normT(t))}"><input type="checkbox" data-tema="${esc(t)}" ${c.temas.includes(t) ? "checked" : ""}><span>${esc(t)}</span><small>${n}</small></label>`;
    const T = D.temas, vis = T.filter(([t], i) => i < 12 || c.temas.includes(t)), resto = T.filter((x) => !vis.includes(x));
    const sel = (id, L, val, txt, todos) => `<select class="select" id="${id}"><option value="">${todos}</option>${L.map(([k, n]) => `<option value="${esc(k)}" ${val === k ? "selected" : ""}>${esc(txt(k))} (${n})</option>`).join("")}</select>`;
    box.innerHTML = `
      ${T.length ? `<div class="cl-grupo cl-temas"><h4>Temas</h4><label class="search cl-tbusca">${icon("search")}<input class="input" id="ftemaq" placeholder="Buscar tema (zombis, Nueva York…)" autocomplete="off"></label>
        <div id="clTemasL">${vis.map(chk).join("")}${resto.length ? `<details class="cl-mas" id="clTemasMas"><summary>${resto.length} más</summary>${resto.map(chk).join("")}</details>` : ""}</div>
        <p class="cl-nota" id="clTemasNada" hidden>Ningún tema con ese nombre.</p></div>` : ""}
      ${D.lugares.length ? `<div class="cl-grupo"><h4>Transcurre en</h4>${sel("flugar", D.lugares, c.lugar, (k) => k, "Cualquier sitio")}</div>` : ""}
      ${D.basada.length ? `<div class="cl-grupo"><h4>Basada en</h4>${sel("fbasada", D.basada, c.basada, (k) => (k === "_orig" ? "Guion original" : mayus(k)), "Cualquiera")}</div>` : ""}
      ${D.prod.length ? `<div class="cl-grupo"><h4>Productora</h4>${sel("fprod", D.prod, c.prod, empNombre, "Todas")}</div>` : ""}
      ${D.dist.length ? `<div class="cl-grupo"><h4>Distribuidora</h4>${sel("fdist", D.dist, c.dist, empNombre, "Todas")}</div>` : ""}
      <p class="cl-nota">De ${D.conWd} ${D.conWd === 1 ? "película" : "películas"} con ficha en Wikidata${S.db.peliculas.some((p) => p.espana) ? " y el catálogo del ICAA" : ""}.</p>`;
    $$("[data-tema]", box).forEach((cb) => (cb.onchange = () => { const t = cb.dataset.tema, i = c.temas.indexOf(t); if (cb.checked && i < 0) c.temas.push(t); if (!cb.checked && i >= 0) c.temas.splice(i, 1); otra(); }));
    const tq = box.querySelector("#ftemaq");
    if (tq) tq.oninput = () => {
      const q = normT(tq.value); let n = 0;
      $$("[data-tnom]", box).forEach((l) => { const si = !q || l.dataset.tnom.includes(q); l.hidden = !si; n += si; });
      const mas = box.querySelector("#clTemasMas"); if (mas && q) mas.open = true;
      box.querySelector("#clTemasNada").hidden = !!n;
    };
    for (const [id, k] of [["flugar", "lugar"], ["fbasada", "basada"], ["fprod", "prod"], ["fdist", "dist"]]) { const s = box.querySelector("#" + id); if (s) s.onchange = () => { c[k] = s.value; otra(); }; }
  };
  if (CLF.datos && CLF.n === S.db.peliculas.filter((p) => /^Q\d+$/.test((p.ids || {}).wikidata || "")).length) { CLF.datos = clasificar(CLF.raw); pinta(); return; }
  box.innerHTML = `<div class="cl-grupo"><h4>Temas, productoras y distribuidoras</h4><p class="cl-nota"><span class="bobina"></span> Cargando de Wikidata…</p></div>`;
  cargarClasif().then((r) => {
    CLF.raw = r; CLF.datos = clasificar(r);
    if (!box.isConnected) return;
    pinta();
    if (clasifActiva(c)) draw();
  }).catch(() => { if (box.isConnected) box.innerHTML = `<p class="cl-nota">No se han podido cargar los temas de Wikidata. Vuelve a entrar en un rato.</p>`; });
}
