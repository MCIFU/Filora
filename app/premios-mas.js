/* ============================================================
   Filora · Más premios
   - Cualquier premio de Wikidata con su historia (#/premios?p=Q…): mismas vistas que los 9 de Filora,
     con el laurel en vez de una estatuilla propia.
   - Directorio de premios (#/premios?ver=todos) y buscador.
   - Récords de un premio o de una categoría (#/premios?p=…&ver=records&rc=…).
   - Edición de un año, todas las categorías (#/premios?p=…&ver=edicion&a=AAAA).
   ============================================================ */
// los 9 de Filora en Wikidata (para no cargar dos veces el mismo premio)
const PREMIOS_WD = { oscar: "Q19020", globo: "Q1011547", emmy: "Q1044427", bafta: "Q732997", cannes: "Q28444913",
  cesar: "Q174389", europeo: "Q223740", feroz: "Q15728786", goya: "Q212828" };
// [Q, nombre, de dónde]
const PREMIOS_MAS = [
  ["Festivales", [["Q108773780", "Venecia", "Mostra de Venecia · Italia"], ["Q130871", "Berlín", "Berlinale · Alemania"], ["Q622423", "San Sebastián", "España"],
    ["Q189887", "Sundance", "Cine independiente · EE. UU."], ["Q1666554", "Róterdam", "Países Bajos"], ["Q975945", "Sitges", "Cine fantástico · España"],
    ["Q332869", "Karlovy Vary", "Chequia"], ["Q5944699", "Málaga", "Cine en español · España"], ["Q390018", "Toronto", "Canadá"], ["Q1408677", "Annecy", "Animación · Francia"]]],
  ["Academias de otros países", [["Q31579", "David di Donatello", "Italia"], ["Q708731", "Premio del Cine Alemán", "Alemania"], ["Q1546403", "Ariel", "México"],
    ["Q16621678", "Platino", "Cine iberoamericano"], ["Q3117505", "Gaudí", "Cataluña"], ["Q693797", "Lumières", "Prensa extranjera en Francia"],
    ["Q194258", "Academia Japonesa", "Japón"], ["Q19409", "Hong Kong Film Awards", "Hong Kong"], ["Q28054019", "Caballo de Oro", "Taiwán"],
    ["Q496730", "Dragón Azul", "Corea del Sur"], ["Q594504", "Asian Film Awards", "Asia"], ["Q979103", "Magritte", "Bélgica"],
    ["Q1359606", "Guldbagge", "Suecia"], ["Q1453733", "Robert", "Dinamarca"], ["Q889842", "Bodil", "Crítica de Dinamarca"],
    ["Q453745", "Amanda", "Noruega"], ["Q1258149", "Jussi", "Finlandia"], ["Q431668", "Nika", "Rusia"]]],
  ["Sindicatos, crítica y prensa", [["Q268200", "Sindicato de Actores (SAG)", "EE. UU."], ["Q7585305", "Critics' Choice", "Crítica de EE. UU."],
    ["Q1111310", "Sindicato de Directores (DGA)", "EE. UU."], ["Q3406648", "Sindicato de Productores (PGA)", "EE. UU."], ["Q1415017", "Sindicato de Guionistas (WGA)", "EE. UU."],
    ["Q1133614", "National Board of Review", "EE. UU."], ["Q1538791", "Gotham", "Cine independiente · Nueva York"], ["Q40024", "Satellite", "Prensa internacional · EE. UU."],
    ["Q22342909", "Medallas del CEC", "Círculo de Escritores Cinematográficos · España"]]],
  ["Animación, género y otros", [["Q566905", "Annie", "Animación"], ["Q105447", "Saturn", "Ciencia ficción, fantasía y terror"], ["Q40237", "Razzie", "Lo peor del año"]]],
];
const esPremioQ = (x) => /^Q\d+$/.test(x || "");
const localDeQ = (q) => (Object.entries(PREMIOS_WD).find(([, v]) => v === q) || [])[0] || null;
const nombreMas = (q) => { for (const [, L] of PREMIOS_MAS) { const x = L.find((y) => y[0] === q); if (x) return x; } return null; };
const qDe = (v) => String(v || "").split("/").pop();
const sinQ = (t) => (t && !/^Q\d+$/.test(t) ? t : "");
const limpioWD = (t) => String(t || "").replace(/^(Anexo|Annex)\s*:\s*/i, "").replace(/^./, (x) => x.toUpperCase());

