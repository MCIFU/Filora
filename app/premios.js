/* ============================================================
   Filora · Premios (historia completa) y páginas de directores e intérpretes
   Datos: data/premios/<premio>.json (tools/premios.py, desde Wikidata).
   ============================================================ */
const PREMIOS_ORDEN = [["oscar", "Óscar"], ["globo", "Globo de Oro"], ["emmy", "Emmy"], ["bafta", "BAFTA"], ["cannes", "Cannes"],
  ["cesar", "César"], ["europeo", "Cine Europeo"], ["feroz", "Feroz"], ["goya", "Goya"]];
const PREMIOS_INFO = {
  oscar: ["Academia de las Artes y las Ciencias Cinematográficas · Los Ángeles", "El premio más famoso del cine. La estatuilla, un caballero sobre un rollo de película, se entrega desde 1929."],
  globo: ["Beverly Hills · cine y televisión", "Los premios que abren la temporada en Hollywood. Separan drama y comedia o musical, y premian también la televisión."],
  emmy: ["Academia de la Televisión · Los Ángeles", "Los Óscar de la televisión: series, miniseries y sus intérpretes. La estatuilla es una mujer alada que sostiene un átomo."],
  bafta: ["Academia Británica de las Artes del Cine y la Televisión · Londres", "Los premios del cine británico. La máscara teatral de su trofeo es una de las imágenes más reconocibles de la temporada."],
  cannes: ["Festival de Cannes · Francia", "El festival más prestigioso del mundo. Su premio mayor, la Palma de Oro, lo decide un jurado internacional."],
  cesar: ["Academia de las Artes y Técnicas del Cine · París", "Los premios del cine francés. El trofeo es una «compresión» de metal del escultor César Baldaccini."],
  europeo: ["Academia del Cine Europeo · Berlín", "Lo mejor del cine europeo de cada año, votado por los miembros de la Academia Europea."],
  feroz: ["Asociación de Informadores Cinematográficos de España", "Los premios de la prensa cinematográfica española, que también reconocen las series. Su trofeo es un lobo con antifaz."],
  goya: ["Academia de las Artes y las Ciencias Cinematográficas de España · Madrid", "Los premios del cine español. Su estatuilla es un busto del pintor Francisco de Goya."],
};
S.premios = {};
const MAS_PREMIADAS = new WeakMap();
S.premio_ = { id: "oscar", cat: {}, anios: 12 };

async function cargarPremio(id) {
  if (!S.premios[id] && /^Q\d+$/.test(id)) S.premios[id] = limpiarPremio(await premioWD(id)); // cualquier otro premio, desde Wikidata (premios-mas.js)
  if (!S.premios[id]) {
    const r = await fetch(`data/premios/${id}.json`);
    if (!r.ok) throw new Error("Aún no están los datos de este premio");
    S.premios[id] = limpiarPremio(await r.json());
  }
  return S.premios[id];
}
// En las categorías de películas, Wikidata añade a veces productores como candidatos (y al revés):
// cada categoría se queda solo con lo que le toca. También limpia «(película de 2024)».
function limpiarPremio(D) {
  // Wikidata o el archivo pueden llegar vacíos o con un error: mejor un aviso claro que «d.categorias is not iterable»
  if (!D || !Array.isArray(D.categorias)) throw new Error("No se han podido cargar los datos de este premio. Inténtalo dentro de un rato.");
  const titulo = (t) => (t || "").replace(/\s*\((?:película|film|serie)[^)]*\)$/i, "");
  // ¿la categoría premia películas/series o personas? Primero por el nombre; si no, por mayoría
  const dePeli = (c) => /pel[ií]cula|palma|film|documental|programa|serie|cortometraje|largometraje|corto\b|animaci/i.test(c.n) && !/actor|actriz|direc|interpret|guion|gui[oó]n|m[uú]sica|fotograf|montaje|canci/i.test(c.n);
  for (const c of D.categorias) c.persona = dePeli(c) ? false : c.persona;
  // primero las principales: película, dirección, interpretación protagonista; luego por volumen
  const peso = (c) => { const n = corto(c.n).toLowerCase();
    return /^(mejor pel[ií]cula|palma de oro|mejor serie (dram[aá]tica|de drama)|mejor programa de drama)$/.test(n)
      || /^(oso|le[oó]n|concha|espiga|biznaga|palma|caballo|drag[oó]n) de oro$|^golden (bear|lion|shell|horse)$|^mejor (pel[ií]cula|largometraje)( de ficci[oó]n| narrativa| extranjera)?$|^gran premio del jurado: drama|^best (film|picture|motion picture|feature)$/.test(n) ? 0
      : /^mejor (direcci[oó]n|director)$/.test(n) ? 1 : /protagonista|^mejor (actor|actriz)( - drama)?$/.test(n) ? 2 : /reparto|secundari/.test(n) ? 3 : 4; };
  D.categorias.sort((a, b) => peso(a) - peso(b) || b.total - a.total);
  const tipo = Object.fromEntries(D.categorias.map((c) => [c.id, c.persona]));
  for (const cats of Object.values(D.ediciones)) {
    for (const [cid, L0] of Object.entries(cats)) {
      const L = L0.map((e) => ({ ...e, n: titulo(e.n), o: e.o ? { ...e.o, t: titulo(e.o.t) } : e.o }));
      if (tipo[cid]) { const h = L.filter((e) => e.h); cats[cid] = h.length ? h : L; continue; }
      // categoría de películas: una entrada por película (de las propias o de la obra de sus productores)
      const pelis = new Map();
      for (const e of L) {
        if (!e.h && /^nm/.test(e.i || "") && L.some((x) => x !== e && !/^nm/.test(x.i || ""))) continue; // un grupo (Daniels, Monty Python…) no es una película
        const f = e.h ? (e.o && { n: e.o.t, q: e.o.q, i: e.o.i, p: e.o.p }) : { n: e.n, q: e.q, i: e.i, p: e.p };
        if (!f || !f.q || !f.n) continue;
        const x = pelis.get(f.q) || { ...f };
        if (e.g) x.g = 1;
        if (!x.p && f.p) x.p = f.p;
        pelis.set(f.q, x);
      }
      // la misma película puede venir con dos ids (la propia y la de la obra): una sola por título
      const porTitulo = new Map();
      for (const x of pelis.values()) {
        const k = norm(x.n), y = porTitulo.get(k);
        porTitulo.set(k, y ? { ...y, ...x, g: y.g || x.g, p: y.p || x.p, i: y.i || x.i } : x);
      }
      cats[cid] = [...porTitulo.values()].sort((a, b) => (b.g || 0) - (a.g || 0) || porEs(a.n, b.n));
    }
  }
  return D;
}
// tu colección, por id de IMDb y por título
function indiceColeccion() {
  const porImdb = new Map(), porTitulo = new Map();
  for (const p of S.db.peliculas) {
    if ((p.ids || {}).imdb) porImdb.set(p.ids.imdb, p);
    porTitulo.set(norm(p.titulo), p);
    if (p.tituloOriginal) porTitulo.set(norm(p.tituloOriginal), p);
  }
  for (const s of S.db.series) { if ((s.ids || {}).imdb) porImdb.set(s.ids.imdb, s); porTitulo.set(norm(s.titulo), s); }
  return (imdb, titulo) => (imdb && porImdb.get(imdb)) || (titulo && porTitulo.get(norm(titulo))) || null;
}
// la película de una candidatura (la propia entrada o, si es una persona, la obra por la que fue candidata)
const peliDe = (e) => (e.h ? e.o : e) || null;