// categorías de un premio: las que son parte de él, sus subclases o las que entrega (festivales); por uso
async function categoriasWD(fam) {
  const F = await sparqlWD(`SELECT ?cat ?catLabel (COUNT(DISTINCT ?s) AS ?n) WHERE {
    { ?cat wdt:P361 wd:${fam} } UNION { ?cat wdt:P31 wd:${fam} } UNION { ?cat wdt:P279 wd:${fam} } UNION { ?cat wdt:P1027 ?o . ?o wdt:P361* wd:${fam} }
    ?x p:P1411|p:P166 ?s . ?s ps:P1411|ps:P166 ?cat .
    SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en,mul". } } GROUP BY ?cat ?catLabel ORDER BY DESC(?n) LIMIT 40`);
  return F.map((b) => ({ id: qDe(b.cat.value), n: limpioWD(sinQ(b.catLabel.value)), total: +b.n.value })).filter((c) => c.n && c.total >= 2 && c.id !== fam);
}
// una categoría suelta (de la ficha de una persona o de una película) -> el premio al que pertenece
async function familiaPremio(q) {
  if (localDeQ(q)) return { p: localDeQ(q) };
  if (nombreMas(q)) return { p: q };
  const k = "premfam1." + q, hit = cacheLeer(k, 30);
  if (hit) return hit;
  let out = { p: q };
  const propias = await categoriasWD(q).catch(() => []);
  if (propias.length < 2) {
    const filas = await sparqlWD(`SELECT ?p (COUNT(DISTINCT ?c) AS ?n) WHERE {
      wd:${q} (wdt:P361|wdt:P31|wdt:P279|wdt:P1027)/wdt:P361* ?p .
      { ?c wdt:P361 ?p } UNION { ?c wdt:P31 ?p } UNION { ?c wdt:P279 ?p } UNION { ?c wdt:P1027 ?p } } GROUP BY ?p`).catch(() => []);
    // fuera las clases genéricas («premio cinematográfico», «premio al mejor actor»…), que tienen cientos
    const P = filas.map((b) => ({ p: qDe(b.p.value), n: +b.n.value })).filter((x) => x.p !== q && x.n >= 2 && x.n <= 200);
    const f = P.find((x) => localDeQ(x.p) || nombreMas(x.p)) || P.sort((a, b) => b.n - a.n)[0];
    if (f) out = { p: localDeQ(f.p) || f.p, c: q };
  }
  cacheGuardar(k, out);
  return out;
}
// la historia de un premio desde Wikidata, en el mismo formato que data/premios/<id>.json
async function premioWD(q) {
  const k = "premiowd1." + q, hit = cacheLeer(k, 7);
  if (hit) return hit;
  const [E, cats0] = await Promise.all([entidadesWD([q], "labels|descriptions|sitelinks", "eswiki|enwiki"), categoriasWD(q)]);
  const e = E[q] || {}, mas = nombreMas(q);
  const nombre = limpioWD(etiqueta(e)) || (mas && mas[1]) || q;
  const desc = ((e.descriptions || {}).es || (e.descriptions || {}).en || {}).value || (mas && mas[2]) || "";
  const cats = (cats0.length ? cats0 : [{ id: q, n: nombre, total: 0 }]).slice(0, 30);
  const lotes = [];
  for (let i = 0; i < cats.length; i += 5) lotes.push(cats.slice(i, i + 5));
  const filas = [];
  // de tres en tres consultas (la pasarela del PC guarda cada una en disco)
  for (let i = 0; i < lotes.length; i += 3) {
    const R = await Promise.all(lotes.slice(i, i + 3).map((L) => sparqlWD(`SELECT ?cat ?s ?x ?xLabel ?tipo ?fecha ?fc ?obra ?obraLabel ?humano ?imdb ?imdbObra ?pub WHERE {
      VALUES ?cat { ${L.map((c) => "wd:" + c.id).join(" ")} }
      { ?x p:P1411 ?s . ?s ps:P1411 ?cat . BIND("n" AS ?tipo) } UNION { ?x p:P166 ?s . ?s ps:P166 ?cat . BIND("g" AS ?tipo) }
      OPTIONAL { ?s pq:P585 ?fecha } OPTIONAL { ?s pq:P805 ?cer . ?cer wdt:P585 ?fc }
      OPTIONAL { ?s pq:P1686 ?obra . OPTIONAL { ?obra wdt:P345 ?imdbObra } }
      OPTIONAL { ?x wdt:P31 wd:Q5 . BIND(1 AS ?humano) }
      OPTIONAL { ?x wdt:P345 ?imdb }
      OPTIONAL { ?x wdt:P577 ?pub }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en,mul". } }`).catch(() => [])));
    R.forEach((r) => filas.push(...r));
  }
  // una fila por declaración (P577 puede repetirla): fecha de la ceremonia o, si no hay, la del estreno
  const S2 = new Map();
  for (const b of filas) {
    const v = (x) => (b[x] ? b[x].value : null);
    const s = S2.get(v("s")) || { cat: qDe(v("cat")), x: qDe(v("x")), n: sinQ(v("xLabel")), tipo: v("tipo"), fecha: v("fecha") || v("fc"), pub: null,
      obra: v("obra") ? { t: sinQ(v("obraLabel")), q: qDe(v("obra")), i: v("imdbObra") || undefined } : null, h: !!v("humano"), i: v("imdb") };
    if (v("pub") && (!s.pub || v("pub") < s.pub)) s.pub = v("pub");
    if (!s.fecha && (v("fecha") || v("fc"))) s.fecha = v("fecha") || v("fc");
    S2.set(v("s"), s);
  }
  const ediciones = {}, porCat = new Map();
  for (const s of S2.values()) {
    const f = s.fecha || s.pub, anio = f ? +f.slice(0, 4) : null;
    if (!anio || !s.n) continue;
    const L = porCat.get(s.cat) || new Map();
    const kk = `${s.x}|${anio}|${(s.obra && s.obra.q) || ""}`;
    const x = L.get(kk) || { n: s.n, q: s.x };
    if (s.tipo === "g") x.g = 1;
    if (s.h) x.h = 1;
    if (s.i) x.i = s.i;
    if (s.obra && s.obra.t) x.o = s.obra;
    if (s.fecha) x.d = s.fecha.slice(0, 10); // fecha exacta de la ceremonia: para las edades
    x._a = anio;
    L.set(kk, x);
    porCat.set(s.cat, L);
  }
  const categorias = [];
  for (const c of cats) {
    const L = [...((porCat.get(c.id) || new Map()).values())];
    if (!L.length) continue;
    for (const x of L) { const a = x._a; delete x._a; ((ediciones[a] = ediciones[a] || {})[c.id] = ediciones[a][c.id] || []).push(x); }
    categorias.push({ id: c.id, n: c.n, persona: L.filter((x) => x.h).length > L.length / 2, total: L.length });
  }
  for (const cs of Object.values(ediciones)) for (const L of Object.values(cs)) L.sort((a, b) => (b.g || 0) - (a.g || 0) || porEs(a.n, b.n));
  const anios = Object.keys(ediciones).map(Number).sort((a, b) => a - b);
  const D = { id: q, nombre, desc, wikidata: q, generico: 1, desde: anios[0] || null, hasta: anios[anios.length - 1] || null, categorias, ediciones };
  if (categorias.length && JSON.stringify(D).length < 1.5e6) cacheGuardar(k, D);
  return D;
}

// ---------------------------------------------------------------- edades (nacimiento y muerte, Wikidata)
// Solo fechas con el día (precisión 11): con el año solo, la edad podría fallar en uno.
let NACIM = null;
async function nacimientosWD(qs, progreso) {
  if (!NACIM) {
    // las de los 9 premios de Filora vienen hechas (tools/nacimientos.py); el resto, de Wikidata y guardadas
    const hechas = await fetch("data/nacimientos.json").then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
    NACIM = { ...hechas, ...(cacheLeer("nacim1", 120) || {}) };
  }
  const faltan = [...new Set(qs)].filter((q) => esPremioQ(q) && !(q in NACIM));
  const lotes = [];
  for (let i = 0; i < faltan.length; i += 300) lotes.push(faltan.slice(i, i + 300));
  let hechos = 0;
  // de uno en uno (Wikidata devuelve 429 si se le piden varios a la vez) y un reintento por lote
  for (const L of lotes) {
    const pedir = () => sparqlWD(`SELECT ?p ?b ?m WHERE { VALUES ?p { ${L.map((q) => "wd:" + q).join(" ")} }
      ?p p:P569/psv:P569 ?v . ?v wikibase:timeValue ?b ; wikibase:timePrecision ?pr . FILTER(?pr >= 11)
      OPTIONAL { ?p wdt:P570 ?m } }`);
    const F = await pedir().catch(() => new Promise((ok) => setTimeout(ok, 3000)).then(pedir)).catch(() => null);
    hechos += L.length;
    if (progreso) progreso(hechos, faltan.length);
    if (!F) continue; // sin respuesta: se intentará otra vez
    for (const q of L) NACIM[q] = 0;
    for (const b of F) NACIM[qDe(b.p.value)] = [b.b.value.slice(0, 10), b.m ? b.m.value.slice(0, 10) : ""];
  }
  if (faltan.length) { const propias = {}; for (const q of faltan) if (q in NACIM) propias[q] = NACIM[q]; cacheGuardar("nacim1", { ...(cacheLeer("nacim1", 120) || {}), ...propias }); }
  return NACIM;
}
// mes aproximado de cada ceremonia (para la edad) cuando no hay fecha exacta
const CEREMONIA_MES = { oscar: 3, globo: 1, emmy: 9, bafta: 2, cannes: 5, cesar: 2, europeo: 12, feroz: 1, goya: 2 };
const fechaCeremonia = (id, a, e) => (e && e.d) || `${a}-${String(CEREMONIA_MES[id] || 6).padStart(2, "0")}-15`;
const diasEntre = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
function edadEn(nac, fecha) {
  const [y1, m1, d1] = nac.split("-").map(Number), [y2, m2, d2] = fecha.split("-").map(Number);
  let anios = y2 - y1 - (m2 < m1 || (m2 === m1 && d2 < d1) ? 1 : 0);
  const ult = new Date(Date.UTC(y1 + anios, m1 - 1, d1)), dias = Math.round((Date.UTC(y2, m2 - 1, d2) - ult) / 864e5);
  return { anios, dias, total: diasEntre(nac, fecha) };
}
const edadTxt = (x) => `${x.anios} años${x.anios < 30 || x.anios > 75 ? ` y ${x.dias} días` : ""}`;