function estadisticasPremio(D, mia) {
  // Wikidata repite algunos premios (categoría general y su variante «en color», «en blanco y negro»…).
  // Para no contarlos dos veces: en una película y año, las categorías con los mismos ganadores son una sola,
  // y a una persona se le cuenta un premio por película y año.
  const nombres = Object.fromEntries(D.categorias.map((c) => [c.id, corto(c.n).toLowerCase()]));
  // (por categoría, una sola vez: preguntarlo en cada edición eran miles de expresiones regulares)
  const fuera = new Set(), variantes = new Set();
  for (const [cid, n] of Object.entries(nombres)) {
    if (/cient[ií]fic|t[eé]cnic|honor|gordon|bonner|juvenil|thalberg|humanitar|scientific|technical|honorary/i.test(n)) fuera.add(cid);
    if (/color|blanco y negro|black.and.white|en color/i.test(n)) variantes.add(cid);
  }
  const pelis = new Map(), personas = new Map(), porEdicion = new Map();
  for (const [anio, cats] of Object.entries(D.ediciones)) {
    const firmas = new Map(); // película -> categoría -> firma de sus ganadores/candidatos
    for (const [cid, L] of Object.entries(cats)) {
      if (fuera.has(cid)) continue; // fuera de los récords
      const porPeli = new Map();
      for (const e of L) {
        const f = peliDe(e);
        if (!f || !f.q) continue;
        const x = porPeli.get(f.q) || { f, g: false, gente: new Set(), genteN: new Set() };
        if (e.g) x.g = true;
        if (e.h) { (e.g ? x.gente : x.genteN).add(e.q); }
        porPeli.set(f.q, x);
      }
      const variante = variantes.has(cid);
      for (const [fq, x] of porPeli) {
        const m = firmas.get(fq) || { f: x.f, cats: [] };
        m.cats.push({ cid, variante, g: x.g, gente: [...x.gente].sort().join(","), todos: [...x.gente, ...x.genteN].sort().join(",") });
        firmas.set(fq, m);
      }
      for (const e of L) if (e.h) {
        const o = personas.get(e.q) || { n: e.n, q: e.q, cg: new Set(), cc: new Set() };
        const k = anio + "|" + ((e.o && e.o.q) || nombres[cid]);
        o.cc.add(k); if (e.g) o.cg.add(k);
        o.g = o.cg.size; o.c = o.cc.size;
        personas.set(e.q, o);
      }
    }
    for (const [fq, m] of firmas) {
      // una variante («en color»…) no cuenta si repite los mismos ganadores que otra categoría de ese año
      const cuenta = (c, campo) => !c.variante || !c[campo] || !m.cats.some((d) => d !== c && d[campo] === c[campo] && (!d.variante || d.cid < c.cid));
      const g = m.cats.filter((c) => c.g && cuenta(c, "gente")).length, n = m.cats.filter((c) => cuenta(c, "todos")).length;
      const f = m.f, o = pelis.get(fq) || { t: f.t || f.n, q: fq, p: f.p, i: f.i, g: 0, n: 0, anio };
      o.g += g; o.n += n; if (!o.p && f.p) o.p = f.p;
      pelis.set(fq, o);
      porEdicion.set(fq + "|" + anio, { t: f.t || f.n, anio, n });
    }
  }
  const top = (m, f, n = 3) => [...m.values()].sort(f).slice(0, n);
  const P = [...pelis.values()];
  const vistas = P.filter((x) => mia(x.i, x.t));
  return {
    masPremios: top(pelis, (a, b) => b.g - a.g || b.n - a.n),
    masCandidaturas: top(porEdicion, (a, b) => b.n - a.n),
    sinGanar: top(new Map(P.filter((x) => !x.g).map((x) => [x.q, x])), (a, b) => b.n - a.n),
    personaPremios: top(personas, (a, b) => b.g - a.g || b.c - a.c),
    personaCandidaturas: top(personas, (a, b) => b.c - a.c || b.g - a.g),
    pelis: P, vistas,
  };
}