// ---------------------------------------------------------------- récords
// alcance: "" = todo el premio (sin categorías técnicas ni honoríficas), o el id de una categoría
const NO_RECORD = /cient[ií]fic|t[eé]cnic|honor|gordon|bonner|juvenil|thalberg|humanitar|scientific|technical|honorary|premio especial|special award|special achievement|trayectoria|lifetime|career|de oro honor|m[eé]rito|merit|commendation|hersholt|memorial|award of/i;
const VARIANTE = /color|blanco y negro|black.and.white/i;
const catBase = (n) => corto(n).toLowerCase().replace(/\s*[(-]?\s*(en )?(color|blanco y negro|black.and.white)\)?/g, "").trim();
// oficio de cada categoría, para ver los récords solo de actores, directores, compositores…
// (el orden importa: «dirección de fotografía» es fotografía y «edición de sonido», sonido)
const OFICIOS = [
  ["int", "Interpretación", /\bactor|actriz|actress|interpretaci|performance|estrella|newcomer|revelaci[oó]n|jameson|young actor/i],
  ["actriz", "Actrices", /actriz|actress|interpretaci[oó]n femenina|estrella del a[nñ]o.?-?\s*actriz/i],
  ["actor", "Actores", /\bactor\b(?! o actriz)|interpretaci[oó]n masculina|estrella del a[nñ]o.?-?\s*actor/i],
  ["foto", "Fotografía", /fotograf|cinematograph/i],
  ["arte", "Diseño de producción", /dise[nñ]o de producci|direcci[oó]n art|art direction|decorado|escenograf|production design/i],
  ["vest", "Vestuario", /vestuario|costume/i],
  ["maq", "Maquillaje y peluquería", /maquillaje|make-?up|peluquer/i],
  ["son", "Sonido", /sonido|\bsound/i],
  ["efe", "Efectos", /efectos|effects/i],
  ["dir", "Dirección", /director(?! de (fotograf|arte))|direcci[oó]n(?! (art|de (producci|fotograf|arte)))|directing|[oó]pera prima|novel|c[aá]mara de oro/i],
  ["gui", "Guion", /gui[oó]n|guionista|argumento|screenplay|writing|adaptaci[oó]n|story/i],
  ["mus", "Música", /m[uú]sic|banda sonora|canci[oó]n|score|\bsong|compositor|partitura/i],
  ["mon", "Montaje", /montaje|film editing|\bediting/i],
  ["prod", "Producción", /productor|producci[oó]n|thalberg/i],
];
const NOMBRE_OFICIO = Object.fromEntries(OFICIOS.map(([k, n]) => [k, n]));
// los oficios de una categoría: «actriz de reparto» es interpretación y actrices; fotografía, arte, vestuario… van antes
// que dirección para que «dirección de fotografía» no cuente como dirección
const OFICIOS_CAT = new Map(); // se pregunta por cada candidatura: el resultado se recuerda por nombre
function oficiosCat(nombre) {
  let r = OFICIOS_CAT.get(nombre);
  if (!r) OFICIOS_CAT.set(nombre, (r = oficiosCat1(nombre)));
  return r;
}
function oficiosCat1(nombre) {
  const n = corto(nombre || "");
  if (/casting|mejor reparto$/i.test(n)) return ["cast"];
  if (/variedades o m[uú]sica|variety, music/i.test(n)) return []; // programas de variedades: sus productores, no compositores
  const [, , INT] = OFICIOS[0], [, , AZ] = OFICIOS[1], [, , AC] = OFICIOS[2];
  if (INT.test(n)) return ["int", ...(AZ.test(n) ? ["actriz"] : AC.test(n) ? ["actor"] : [])];
  const k = OFICIOS.slice(3).find(([, , rx]) => rx.test(n));
  return k ? [k[0]] : [];
}
// oficio de una persona: el de la mayoría de sus candidaturas
function oficioPersona(C, nombres) {
  const n = new Map();
  for (const c of C) { const o = oficiosCat(nombres[c.cid]); const k = o.includes("int") ? "int" : o[0]; if (k) n.set(k, (n.get(k) || 0) + 1); }
  const k = [...n].sort((a, b) => b[1] - a[1])[0];
  return k ? k[0] : "";
}
// alcance: "" (todo), "of:<oficio>" o el id de una categoría
const RECORDS = new WeakMap(); // por premio: volver a la pestaña o cambiar de oficio no repite las cuentas
function recordsPremio(D, alcance) {
  let m = RECORDS.get(D);
  if (!m) RECORDS.set(D, (m = new Map()));
  const k = alcance || "";
  if (!m.has(k)) m.set(k, recordsPremio1(D, k));
  return m.get(k);
}
function recordsPremio1(D, alcance) {
  const nombres = Object.fromEntries(D.categorias.map((c) => [c.id, c.n]));
  const tipo = Object.fromEntries(D.categorias.map((c) => [c.id, c.persona]));
  const oficio = String(alcance || "").startsWith("of:") ? alcance.slice(3) : "";
  const una = (f) => { const m = new Map(); return (k) => { if (!m.has(k)) m.set(k, f(k)); return m.get(k); }; }; // cada categoría se mira una vez, no en cada edición
  const usar = una((cid) => (oficio ? !NO_RECORD.test(nombres[cid] || "") && oficiosCat(nombres[cid]).includes(oficio) : alcance ? cid === alcance : !NO_RECORD.test(nombres[cid] || "")));
  const baseDe = una((cid) => catBase(nombres[cid] || cid)), esVariante = una((cid) => VARIANTE.test(nombres[cid] || ""));
  // (las ediciones futuras son errores de año en las tablas de Wikipedia, como los efectos especiales del Goya)
  const anios = Object.keys(D.ediciones).map(Number).filter((a) => a <= new Date().getFullYear() && Object.keys(D.ediciones[a]).some(usar)).sort((a, b) => a - b);
  const idx = new Map(anios.map((a, i) => [a, i]));
  const personas = new Map(), pelis = new Map();
  let candidaturas = 0, premios = 0;
  for (const a of anios) {
    const cats = D.ediciones[a];
    const pelisAnio = new Map(); // película -> {cats: Map(categoría -> ganó y con quién)}
    for (const [cid, L] of Object.entries(cats)) {
      if (!usar(cid)) continue;
      const base = baseDe(cid), variante = esVariante(cid);
      for (const e of L) {
        candidaturas++; if (e.g) premios++;
        if (e.h && tipo[cid] !== false) {
          const o = personas.get(e.q) || { n: e.n, q: e.q, i: e.i, f: e.f, C: new Map() };
          const k = `${a}|${variante ? "~" + base : base}|${(e.o && e.o.q) || ""}`;
          const c = o.C.get(k) || { a, cid, g: false, o: e.o, d: e.d, variante };
          if (e.g) c.g = true;
          o.C.set(k, c);
          if (!o.i && e.i) o.i = e.i; if (!o.f && e.f) o.f = e.f;
          personas.set(e.q, o);
        }
        const f = peliDe(e);
        if (f && f.q && (f.t || f.n)) {
          const x = pelisAnio.get(f.q) || { f, cats: new Map() };
          const c = x.cats.get(cid) || { cid, variante, g: false, gente: new Set(), todos: new Set() };
          if (e.g) c.g = true;
          if (e.h) { c.todos.add(e.q); if (e.g) c.gente.add(e.q); }
          x.cats.set(cid, c);
          pelisAnio.set(f.q, x);
        }
      }
    }
    for (const [fq, x] of pelisAnio) {
      // Wikidata repite algunos premios (la categoría general y su variante «en color», «en blanco y negro»):
      // una variante no cuenta si tiene la misma gente que otra categoría de la película ese año (como estadisticasPremio)
      const C = [...x.cats.values()].map((c) => ({ ...c, gente: [...c.gente].sort().join(","), todos: [...c.todos].sort().join(",") }));
      const cuenta = (c, campo) => !c.variante || !c[campo] || !C.some((d) => d !== c && d[campo] === c[campo] && (!d.variante || d.cid < c.cid));
      const g = C.filter((c) => c.g && cuenta(c, "gente")).length, n = C.filter((c) => cuenta(c, "todos")).length;
      const o = pelis.get(fq) || { t: x.f.t || x.f.n, q: fq, i: x.f.i, p: x.f.p, g: 0, n: 0, anio: a };
      o.n += n; o.g += g;
      if (!o.p && x.f.p) o.p = x.f.p;
      pelis.set(fq, o);
    }
  }
  // por persona: premios, candidaturas, cuándo ganó por primera vez, rachas
  const P = [...personas.values()].map((o) => {
    // un mismo premio por varias películas a la vez (en los primeros Óscar, Janet Gaynor por tres): cuenta una vez
    const C00 = [...o.C.values()], porCat = new Map();
    for (const x of C00) { const k = `${x.a}|${baseDe(x.cid)}`; porCat.set(k, [...(porCat.get(k) || []), x]); }
    const C0 = [...porCat.values()].flatMap((L) => (L.length > 1 && L.every((x) => x.g) ? [{ ...L[0], obras: L.map((x) => x.o).filter(Boolean) }] : L));
    // fuera las variantes que repiten otra candidatura suya de ese año por la misma película
    const C = C0.filter((x) => !x.variante || !C0.some((y) => y !== x && !y.variante && y.a === x.a && ((y.o && y.o.q) || "") === ((x.o && x.o.q) || "") && (!x.g || y.g)))
      .sort((x, y) => x.a - y.a), G = C.filter((x) => x.g);
    const A = [...new Set(C.map((x) => x.a))], AG = [...new Set(G.map((x) => x.a))];
    const primeraG = G.length ? G[0].a : null;
    const antes = primeraG == null ? 0 : C.filter((x) => x.a < primeraG).length;
    const racha = (L) => { let mej = L.length ? 1 : 0, act = 1, desde = L[0], mejDesde = L[0];
      for (let i = 1; i < L.length; i++) { if (idx.get(L[i]) === idx.get(L[i - 1]) + 1) act++; else { act = 1; desde = L[i]; } if (act > mej) { mej = act; mejDesde = desde; } }
      return { n: mej, desde: mejDesde }; };
    const porEd = new Map(); for (const x of G) porEd.set(x.a, (porEd.get(x.a) || 0) + 1);
    const mejorEd = [...porEd].sort((x, y) => y[1] - x[1])[0] || [null, 0];
    return { ...o, C, g: G.length, c: C.length, A, primera: A[0], ultima: A[A.length - 1], primeraG, antes, rachaC: racha(A), rachaG: racha(AG), mejorEd, of: oficioPersona(C, nombres) };
  });
  const ord = (L, f) => L.slice().sort(f);
  const ganadores = P.filter((x) => x.g);
  const F = [...pelis.values()];
  return {
    alcance, oficio, anios, candidaturas, premios, personas: P, pelis: F,
    masPremios: ord(ganadores, (a, b) => b.g - a.g || a.c - b.c),
    masCandidaturas: ord(P, (a, b) => b.c - a.c || b.g - a.g),
    sinGanar: ord(P.filter((x) => !x.g && x.c >= 2), (a, b) => b.c - a.c),
    masEspero: ord(ganadores.filter((x) => x.antes > 0), (a, b) => b.antes - a.antes || a.primeraG - b.primeraG),
    aLaPrimera: ganadores.filter((x) => x.antes === 0),
    perfectos: ord(P.filter((x) => x.g === x.c && x.c >= 2), (a, b) => b.c - a.c),
    rachaC: ord(P.filter((x) => x.rachaC.n >= 2), (a, b) => b.rachaC.n - a.rachaC.n || b.c - a.c),
    rachaG: ord(P.filter((x) => x.rachaG.n >= 2), (a, b) => b.rachaG.n - a.rachaG.n || b.g - a.g),
    largas: ord(P.filter((x) => x.c >= 2), (a, b) => (b.ultima - b.primera) - (a.ultima - a.primera)),
    unaEdicion: ord(ganadores.filter((x) => x.mejorEd[1] >= 2), (a, b) => b.mejorEd[1] - a.mejorEd[1]),
    pelisPremios: ord(F.filter((x) => x.g), (a, b) => b.g - a.g || b.n - a.n),
    pelisCand: ord(F, (a, b) => b.n - a.n || b.g - a.g),
    pelisSin: ord(F.filter((x) => !x.g && x.n >= 2), (a, b) => b.n - a.n),
    pelisTodo: ord(F.filter((x) => x.g === x.n && x.n >= 3), (a, b) => b.n - a.n),
  };
}
// edades: de cada persona, su candidatura (o premio) con más y con menos edad
function edadesPremio(D, R, nac) {
  const out = { gMayor: [], gJoven: [], cMayor: [], cJoven: [], postumos: [] };
  for (const p of R.personas) {
    const x = nac[p.q];
    if (!x) continue;
    const [b, m] = x;
    const E = p.C.map((c) => ({ c, f: fechaCeremonia(D.id, c.a, c), e: edadEn(b, fechaCeremonia(D.id, c.a, c)) })).filter((y) => y.e.anios >= 3 && y.e.anios < 110);
    if (!E.length) continue;
    const may = (L) => L.reduce((s, y) => (y.e.total > s.e.total ? y : s), L[0]), men = (L) => L.reduce((s, y) => (y.e.total < s.e.total ? y : s), L[0]);
    const G = E.filter((y) => y.c.g);
    if (G.length) { out.gMayor.push({ p, ...may(G) }); out.gJoven.push({ p, ...men(G) }); }
    out.cMayor.push({ p, ...may(E) }); out.cJoven.push({ p, ...men(E) });
    if (m) for (const y of G) if (m < y.f) out.postumos.push({ p, ...y, muerte: m });
  }
  out.gMayor.sort((a, b) => b.e.total - a.e.total); out.cMayor.sort((a, b) => b.e.total - a.e.total);
  out.gJoven.sort((a, b) => a.e.total - b.e.total); out.cJoven.sort((a, b) => a.e.total - b.e.total);
  out.postumos.sort((a, b) => b.c.a - a.c.a);
  return out;
}

// ---------------------------------------------------------------- piezas de la vista de récords
// puesto con empates: 1, 2, 2, 4…
const puestos = (L, val) => { let prev = null, pos = 0; return L.map((x, i) => { const v = val(x); if (v !== prev) { pos = i + 1; prev = v; } return pos; }); };
function rkLista(titulo, sub, L, val, unidad, det, N = 10) {
  if (!L.length) return "";
  const Lc = L.slice(0, 25), pos = puestos(Lc, val);
  return `<section class="rk-l"><h3>${titulo}</h3>${sub ? `<p class="rk-sub">${sub}</p>` : ""}<ol class="rk-ol">${Lc.map((x, i) => {
    const p = x.persona || x;
    const img = p.t ? enlacePeli({ q: p.q, i: p.i, n: p.t, t: p.t }, null, carteL({ ...p, n: p.t }), "rk-img rk-cart") : `<a class="rk-img" href="#/persona?q=${p.q}">${fotoPersona(p, 120)}</a>`;
    const nom = p.t ? enlacePeli({ q: p.q, i: p.i }, null, esc(p.t)) : `<a href="#/persona?q=${p.q}">${esc(p.n)}</a>`;
    return `<li class="${i >= N ? "oc" : ""} ${pos[i] === 1 ? "rk-1" : ""}"><span class="rk-pos">${pos[i]}</span>${img}<span class="rk-t">${nom}<small>${det(x)}</small></span><b class="rk-v">${val(x)}<small>${unidad(val(x))}</small></b></li>`;
  }).join("")}</ol>${Lc.length > N ? `<button class="rk-mas" data-rkmas>Ver ${Lc.length}</button>` : ""}</section>`;
}
const pl = (n, a, b) => (n === 1 ? a : b);
const rangoAnios = (x) => (x.primera === x.ultima ? `${x.primera}` : `${x.primera}–${x.ultima}`);
const peliCand = (c) => (c.o && c.o.t ? esc(c.o.t) : "");