// «Óscar a la mejor película» -> «Mejor película»
const corto = (n) => { const c = n.replace(/^.*?\b(?:a la|al|a los|a las|a)\s+(?=mejor|mejores)/i, ""); return c.charAt(0).toUpperCase() + c.slice(1); };
const notaChip = (n) => (n == null ? "" : `<span class="pr-nota" style="--c:${scoreColor(n)}">${fmt1(n)}</span>`);
const enlacePersona = (e) => `<a class="pr-persona" href="#/persona?q=${e.q}">${esc(e.n)}</a>`;
// foto de una persona (Wikimedia Commons) o sus iniciales
// (data-foto: en cuanto se ve, se cambia por su retrato de IMDb, que suele ser mejor; persona.js mejorarFotos)
const fotoPersona = (e, ancho = 300) => `<span class="fp" data-foto-n="${esc(e.n)}" ${e.i ? `data-nm="${e.i}"` : ""}>${e.f
  ? `<img src="https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(e.f)}?width=${ancho}" alt="${esc(e.n)}" loading="lazy" referrerpolicy="no-referrer">`
  : `<div class="ph ph-persona"><b>${esc(e.n.split(" ").filter(Boolean).slice(0, 2).map((x) => x[0]).join(""))}</b></div>`}</span>`;
// enlace a una película: tu ficha si la has visto; si no, su página de información
const enlacePeli = (f, m, dentro, cls = "") => m ? `<a href="#" class="${cls}" data-open="${m.id}">${dentro}</a>`
  : f && /^Q\d+$/.test(f.q || "") ? `<a class="${cls}" href="#/pelicula?q=${f.q}">${dentro}</a>` : `<span class="${cls}">${dentro}</span>`;
// cartel (Wikimedia); si no carga, el de IMDb (cartelRespaldo) y, si tampoco, el título
const carteL = (f) => { const ph = `<div class="ph"><b>${esc(((f && (f.t || f.n)) || "").slice(0, 40))}</b></div>`;
  return f && f.p ? `<img src="${esc(f.p)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-tt="${esc(f.i || "")}" data-ph="${esc(ph)}" onerror="cartelRespaldo(this)">` : f && f.i ? `<img alt="" loading="lazy" referrerpolicy="no-referrer" data-tt="${esc(f.i)}" data-ph="${esc(ph)}" onerror="cartelRespaldo(this)" src="data:,">` : ph; };
function cartelRespaldo(img) {
  const tt = img.dataset.tt, quitar = () => { if (img.isConnected) img.outerHTML = img.dataset.ph || ""; };
  if (!tt || img.dataset.imdb || typeof posterWeb !== "function") return quitar();
  img.dataset.imdb = "1";
  posterWeb({ ids: { imdb: tt } }).then((r) => { if (r && r.poster && img.isConnected) img.src = r.poster; else quitar(); }).catch(quitar);
}

// ---------------------------------------------------------------- Premios (#/premios?p=&c=&a=&ver=&rc=)
// p: uno de los 9 de Filora o el código Q de cualquier otro premio (Wikidata, premios-mas.js)
// ver: historia (una categoría año a año, una década cada vez) · edicion (un año, todas las categorías) · records · todos (directorio)
// afinidad de las que no has visto (con su nota de IMDb, que llega después)
async function afinidadesPremio(raiz, pelis) {
  const X = pelis.filter((f) => f && f.i);
  if (typeof notasImdbLista === "function") await notasImdbLista(X).catch(() => {});
  for (const el of raiz.querySelectorAll("[data-af]")) {
    const f = X.find((x) => x.i === el.dataset.af) || pelis.find((x) => x && (x.t || x.n) === el.dataset.aft);
    if (!f) continue;
    const m = predict({ titulo: f.t || f.n, anio: +el.dataset.anio || null, imdbNota: f.imdb });
    el.innerHTML = matchTag(m.pct, m.critica);
  }
}
const afHTML = (f, anio) => (f ? `<span class="pv-af" data-af="${esc(f.i || "")}" data-aft="${esc(f.t || f.n || "")}" data-anio="${anio}"></span>` : "");

// línea del tiempo de un premio (dic-2026, petición del usuario): una barra por año, alta según sus candidatas,
// dorada si viste la ganadora; la década que estás viendo resaltada; cada barra lleva a su año
function lineaTiempo({ L, datos, dec = null, sel = 0, href, pie = "" }) {
  if (L.length < 2) return "";
  const a0 = Math.min(...L), a1 = Math.max(...L), N = a1 - a0 + 1, hay = new Set(L);
  const D = new Map(L.map((a) => [a, datos(a)])), max = Math.max(...[...D.values()].map((x) => x.n || 1));
  const barras = Array.from({ length: N }, (_, i) => { const a = a0 + i, x = D.get(a);
    if (!x) return `<span class="pt-b vacio" aria-hidden="true"></span>`;
    const en = dec != null && Math.floor(a / 10) * 10 === dec;
    return `<a class="pt-b ${x.visto ? "visto" : ""} ${en ? "en" : ""} ${a === sel ? "sel" : ""}" href="${href(a)}" data-pta="${a}" style="--h:${Math.round(28 + (72 * (x.n || 1)) / max)}%"
      data-tip="${esc(`${a} · ${x.tit || "sin ganador"}${x.visto ? (x.nota != null ? ` · tu nota ${fmt1(x.nota)}` : " · vista") : ""}`)}" aria-label="${a}"><i></i></a>`; }).join("");
  const decs = []; for (let d = Math.floor(a0 / 10) * 10; d <= a1; d += 10) {
    const ini = Math.max(d, a0) - a0 + 1, fin = Math.min(d + 9, a1) - a0 + 2, A = L.filter((a) => Math.floor(a / 10) * 10 === d);
    if (A.length) decs.push(`<a class="pt-dec ${d === dec ? "on" : ""}" href="${href(Math.max(...A))}" data-pvdec="${d}" style="grid-column:${ini} / ${fin}">${fin - ini >= 4 ? `<span class="l">${d}s</span>` : ""}<span class="c">’${String(d).slice(2)}</span></a>`);
  }
  const vistos = L.filter((a) => D.get(a).visto).length;
  return `<div class="pt" style="--n:${N}"><div class="pt-cab"><span><b>${a0}</b>–<b>${a1}</b> · ${L.length} años</span><span class="pt-ley"><i class="visto"></i>has visto la ganadora · ${vistos}<i></i>te falta</span>${pie}</div>
    <div class="pt-barras">${barras}</div><div class="pt-decs">${decs.join("")}</div></div>`;
}