// el cuerpo de la vista Récords (las edades llegan después: #rkEdades)
// cuántas personas hay de cada oficio (para los botones de los récords)
function oficiosPremio(D) {
  const R = recordsPremio(D, ""), n = new Map();
  const nombres = Object.fromEntries(D.categorias.map((c) => [c.id, c.n]));
  for (const p of R.personas) for (const k of new Set(p.C.flatMap((c) => oficiosCat(nombres[c.cid])))) n.set(k, (n.get(k) || 0) + 1);
  const orden = ["int", "actriz", "actor", "dir", "gui", "mus", "foto", "mon", "arte", "vest", "maq", "son", "efe", "prod"]; // para enseñarlos
  return orden.map((k) => [k, NOMBRE_OFICIO[k], n.get(k) || 0]).filter((x) => x[2] > 0);
}
function recordsHTML(D, R, alcance, id) {
  const cat = alcance && !R.oficio ? D.categorias.find((c) => c.id === alcance) : null;
  const ofi = (x) => (!R.oficio && !cat && x.of ? `<em class="rk-of">${esc(NOMBRE_OFICIO[x.of])}</em> · ` : ""); // en el total, de qué es cada uno
  const dePersonas = R.personas.length > 0, dePelis = !cat || !cat.persona;
  const hito = (v, l, s) => `<div class="rk-h"><b>${v}</b><span class="l">${l}</span><span class="s">${s}</span></div>`;
  const nomP = (x) => `<a href="#/persona?q=${x.q}">${esc(x.n)}</a>`;
  const P1 = R.perfectos[0], RC = R.rachaC[0], RG = R.rachaG[0], LA = R.largas[0], UE = R.unaEdicion[0];
  const ganadores = R.personas.filter((x) => x.g).length;
  const primeraT = (x) => { const G = x.C.find((c) => c.g); return G ? `${G.a}${peliCand(G) ? ` · ${peliCand(G)}` : ""}` : ""; };
  return `
    <div class="rk-cifras">
      <div><b>${fmtInt(R.anios.length)}</b><span>ediciones (${R.anios[0] || "–"}–${R.anios[R.anios.length - 1] || "–"})</span></div>
      <div><b>${fmtInt(R.candidaturas)}</b><span>candidaturas</span></div>
      <div><b>${fmtInt(R.premios)}</b><span>premios</span></div>
      ${dePersonas ? `<div><b>${fmtInt(R.personas.length)}</b><span>personas candidatas</span></div><div><b>${fmtInt(ganadores)}</b><span>con premio</span></div>` : ""}
      ${dePelis ? `<div><b>${fmtInt(R.pelis.length)}</b><span>películas candidatas</span></div>` : ""}
    </div>
    ${dePersonas ? `<h2 class="rk-h2">Personas</h2>
    <div class="rk-cols">
      ${rkLista("Más premios", "", R.masPremios, (x) => x.g, (v) => pl(v, "premio", "premios"), (x) => `${ofi(x)}${x.c} ${pl(x.c, "candidatura", "candidaturas")} · ${rangoAnios(x)}`)}
      ${rkLista("Más candidaturas", "", R.masCandidaturas, (x) => x.c, (v) => pl(v, "candidatura", "candidaturas"), (x) => `${ofi(x)}${x.g ? `${x.g} ${pl(x.g, "premio", "premios")}` : "ningún premio"} · ${rangoAnios(x)}`)}
      ${rkLista("Más candidaturas sin ganar nunca", "", R.sinGanar, (x) => x.c, (v) => pl(v, "candidatura", "candidaturas"), (x) => `${ofi(x)}${rangoAnios(x)}`)}
      ${rkLista("Ganaron tras más candidaturas", "Las veces que se quedaron sin él antes de ganarlo por primera vez", R.masEspero, (x) => x.antes, (v) => pl(v, "vez sin él", "veces sin él"), (x) => `${ofi(x)}primer premio en ${primeraT(x)}`)}
    </div>
    <div class="rk-hitos">
      ${ganadores ? hito(`${Math.round((100 * R.aLaPrimera.length) / ganadores)} %`, "Ganaron a la primera", `${fmtInt(R.aLaPrimera.length)} de ${fmtInt(ganadores)} ganadores lo consiguieron en su primera candidatura${R.aLaPrimera.length ? `: ${R.aLaPrimera.slice().sort((a, b) => b.primeraG - a.primeraG).slice(0, 4).map(nomP).join(", ")}…` : ""}`) : ""}
      ${P1 ? hito(`${P1.c} de ${P1.c}`, "Nunca perdió", `${nomP(P1)} lo ganó cada vez que optó a él${R.perfectos.length > 1 ? ` · también ${R.perfectos.slice(1, 4).map((x) => `${nomP(x)} (${x.c})`).join(", ")}` : ""}`) : ""}
      ${UE ? hito(UE.mejorEd[1], "Más premios en una sola edición", `${nomP(UE)} en ${UE.mejorEd[0]}${R.unaEdicion.length > 1 ? ` · ${R.unaEdicion.slice(1, 3).map((x) => `${nomP(x)} (${x.mejorEd[1]} en ${x.mejorEd[0]})`).join(", ")}` : ""}`) : ""}
      ${RG ? hito(RG.rachaG.n, "Ediciones seguidas ganando", `${nomP(RG)} desde ${RG.rachaG.desde}${R.rachaG.length > 1 ? ` · ${R.rachaG.slice(1, 3).map((x) => `${nomP(x)} (${x.rachaG.n})`).join(", ")}` : ""}`) : ""}
      ${RC ? hito(RC.rachaC.n, "Ediciones seguidas como candidato", `${nomP(RC)} desde ${RC.rachaC.desde}`) : ""}
      ${LA && LA.ultima > LA.primera ? hito(`${LA.ultima - LA.primera} años`, "La carrera más larga", `${nomP(LA)}: de ${LA.primera} a ${LA.ultima}`) : ""}
    </div>
    <h2 class="rk-h2">Edades</h2>
    <div id="rkEdades"><div class="cargando"><span class="bobina"></span>Buscando fechas de nacimiento…</div></div>` : ""}
    ${dePelis && R.pelis.length ? `<h2 class="rk-h2">Películas</h2>
    <div class="rk-cols">
      ${rkLista("Más premios", "", R.pelisPremios, (x) => x.g, (v) => pl(v, "premio", "premios"), (x) => `${x.anio} · ${x.n} ${pl(x.n, "candidatura", "candidaturas")}`)}
      ${rkLista("Más candidaturas", "", R.pelisCand, (x) => x.n, (v) => pl(v, "candidatura", "candidaturas"), (x) => `${x.anio} · ${x.g ? `${x.g} ${pl(x.g, "premio", "premios")}` : "ningún premio"}`)}
      ${rkLista("Más candidaturas sin ningún premio", "", R.pelisSin, (x) => x.n, (v) => pl(v, "candidatura", "candidaturas"), (x) => `${x.anio}`)}
      ${rkLista("Ganaron todo lo que optaban", "Al menos tres candidaturas, todas ganadas", R.pelisTodo, (x) => x.n, (v) => pl(v, "de " + v, "de " + v), (x) => `${x.anio}`)}
    </div>` : ""}`;
}
function edadesHTML(D, R, nac) {
  const A = edadesPremio(D, R, nac);
  const det = (y) => `${y.c.a}${peliCand(y.c) ? ` · ${peliCand(y.c)}` : ""}${!R.alcance || R.oficio ? ` · ${esc(corto((D.categorias.find((c) => c.id === y.c.cid) || {}).n || ""))}` : ""}`;
  const val = (y) => y.e.anios, uni = () => "años";
  const lista = (t, L) => rkLista(t, "", L.map((y) => ({ ...y, persona: y.p })), val, uni, (y) => `${edadTxt(y.e)} · ${det(y)}`);
  const conFecha = R.personas.filter((p) => nac[p.q]).length;
  if (!conFecha) return `<p class="dim">Wikidata no tiene las fechas de nacimiento de estas personas.</p>`;
  return `<p class="rk-sub">Edad el día de la ceremonia${D.generico ? "" : " (aproximada al mes en que se celebra)"} · fechas de ${fmtInt(conFecha)} de ${fmtInt(R.personas.length)} personas</p>
    <div class="rk-cols">${lista("Ganadores de más edad", A.gMayor)}${lista("Ganadores más jóvenes", A.gJoven)}${lista("Candidatos de más edad", A.cMayor)}${lista("Candidatos más jóvenes", A.cJoven)}</div>
    ${A.postumos.length ? `<section class="rk-l rk-post"><h3>Premios póstumos · ${A.postumos.length}</h3><ul>${A.postumos.slice(0, 12).map((y) => `<li><a href="#/persona?q=${y.p.q}">${esc(y.p.n)}</a> <span class="dim">${det(y)} · murió el ${fechaLarga(y.muerte)}</span></li>`).join("")}</ul></section>` : ""}`;
}

// ---------------------------------------------------------------- edición de un año: todas las categorías
function edicionHTML(D, id, a, anios, ctx) {
  const cats = D.categorias.filter((c) => ((D.ediciones[a] || {})[c.id] || []).length);
  const i = anios.indexOf(a), ant = anios[i + 1], sig = anios[i - 1];
  const n = anios.length - i;
  const total = cats.reduce((s, c) => s + D.ediciones[a][c.id].length, 0);
  // candidatos que van juntos por la misma película (equipos de efectos, de sonido…): en una línea
  const grupos = (L) => { const M = new Map(); for (const e of L) { const k = e.h && e.o && e.o.q ? e.o.q : e.q + Math.random(); M.set(k, [...(M.get(k) || []), e]); } return [...M.values()]; };
  const fila = (c) => { const L = D.ediciones[a][c.id], G = L.filter((e) => e.g), N = L.filter((e) => !e.g);
    return `<section class="pe-cat"><h3><a href="${ctx.enlace({ c: c.id, a, ver: "" })}" title="Toda su historia">${esc(corto(c.n))}</a></h3>
      ${G.length >= 3 && G.every((e) => e.h) ? `<div class="pe-gan pe-varios"><span class="pe-caras">${G.slice(0, 4).map((e) => `<a href="#/persona?q=${e.q}">${fotoPersona(e, 120)}</a>`).join("")}</span><div><span class="pe-sello">${estatuilla(id)}Ganadores</span><div class="pe-quienes">${G.map((e) => ctx.tituloE(e)).join(", ")}</div>${ctx.obraE(G[0]) ? `<small>${ctx.obraE(G[0])}</small>` : ""}<span class="pv-tu">${ctx.tuyaE(G[0], a)}</span></div></div>`
        : G.map((e) => `<div class="pe-gan ${ctx.verPeli(e).m ? "vista" : ""}">${ctx.imagenE(e)}<div><span class="pe-sello">${estatuilla(id)}Ganador${e.h ? "" : "a"}</span><b>${ctx.tituloE(e)}</b>${ctx.obraE(e) ? `<small>${ctx.obraE(e)}</small>` : ""}<span class="pv-tu">${ctx.tuyaE(e, a)}</span></div></div>`).join("") || `<p class="dim">Sin ganador registrado</p>`}
      ${N.length ? `<ul class="pe-nom">${grupos(N).map((L) => { const e = L[0]; return `<li class="${ctx.verPeli(e).m ? "vista" : ""}">${L.map((x) => ctx.tituloE(x)).join(", ")}${ctx.obraE(e) ? ` <small>${ctx.obraE(e)}</small>` : ""} <span class="pv-tu">${ctx.tuyaE(e, a)}</span></li>`; }).join("")}</ul>` : ""}</section>`; };
  return `<div class="pe-nav">
      ${ant ? `<a class="btn" href="${ctx.enlace({ a: ant, ver: "edicion" })}">${icon("chevleft")}${ant}</a>` : "<span></span>"}
      <label class="pv-sel">Año <select class="select" id="peAnio">${anios.map((x) => `<option ${x === a ? "selected" : ""}>${x}</option>`).join("")}</select></label>
      ${sig ? `<a class="btn" href="${ctx.enlace({ a: sig, ver: "edicion" })}">${sig}${icon("chevright")}</a>` : "<span></span>"}</div>
    <div class="pv-hcab"><h2 class="pv-cat-t">${a} · ${n}.ª edición</h2><div class="pv-hres"><span><b>${cats.length}</b> categorías</span><span><b>${total}</b> candidaturas</span></div></div>
    <div class="pe-lista">${cats.map(fila).join("") || `<p class="dim">No hay datos de ese año.</p>`}</div>`;
}