VIEWS.premios = async (v, qs) => {
  const st = S.premio_;
  const ver = ["edicion", "records", "todos", "mios"].includes(qs.get("ver")) ? qs.get("ver") : "historia";
  const estante = (on) => `<div class="pv-estante">${PREMIOS_ORDEN.map(([k, n]) => `<a class="pr-est ${k === on ? "on" : ""}" href="#/premios?p=${k}" aria-label="${n}">${estatuilla(k)}<span>${n}</span></a>`).join("")}<a class="pr-est pr-est-mios ${on === "mios" ? "on" : ""}" href="#/premios?ver=mios" aria-label="Tus premios">${estatuilla("laurel")}<span>Tus premios</span></a><a class="pr-est pr-est-mas ${on === "todos" || esPremioQ(on) ? "on" : ""}" href="#/premios?ver=todos" aria-label="Todos los premios">${estatuilla("laurel")}<span>${esPremioQ(on) && S.premios[on] ? esc(S.premios[on].nombre) : "Más premios"}</span></a></div>`;
  if (ver === "todos") { v.innerHTML = estante("todos") + directorioHTML(); directorioEventos(v); return; }
  if (ver === "mios") { v.innerHTML = estante("mios") + `<div class="mp">${misPremiosHTML(qs)}</div>`; if (typeof mejorarFotos === "function") mejorarFotos(v); return; }
  let pq = qs.get("p");
  if (esPremioQ(pq) && localDeQ(pq)) pq = localDeQ(pq);
  // una categoría suelta de Wikidata (desde una persona o una película): al premio al que pertenece
  if (esPremioQ(pq) && !S.premios[pq] && !nombreMas(pq)) {
    v.innerHTML = estante(pq) + `<div class="cargando"><span class="bobina"></span>Buscando el premio…</div>`;
    const fam = await familiaPremio(pq).catch(() => ({ p: pq }));
    if (route().name !== "premios" || qs.get("p") !== new URLSearchParams(location.hash.split("?")[1] || "").get("p")) return;
    if (fam.p !== pq) { const p2 = new URLSearchParams(qs); p2.set("p", fam.p); if (fam.c && !p2.get("c")) p2.set("c", fam.c); location.replace(`#/premios?${p2}`); return; }
  }
  const id = PREMIOS_ORDEN.some(([k]) => k === pq) || esPremioQ(pq) ? pq : st.id;
  const local = !esPremioQ(id);
  if (id !== st.id) st.anios = 12;
  st.id = id;
  const enlace = (cambios) => { const p = new URLSearchParams({ p: id, ...(st.cat[id] ? { c: st.cat[id] } : {}), ...(ver !== "historia" ? { ver } : {}), ...cambios }); for (const [k, x] of [...p]) if (x === "" || x == null) p.delete(k); return `#/premios?${p}`; };
  v.innerHTML = `${estante(id)}
  <div id="prCuerpo"><div class="cargando"><span class="bobina"></span>${local ? "Abriendo el sobre…" : "Reuniendo su historia en Wikidata (la primera vez tarda un poco)…"}</div></div>`;
  let D;
  try { D = await cargarPremio(id); } catch (e) { $("#prCuerpo").innerHTML = `<div class="empty"><div class="h2">${esc(e.message || "No se pudo cargar")}</div>${local ? "" : "Wikidata no responde. Prueba en un rato."}</div>`; return; }
  if (route().name !== "premios" || S.premio_.id !== id) return;
  if (!D.categorias.length) { $("#prCuerpo").innerHTML = `<div class="empty"><div class="h2">Sin historia en Wikidata</div>No hay ganadores ni candidatos con fecha de «${esc(D.nombre)}».</div>`; return; }
  const est = $(".pr-est-mas span", v); if (est && !local) est.textContent = D.nombre;
  const nombre = local ? PREMIOS_ORDEN.find(([k]) => k === id)[1] : D.nombre;
  const mia = indiceColeccion();
  const masPremiadas = () => { if (!MAS_PREMIADAS.has(D)) MAS_PREMIADAS.set(D, estadisticasPremio(D, mia).masPremios); return MAS_PREMIADAS.get(D); }; // solo se calcula una vez por premio
  const cats = D.categorias;
  const cat = cats.find((c) => c.id === (qs.get("c") || st.cat[id])) || cats[0];
  st.cat[id] = cat.id;
  const principal = cats[0];
  const anios = Object.keys(D.ediciones).map(Number).sort((a, b) => b - a);
  const conCat = anios.filter((a) => ((D.ediciones[a] || {})[cat.id] || []).length);
  const ganadorDe = (a, cid) => ((D.ediciones[a] || {})[cid] || []).filter((e) => e.g);
  const ganPrincipal = anios.map((a) => ganadorDe(a, principal.id)[0]).filter(Boolean);
  const ganVistas = ganPrincipal.filter((e) => mia(peliDe(e)?.i, peliDe(e)?.t));
  const [org, txt] = local ? PREMIOS_INFO[id] : [D.desc || "Premio", `Historia según Wikidata: puede que falten años, categorías o candidatas.`];
  const pct = ganPrincipal.length ? Math.round((100 * ganVistas.length) / ganPrincipal.length) : 0;
  const irA = +qs.get("a") || 0;
  const masCerca = (L, a) => (a && L.length ? L.reduce((m, x) => (Math.abs(x - a) < Math.abs(m - a) ? x : m), L[0]) : 0);

  // ---- piezas comunes
  const verPeli = (e) => { const f = peliDe(e) || e; return { f, m: mia(f.i, f.t || f.n) }; };
  const tituloE = (e) => { const { f, m } = verPeli(e); return e.h ? enlacePersona(e) : enlacePeli(f, m, esc(e.n)); };
  const obraE = (e) => { const { f, m } = verPeli(e); return e.h && f && f.t ? enlacePeli(f, m, esc(f.t)) : ""; };
  const tuyaE = (e, anio) => { const { f, m } = verPeli(e); return m ? notaChip(m.nota) : afHTML(f, anio); };
  const imagenE = (e) => { const { f, m } = verPeli(e); return e.h ? `<a class="pv-img" href="#/persona?q=${e.q}">${fotoPersona(e)}</a>` : enlacePeli(f, m, carteL(f), "pv-img"); };
  const selCat = `<label class="pv-sel">Categoría <select class="select" id="pvCat">${cats.map((c) => `<option value="${c.id}" ${c.id === cat.id ? "selected" : ""}>${esc(corto(c.n))}</option>`).join("")}</select></label>`;
  const chipsCat = `<div class="pv-cats">${cats.slice(0, 8).map((c) => `<a class="chip ${c.id === cat.id ? "on" : ""}" href="${enlace({ c: c.id, a: "" })}">${esc(corto(c.n))}</a>`).join("")}</div>`;
  const filtro = st.filtro || "todas";
  const segFiltro = `<div class="seg" id="pvFiltro">${[["todas", "Todas"], ["vistas", "Vistas"], ["faltan", "Te faltan"]].map(([k, l]) => `<button class="${filtro === k ? "on" : ""}" data-pvf="${k}">${l}</button>`).join("")}</div>`;
  const pasaFiltro = (e) => { if (filtro === "todas" || !e) return true; const vista = !!verPeli(e).m; return filtro === "vistas" ? vista : !vista; };

  // ---- Historia: una categoría, año a año
  const historia = () => {
    const anioIr = masCerca(conCat, irA);
    const L = conCat.filter((a) => pasaFiltro(ganadorDe(a, cat.id)[0]));
    const quien = cat.persona ? "os" : "as";
    // tu ganadora: de lo que has visto ese año, lo que mejor nota le diste (si viste al menos dos)
    const tuGanadora = (a) => {
      const T = D.ediciones[a][cat.id].map((e) => ({ e, ...verPeli(e) })).filter((x) => x.m && x.m.nota != null);
      if (T.length < 2) return null;
      const top = T.reduce((m, x) => (x.m.nota > m.m.nota ? x : m), T[0]);
      return { top, coincide: !!top.e.g || T.some((x) => x.e.g && x.m.nota === top.m.nota) };
    };
    const juicios = conCat.map(tuGanadora).filter(Boolean);
    const coinciden = juicios.filter((x) => x.coincide).length;
    const vistas = conCat.filter((a) => { const g = ganadorDe(a, cat.id)[0]; return g && verPeli(g).m; }).length;
    const decadas = [...new Set(L.map((a) => Math.floor(a / 10) * 10))];
    const clave = `${id}|${cat.id}`;
    let dec = anioIr ? Math.floor(anioIr / 10) * 10 : (st.dec || {})[clave];
    if (!decadas.includes(dec)) dec = decadas[0];
    st.dec = { ...(st.dec || {}), [clave]: dec };
    const enDec = L.filter((a) => Math.floor(a / 10) * 10 === dec), di = decadas.indexOf(dec);
    // cada año, una sola rejilla: la ganadora ocupa el doble (2 columnas × 2 filas) que cada candidata
    const fila = (a) => { const T = D.ediciones[a][cat.id], G = T.filter((e) => e.g), N = T.filter((e) => !e.g), tg = tuGanadora(a);
      return `<section class="pv-ha2 ${a === anioIr ? "pr-ir" : ""}" id="pra-${a}">
        <div class="pv-ha-a"><b>${a}</b><a class="pv-ed" href="${enlace({ a, ver: "edicion" })}">${anios.length - anios.indexOf(a)}.ª edición</a><span>${T.length} candidat${quien}</span>
          ${tg ? `<p class="pv-juicio ${tg.coincide ? "si" : ""}">${tg.coincide ? "Coincides: también es tu favorita" : `Tú habrías premiado a <b>${esc(tg.top.f.t || tg.top.f.n || tg.top.e.n)}</b> (${fmt1(tg.top.m.nota)})`}</p>` : ""}</div>
        <div class="pv-grid">
          ${G.map((e) => `<div class="pv-w ${e.h ? "es-persona" : ""} ${verPeli(e).m ? "vista" : ""}"><span class="pv-w-c">${imagenE(e)}<span class="pv-sello">${estatuilla(id)} Ganador${e.h ? "" : "a"}</span></span><b class="pv-w-t">${tituloE(e)}</b>${obraE(e) ? `<span class="pv-obra">${obraE(e)}</span>` : ""}<span class="pv-tu">${tuyaE(e, a)}</span></div>`).join("") || `<div class="pv-w pv-w-no"><span class="pv-w-c"></span><span class="dim">Sin ganador registrado</span></div>`}
          ${N.map((e) => `<div class="pv-nc ${verPeli(e).m ? "vista" : ""}"><span class="pv-nc-c">${imagenE(e)}</span><span class="pv-nc-t">${tituloE(e)}</span>${obraE(e) ? `<span class="pv-nc-s">${obraE(e)}</span>` : ""}<span class="pv-tu">${tuyaE(e, a)}</span></div>`).join("")}
        </div></section>`; };
    return `<div class="pv-ctrl">${chipsCat}<div class="pv-ctrl-d">${selCat}${segFiltro}</div></div>
      <div class="pv-hcab"><h2 class="pv-cat-t">${esc(corto(cat.n))}</h2>
        <div class="pv-hres"><span><b>${conCat.length}</b> años</span><span><b>${vistas}</b> ganador${cat.persona ? "es" : "as"} vist${quien}</span>${juicios.length ? `<span><b>${coinciden}</b> de ${juicios.length} años coincides con el premio</span>` : ""}<a href="${enlace({ ver: "records", rc: cat.id, a: "" })}">Récords de la categoría</a></div></div>
      ${lineaTiempo({ L: conCat, dec, sel: anioIr, href: (a) => enlace({ a }), datos: (a) => { const g = ganadorDe(a, cat.id)[0], x = g ? verPeli(g) : {}; return { n: D.ediciones[a][cat.id].length, visto: !!x.m, nota: x.m ? x.m.nota : null, tit: g ? (g.h ? `${g.n}${x.f && x.f.t ? ` (${x.f.t})` : ""}` : g.n) : "" }; } })}
      <div class="pv-hist">${enDec.map(fila).join("") || `<p class="dim">Nada con este filtro.</p>`}</div>
      ${decadas.length > 1 ? `<div class="pv-pag">${decadas[di + 1] != null ? `<a href="#" class="btn" data-pvdec="${decadas[di + 1]}">${icon("chevleft")}Años ${decadas[di + 1]}</a>` : "<span></span>"}<span class="dim">Años ${dec} · ${di + 1} de ${decadas.length}</span>${di > 0 ? `<a href="#" class="btn" data-pvdec="${decadas[di - 1]}">Años ${decadas[di - 1]}${icon("chevright")}</a>` : "<span></span>"}</div>` : ""}`;
  };
  // ---- Récords: de todo el premio o de una categoría
  // ---- Récords: de todo el premio, de un oficio (actores, directores, compositores…) o de una categoría
  const OF = ver === "records" ? oficiosPremio(D) : [];
  const rc = qs.get("rc") || "";
  const alcance = cats.some((c) => c.id === rc) || OF.some(([k]) => "of:" + k === rc) ? rc : "";
  const R = ver === "records" ? recordsPremio(D, alcance) : null;
  const ofSel = alcance.startsWith("of:") ? alcance.slice(3) : "";
  const catsOf = ofSel ? cats.filter((c) => !NO_RECORD.test(c.n) && oficiosCat(c.n).includes(ofSel)) : [];
  const records = () => `<div class="pv-ctrl rk-ctrl"><div class="pv-cats rk-oficios" aria-label="Oficio">${[["", "Total", null], ...OF.map(([k, l, n]) => ["of:" + k, l, n])].map(([k, l, n]) => `<a class="chip ${k === alcance ? "on" : ""} ${["of:actriz", "of:actor"].includes(k) ? "rk-sub-of" : ""}" href="${enlace({ ver: "records", rc: k, a: "" })}">${esc(l)}${n ? `<small>${fmtInt(n)}</small>` : ""}</a>`).join("")}</div>
      <div class="pv-ctrl-d"><label class="pv-sel">Una categoría <select class="select" id="rkAlc"><option value="">—</option>${cats.map((c) => `<option value="${c.id}" ${c.id === alcance ? "selected" : ""}>${esc(corto(c.n))}</option>`).join("")}</select></label></div></div>
    <div class="pv-hcab"><h2 class="pv-cat-t">${ofSel ? `${esc(NOMBRE_OFICIO[ofSel])} · ${esc(nombre)}` : alcance ? esc(corto(cats.find((c) => c.id === alcance).n)) : `Récords de ${esc(nombre)} · total`}</h2>
      <div class="pv-hres">${ofSel ? `<span>${catsOf.length} ${catsOf.length === 1 ? "categoría" : "categorías"}: ${catsOf.slice(0, 6).map((c) => esc(corto(c.n))).join(", ")}${catsOf.length > 6 ? "…" : ""}</span>` : alcance ? "" : `<span>Todos los oficios juntos, sin las categorías técnicas ni honoríficas</span>`}</div></div>
    <div class="rk">${recordsHTML(D, R, alcance, id)}</div>`;
  // ---- Edición: un año, todas las categorías
  const anioEd = masCerca(anios, irA) || anios[0];
  const edicion = () => {
    const ed = D.ediciones[anioEd] || {};
    // la noche: las películas que más se llevaron ese año
    const porPeli = new Map();
    for (const [cid, Lc] of Object.entries(ed)) {
      if (NO_RECORD.test((cats.find((c) => c.id === cid) || {}).n || "")) continue;
      const cand = new Map(), gano = new Set();
      for (const e of Lc) { const f = peliDe(e); if (!f || !f.q) continue; cand.set(f.q, f); if (e.g) gano.add(f.q); }
      for (const [q, f] of cand) { const o = porPeli.get(q) || { f, g: 0, n: 0 }; o.n++; if (gano.has(q)) o.g++; porPeli.set(q, o); }
    }
    const noche = [...porPeli.values()].filter((x) => x.g >= 1 && (x.f.t || x.f.n)).sort((a, b) => b.g - a.g || b.n - a.n).slice(0, 6);
    const nocheHTML = noche.length >= 2 ? `<section class="pe-noche"><h3 class="pv-h">La noche de ${anioEd}</h3><div class="pe-noche-l">${noche.map((x, i) => { const m = mia(x.f.i, x.f.t || x.f.n);
      return `<div class="pe-noche-i ${i === 0 ? "lider" : ""} ${m ? "vista" : ""}">${enlacePeli(x.f, m, carteL(x.f), "pe-noche-c")}<span class="pe-noche-n"><b>${x.g}</b> ${x.g === 1 ? "premio" : "premios"}<small>de ${x.n} candidatura${x.n === 1 ? "" : "s"}</small></span><span class="pe-noche-t">${enlacePeli(x.f, m, esc(x.f.t || x.f.n))}</span><span class="pv-tu">${m ? notaChip(m.nota) : afHTML(x.f, anioEd)}</span></div>`; }).join("")}</div></section>` : "";
    const L = anios.filter((a) => ganadorDe(a, principal.id).length);
    const tl = lineaTiempo({ L, sel: anioEd, dec: Math.floor(anioEd / 10) * 10, href: (a) => enlace({ ver: "edicion", a }), pie: `<span class="pt-pie">Cada barra, una edición: ${esc(corto(principal.n).toLowerCase())}</span>`,
      datos: (a) => { const g = ganadorDe(a, principal.id)[0], x = g ? verPeli(g) : {}; return { n: Object.values(D.ediciones[a] || {}).reduce((s2, Lc) => s2 + Lc.length, 0), visto: !!x.m, nota: x.m ? x.m.nota : null, tit: g ? g.n : "" }; } });
    return tl + edicionHTML(D, id, anioEd, anios, { enlace, verPeli, tituloE, obraE, tuyaE, imagenE }).replace('<div class="pe-lista">', `${nocheHTML}<div class="pe-lista">`);
  };

  // ---- «tú y el premio» (debajo, plegado)
  const media = (L) => (L.length ? mean(L) : null);
  const notasG = ganVistas.map((e) => mia(peliDe(e)?.i, peliDe(e)?.t).nota).filter((x) => x != null);
  const nomPrincipal = anios.flatMap((a) => ((D.ediciones[a] || {})[principal.id] || []).filter((e) => !e.g));
  const notasN = nomPrincipal.map((e) => mia(peliDe(e)?.i, peliDe(e)?.t)).filter(Boolean).map((m) => m.nota).filter((x) => x != null);
  const faltan = ganPrincipal.filter((e) => !mia(peliDe(e)?.i, peliDe(e)?.t)).map((e) => ({ e, f: peliDe(e), a: anios.find((a) => ganadorDe(a, principal.id)[0] === e) })).filter((x) => x.f);
  const lista = (L) => L.map((x) => esc(x.t || x.n)).join(", ");
  const extra = S.db.peliculas.length && ver !== "records" ? `<details class="pv-pliegue"><summary><h2>Tú y ${esc(nombre)}</h2></summary><div class="pv-tu-g">
      <div><p class="pv-frase">${notasG.length && notasN.length ? (media(notasG) > media(notasN) ? "Las ganadoras te gustan más que el resto de candidatas." : "Prefieres a las que no ganaron.") : "Aún no hay bastantes para comparar."}</p>
        ${notasG.length ? `<div class="pr-barra"><span>Ganadoras</span><div class="track"><div class="fill" style="width:${media(notasG) * 10}%;background:#e0b44a"></div></div><b>${fmt1(media(notasG))}</b></div>` : ""}
        ${notasN.length ? `<div class="pr-barra"><span>Candidatas</span><div class="track"><div class="fill" style="width:${media(notasN) * 10}%;background:var(--bombilla)"></div></div><b>${fmt1(media(notasN))}</b></div>` : ""}</div>
      ${faltan.length ? `<div><h3 class="pv-h">Ganadoras de «${esc(corto(principal.n))}» que te faltan · ${faltan.length}</h3><ul class="pv-faltan" id="pvFaltan">${faltan.slice(0, 40).map(({ f, a }) => `<li data-pct=""><span>${a || ""}</span><span>${enlacePeli(f, null, esc(f.t || f.n))}</span>${afHTML(f, a)}${ro() ? "" : `<button class="icon-btn" data-prpend="${esc(f.t || f.n)}" title="Guardar en pendientes">${icon("bookmark")}</button>`}</li>`).join("")}</ul></div>` : ""}
    </div></details>` : "";

  const cuerpo = ver === "records" ? records() : ver === "edicion" ? edicion() : historia();
  const tabs = [["historia", "Historia", enlace({ ver: "", a: "" })], ["edicion", "Edición de cada año", enlace({ ver: "edicion", a: ver === "edicion" ? anioEd : irA || "" })], ["records", "Récords", enlace({ ver: "records", a: "" })]];
  $("#prCuerpo").innerHTML = `
  <section class="pv-cab">
    <div class="pv-cab-t"><div class="eyebrow">${esc(org)}</div><h1>${esc(nombre)}</h1><p>${esc(txt)}</p></div>
    <div class="pv-kpis">
      <div><b>${anios.length}</b><span>ediciones (${D.desde}–${D.hasta})</span></div>
      <div><b>${cats.length}</b><span>categorías</span></div>
      <div class="oro"><b>${masPremiadas()[0] ? masPremiadas()[0].g : "–"}</b><span>récord: ${lista(masPremiadas().filter((x) => x.g === masPremiadas()[0]?.g).slice(0, 2))}</span></div>
      <div class="coral"><b>${ganVistas.length}<small>/${ganPrincipal.length}</small></b><span>ganador${principal.persona ? "es" : "as"} de «${esc(corto(principal.n).toLowerCase())}» vist${principal.persona ? "os" : "as"}</span><div class="pv-barra"><i style="width:${pct}%"></i></div></div>
    </div>
  </section>
  <nav class="pv-tabs" aria-label="Secciones">${tabs.map(([k, l, h]) => `<a href="${h}" class="${k === ver ? "on" : ""}">${l}</a>`).join("")}</nav>
  <div class="pv-cuerpo">${cuerpo}</div>
  ${extra}`;
  // eventos
  const sc = $("#pvCat"); if (sc) sc.onchange = () => (location.hash = enlace({ c: sc.value, a: "" }));
  const sa = $("#rkAlc"); if (sa) sa.onchange = () => (location.hash = enlace({ ver: "records", rc: sa.value, a: "" }));
  const se = $("#peAnio"); if (se) se.onchange = () => (location.hash = enlace({ ver: "edicion", a: se.value }));
  $$("[data-pvf]").forEach((b) => (b.onclick = () => { st.filtro = b.dataset.pvf; render._keep = true; render(); }));
  $$("[data-pvdec]").forEach((b) => (b.onclick = (ev) => { ev.preventDefault(); st.dec = { ...(st.dec || {}), [`${id}|${cat.id}`]: +b.dataset.pvdec }; render._keep = true; render(); const t = $(".pv-hcab"); if (t && t.getBoundingClientRect().top < 0) window.scrollTo({ top: t.getBoundingClientRect().top + scrollY - 90 }); }));
  $$("[data-rkmas]").forEach((b) => (b.onclick = () => { b.parentElement.classList.add("abierta"); b.remove(); if (typeof mejorarFotos === "function") mejorarFotos(b.parentElement); }));
  document.querySelectorAll("[data-prpend]").forEach((b) => (b.onclick = async (ev) => { ev.stopPropagation(); b.disabled = true; await addPending({ titulo: b.dataset.prpend }, `Ganadora · ${nombre}`); }));
  if (irA && ver === "historia") setTimeout(() => { const el = $(".pr-ir"); if (el) el.scrollIntoView({ block: "center", behavior: "smooth" }); }, 80);
  if (typeof mejorarFotos === "function") mejorarFotos($("#prCuerpo"));
  // edades (fechas de nacimiento de Wikidata, por lotes y guardadas)
  if (R && $("#rkEdades")) {
    const box = $("#rkEdades"), yo = location.hash;
    nacimientosWD(R.personas.map((p) => p.q), (h, n) => { if (box.isConnected) box.innerHTML = `<div class="cargando"><span class="bobina"></span>Buscando fechas de nacimiento · ${fmtInt(h)} de ${fmtInt(n)}</div>`; })
      .then((nac) => { if (!box.isConnected || location.hash !== yo) return; box.innerHTML = edadesHTML(D, R, nac); $$("[data-rkmas]", box).forEach((b) => (b.onclick = () => { b.parentElement.classList.add("abierta"); b.remove(); if (typeof mejorarFotos === "function") mejorarFotos(b.parentElement); })); if (typeof mejorarFotos === "function") mejorarFotos(box); })
      .catch(() => { if (box.isConnected) box.innerHTML = `<p class="dim">Wikidata no responde ahora: las edades saldrán en otro momento.</p>`; });
  }
  // afinidad de las que no has visto (nota de IMDb por trozos) y, en «te faltan», ordenadas por tu %
  const pelisAf = [...new Map([...$$("#prCuerpo [data-af]")].map((el) => [el.dataset.af || el.dataset.aft, { i: el.dataset.af, t: el.dataset.aft }])).values()].slice(0, 160);
  afinidadesPremio($("#prCuerpo"), pelisAf).then(() => {
    const ul = $("#pvFaltan"); if (!ul) return;
    const pctDe = (li) => +((li.querySelector(".match") || {}).textContent || "0").replace(/\D/g, "");
    [...ul.children].sort((x, y) => pctDe(y) - pctDe(x)).forEach((li) => ul.appendChild(li));
  });
};

// ---------------------------------------------------------------- Persona (director, intérprete…)
async function sparqlWD(q) {
  return (await wmJSON("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(q))).results.bindings;
}
async function resolverPersona(nombre) {
  const k = "qnom." + norm(nombre), hit = cacheLeer(k, 60);
  if (hit) return hit;
  const q = await resolverPersona0(nombre);
  if (q) cacheGuardar(k, q);
  return q;
}
async function resolverPersona0(nombre) {
  const s = await wdApi({ action: "wbsearchentities", search: nombre, language: "es", uselang: "es", type: "item", limit: "8" });
  const ids = (s.search || []).map((x) => x.id);
  if (!ids.length) return null;
  const ents = (await wdApi({ action: "wbgetentities", ids: ids.join("|"), props: "claims" })).entities || {};
  return ids.find((i) => ((ents[i].claims || {}).P31 || []).some((c) => c.mainsnak.datavalue && c.mainsnak.datavalue.value.id === "Q5")) || null;
}
const partesFecha = (t) => { const m = /([+-]\d+)-(\d\d)-(\d\d)/.exec(t || ""); return m ? { a: +m[1], m: +m[2], d: +m[3] } : null; };
const fechaWD = (t) => { const f = partesFecha(t); if (!f) return null;
  return f.m === 0 ? String(f.a) : new Date(Date.UTC(f.a, f.m - 1, f.d || 1)).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }); };
const edad = (n, h) => { const a = partesFecha(n); if (!a) return null; const b = h ? partesFecha(h) : (() => { const d = new Date(); return { a: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() }; })();
  return b.a - a.a - (b.m < a.m || (b.m === a.m && b.d < a.d) ? 1 : 0); };
S.persona_ = { rol: "" };

// la página de cada persona está en persona.js (VIEWS.persona)