// ---------------------------------------------------------------- directorio de premios (#/premios?ver=todos)
function directorioHTML() {
  return `<section class="pv-cab pd-cab"><div class="pv-cab-t"><div class="eyebrow">Premios</div><h1>Todos los premios</h1>
      <p>Los 9 de arriba tienen su historia completa en Filora, con nominados de todos los años. El resto sale de Wikidata: su historia por categorías y ediciones, los récords y la edición de cada año, aunque puede que falten años o candidatas.</p></div></section>
    <div class="pd-busca"><span class="ico">${icon("search")}</span><input class="input" id="pdQ" placeholder="Busca cualquier premio o festival: Goya, Gaudí, Mostra, Feroz…" autocomplete="off"><div id="pdRes" class="pd-res"></div></div>
    <div class="pd-grupos">${PREMIOS_MAS.map(([g, L]) => `<section class="pd-g"><h2>${esc(g)}</h2><ul>${L.map(([q, n, d]) => `<li><a href="#/premios?p=${q}"><span class="pi">${estatuilla("laurel")}</span><span><b>${esc(n)}</b><small>${esc(d)}</small></span></a></li>`).join("")}</ul></section>`).join("")}</div>`;
}
function directorioEventos(v) {
  const inp = $("#pdQ", v), res = $("#pdRes", v);
  if (!inp) return;
  let t = 0, ultima = "";
  inp.oninput = () => { clearTimeout(t); t = setTimeout(async () => {
    const q = inp.value.trim(); ultima = q;
    if (q.length < 2) { res.innerHTML = ""; return; }
    res.innerHTML = `<p class="dim">Buscando…</p>`;
    const s = await wdApi({ action: "wbsearchentities", search: q, language: "es", uselang: "es", type: "item", limit: "12" }).catch(() => ({}));
    if (ultima !== q) return;
    const L = (s.search || []).filter((x) => /premio|award|festival|prize|medalla|mostra|berlinale|concha|oso|le[oó]n|palma|goya|óscar|oscar|globo|césar|bafta|emmy|feroz|gaud/i.test(`${x.label} ${x.description || ""}`));
    res.innerHTML = L.length ? `<ul>${L.map((x) => { const loc = localDeQ(x.id); return `<li><a href="#/premios?p=${loc || x.id}"><b>${esc(x.label)}</b><small>${esc(x.description || "")}</small></a></li>`; }).join("")}</ul>` : `<p class="dim">Nada con «${esc(q)}».</p>`;
  }, 300); };
}
