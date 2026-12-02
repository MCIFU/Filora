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
S.premio_ = { id: "oscar", cat: {}, anios: 12 };

async function cargarPremio(id) {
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
  const titulo = (t) => (t || "").replace(/\s*\((?:película|film|serie)[^)]*\)$/i, "");
  // ¿la categoría premia películas/series o personas? Primero por el nombre; si no, por mayoría
  const dePeli = (c) => /pel[ií]cula|palma|film|documental|programa|serie|cortometraje|largometraje|corto\b|animaci/i.test(c.n) && !/actor|actriz|direc|interpret|guion|gui[oó]n|m[uú]sica|fotograf|montaje|canci/i.test(c.n);
  for (const c of D.categorias) c.persona = dePeli(c) ? false : c.persona;
  // primero las principales: película, dirección, interpretación protagonista; luego por volumen
  const peso = (c) => { const n = corto(c.n).toLowerCase();
    return /^(mejor pel[ií]cula|palma de oro|mejor serie (dram[aá]tica|de drama)|mejor programa de drama)$/.test(n) ? 0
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
      cats[cid] = [...porTitulo.values()].sort((a, b) => (b.g || 0) - (a.g || 0) || a.n.localeCompare(b.n, "es"));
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
  const pelis = new Map(), personas = new Map(), porEdicion = new Map();
  for (const [anio, cats] of Object.entries(D.ediciones)) {
    const firmas = new Map(); // película -> categoría -> firma de sus ganadores/candidatos
    for (const [cid, L] of Object.entries(cats)) {
      if (/cient[ií]fic|t[eé]cnic|honor|gordon|bonner|juvenil|thalberg|humanitar|scientific|technical|honorary/i.test(nombres[cid])) continue; // fuera de los récords
      const porPeli = new Map();
      for (const e of L) {
        const f = peliDe(e);
        if (!f || !f.q) continue;
        const x = porPeli.get(f.q) || { f, g: false, gente: new Set(), genteN: new Set() };
        if (e.g) x.g = true;
        if (e.h) { (e.g ? x.gente : x.genteN).add(e.q); }
        porPeli.set(f.q, x);
      }
      const variante = /color|blanco y negro|black.and.white|en color/i.test(nombres[cid]);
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

// ---------------------------------------------------------------- Premios: cuatro vistas (#/premios?p=&c=&a=&v=)
// Gala (una edición entera, detallada) · Historia (una categoría año a año) · Palmarés (tabla, una línea por año) · Muro (carteles de las ganadoras)
const VISTAS_PREMIOS = [["gala", "Gala", "Una edición completa"], ["historia", "Historia", "Una categoría, año a año"], ["palmares", "Palmarés", "Tabla compacta"], ["muro", "Muro", "Carteles de las ganadoras"]];
const vistaPremios = (qs) => { const q = qs.get("v"); if (VISTAS_PREMIOS.some(([k]) => k === q)) return q; try { return localStorage.getItem("filora.premios.vista") || "historia"; } catch (e) { return "historia"; } };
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

VIEWS.premios = async (v, qs) => {
  const st = S.premio_;
  const id = PREMIOS_ORDEN.some(([k]) => k === qs.get("p")) ? qs.get("p") : st.id;
  if (id !== st.id) st.anios = 12;
  st.id = id;
  const vista = vistaPremios(qs);
  const nombre = PREMIOS_ORDEN.find(([k]) => k === id)[1];
  const enlace = (cambios) => { const p = new URLSearchParams({ p: id, ...(st.cat[id] ? { c: st.cat[id] } : {}), v: vista, ...cambios }); for (const [k, x] of [...p]) if (x === "" || x == null) p.delete(k); return `#/premios?${p}`; };
  v.innerHTML = `
  <div class="pv-estante">${PREMIOS_ORDEN.map(([k, n]) => `<a class="pr-est ${k === id ? "on" : ""}" href="#/premios?p=${k}&v=${vista}" aria-label="${n}">${estatuilla(k)}<span>${n}</span></a>`).join("")}</div>
  <div id="prCuerpo"><div class="cargando"><span class="bobina"></span>Abriendo el sobre…</div></div>`;
  let D;
  try { D = await cargarPremio(id); } catch (e) { $("#prCuerpo").innerHTML = `<div class="empty"><div class="h2">${esc(e.message)}</div></div>`; return; }
  if (route().name !== "premios" || S.premio_.id !== id) return;
  const mia = indiceColeccion();
  const E = estadisticasPremio(D, mia);
  const cats = D.categorias;
  const cat = cats.find((c) => c.id === (qs.get("c") || st.cat[id])) || cats[0];
  st.cat[id] = cat.id;
  const principal = cats[0];
  const anios = Object.keys(D.ediciones).map(Number).sort((a, b) => b - a);
  const conCat = anios.filter((a) => ((D.ediciones[a] || {})[cat.id] || []).length);
  const ganadorDe = (a, cid) => ((D.ediciones[a] || {})[cid] || []).filter((e) => e.g);
  const ganPrincipal = anios.map((a) => ganadorDe(a, principal.id)[0]).filter(Boolean);
  const ganVistas = ganPrincipal.filter((e) => mia(peliDe(e)?.i, peliDe(e)?.t));
  const [org, txt] = PREMIOS_INFO[id];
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

  // ---- A · Gala: una edición entera
  const gala = () => {
    const aniosGala = anios.filter((a) => Object.keys(D.ediciones[a] || {}).length);
    const a = masCerca(aniosGala, irA) || st.gala?.[id] || aniosGala[0];
    st.gala = { ...(st.gala || {}), [id]: a };
    const ed = D.ediciones[a] || {};
    const cs = cats.filter((c) => (ed[c.id] || []).length);
    const grandes = cs.slice(0, 6), resto = cs.slice(6);
    const i = aniosGala.indexOf(a);
    const nominadasPrincipal = (ed[principal.id] || []).map((e) => verPeli(e));
    const vistasP = nominadasPrincipal.filter((x) => x.m).length;
    const tarjeta = (c) => { const L = ed[c.id], G = L.filter((e) => e.g), N = L.filter((e) => !e.g);
      return `<article class="pv-gc"><h3>${esc(corto(c.n))}</h3>
        ${G.map((e) => `<div class="pv-gan ${e.h ? "es-persona" : ""}">${imagenE(e)}<div><span class="pv-sello">${estatuilla(id)} Ganador${e.h ? "" : "a"}</span><b>${tituloE(e)}</b>${obraE(e) ? `<span class="pv-obra">${obraE(e)}</span>` : ""}<span class="pv-tu">${tuyaE(e, a)}</span></div></div>`).join("") || `<p class="dim">Sin ganador registrado</p>`}
        ${N.length ? `<ul class="pv-noms">${N.map((e) => `<li class="${verPeli(e).m ? "vista" : ""}"><span>${tituloE(e)}${obraE(e) ? ` <small>· ${obraE(e)}</small>` : ""}</span>${tuyaE(e, a)}</li>`).join("")}</ul>` : ""}</article>`; };
    return `<div class="pv-gala-nav">
        <a class="icon-btn ${i < aniosGala.length - 1 ? "" : "off"}" href="${enlace({ a: aniosGala[i + 1] || a })}" aria-label="Edición anterior">${icon("chevleft")}</a>
        <div class="pv-gala-t"><span class="eyebrow">${aniosGala.length - i}.ª edición en tus datos</span><b>${esc(nombre)} ${a}</b></div>
        <a class="icon-btn ${i > 0 ? "" : "off"}" href="${enlace({ a: aniosGala[i - 1] || a })}" aria-label="Edición siguiente">${icon("chevright")}</a>
        <label class="pv-sel">Año <select class="select" id="pvAnio">${aniosGala.map((x) => `<option ${x === a ? "selected" : ""}>${x}</option>`).join("")}</select></label></div>
      <p class="pv-gala-res">${nominadasPrincipal.length ? `De las ${nominadasPrincipal.length} candidatas a <b>${esc(corto(principal.n).toLowerCase())}</b> has visto <b>${vistasP}</b>.` : ""}</p>
      <div class="pv-gala">${grandes.map(tarjeta).join("")}</div>
      ${resto.length ? `<h3 class="pv-h">El resto de categorías · ${resto.length}</h3><div class="pv-resto">${resto.map((c) => { const L = ed[c.id], G = L.filter((e) => e.g), N = L.filter((e) => !e.g);
        return `<details class="pv-rc"><summary><span class="pv-rc-c">${esc(corto(c.n))}</span><span class="pv-rc-g">${G.map((e) => `<b>${tituloE(e)}</b>${obraE(e) ? ` <small>· ${obraE(e)}</small>` : ""}`).join(", ") || "—"}</span>${N.length ? `<span class="pv-rc-n">+${N.length}</span>` : ""}</summary>
          ${N.length ? `<ul class="pv-noms">${N.map((e) => `<li class="${verPeli(e).m ? "vista" : ""}"><span>${tituloE(e)}${obraE(e) ? ` <small>· ${obraE(e)}</small>` : ""}</span>${tuyaE(e, a)}</li>`).join("")}</ul>` : ""}</details>`; }).join("")}</div>` : ""}`;
  };

  // ---- B · Historia: una categoría, año a año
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
    const fila = (a) => { const T = D.ediciones[a][cat.id], G = T.filter((e) => e.g), N = T.filter((e) => !e.g), tg = tuGanadora(a);
      return `<section class="pv-ha ${a === anioIr ? "pr-ir" : ""}" id="pra-${a}">
        <div class="pv-ha-a"><b>${a}</b><span>${conCat.length - conCat.indexOf(a)}.ª entrega</span><a href="${enlace({ v: "gala", a })}">Ver la gala</a></div>
        <div class="pv-ha-g">${G.map((e) => `<div class="pv-gan ${e.h ? "es-persona" : ""}">${imagenE(e)}<div><span class="pv-sello">${estatuilla(id)} Ganador${e.h ? "" : "a"}</span><b>${tituloE(e)}</b>${obraE(e) ? `<span class="pv-obra">${obraE(e)}</span>` : ""}<span class="pv-tu">${tuyaE(e, a)}</span></div></div>`).join("") || `<p class="dim">Sin ganador registrado</p>`}
          ${tg ? `<p class="pv-juicio ${tg.coincide ? "si" : ""}">${tg.coincide ? "Coincides: también es tu favorita de ese año" : `Tú habrías premiado a <b>${esc(tg.top.f.t || tg.top.f.n || tg.top.e.n)}</b> (${fmt1(tg.top.m.nota)})`}</p>` : ""}</div>
        <div class="pv-ha-n">${N.length ? `<span class="pv-lbl">Candidat${quien} · ${N.length}</span><div class="pv-rejn" style="--cols:${N.length <= 10 ? Math.max(5, N.length) : Math.ceil(N.length / Math.ceil(N.length / 10))}">${N.map((e) => `<div class="pv-nc ${verPeli(e).m ? "vista" : ""}"><span class="pv-nc-c">${imagenE(e)}</span><span class="pv-nc-t">${tituloE(e)}</span>${obraE(e) ? `<span class="pv-nc-s">${obraE(e)}</span>` : ""}<span class="pv-tu">${tuyaE(e, a)}</span></div>`).join("")}</div>` : `<span class="dim">Sin más candidat${quien} registrad${quien}</span>`}</div></section>`; };
    return `<div class="pv-ctrl">${chipsCat}<div class="pv-ctrl-d">${selCat}${segFiltro}</div></div>
      <div class="pv-hcab"><h2 class="pv-cat-t">${esc(corto(cat.n))}</h2>
        <div class="pv-hres"><span><b>${conCat.length}</b> años</span><span><b>${vistas}</b> ganador${cat.persona ? "es" : "as"} vist${quien}</span>${juicios.length ? `<span><b>${coinciden}</b> de ${juicios.length} años coincides con el premio</span>` : ""}</div></div>
      ${decadas.length > 2 ? `<nav class="pv-decs" aria-label="Ir a una década">${decadas.map((d) => `<a href="#" data-pvdec="${L.find((a) => Math.floor(a / 10) * 10 === d)}">${d}s</a>`).join("")}</nav>` : ""}
      <div class="pv-hist">${L.map(fila).join("") || `<p class="dim">Nada con este filtro.</p>`}</div>`;
  };
  // ---- C · Palmarés: tabla, una línea por año
  const palmares = () => {
    const L = conCat.filter((a) => pasaFiltro(ganadorDe(a, cat.id)[0]));
    return `<div class="pv-ctrl">${chipsCat}<div class="pv-ctrl-d">${selCat}${segFiltro}</div></div>
      <table class="pv-tabla"><thead><tr><th>Año</th><th></th><th>Ganador${cat.persona ? "" : "a"}</th><th>Candidat${cat.persona ? "os" : "as"}</th><th>Tú</th></tr></thead><tbody>
      ${L.map((a) => { const T = D.ediciones[a][cat.id], G = T.filter((e) => e.g), N = T.filter((e) => !e.g), g = G[0];
        return `<tr id="pra-${a}" class="${g && verPeli(g).m ? "vista" : ""} ${a === masCerca(conCat, irA) ? "pr-ir" : ""}"><td><a href="${enlace({ v: "gala", a })}" title="Ver la gala de ${a}">${a}</a></td><td><span class="pv-mini">${g ? imagenE(g) : ""}</span></td>
          <td>${G.map((e) => `<b>${tituloE(e)}</b>${obraE(e) ? `<small> · ${obraE(e)}</small>` : ""}`).join("<br>") || "—"}</td>
          <td class="pv-tn">${N.map((e) => `<span class="${verPeli(e).m ? "vista" : ""}">${esc(e.h ? e.n : e.n)}</span>`).join(" · ")}</td><td>${g ? tuyaE(g, a) : ""}</td></tr>`; }).join("")}</tbody></table>`;
  };

  // ---- D · Muro: los carteles de las ganadoras
  const muro = () => {
    const L = conCat.filter((a) => pasaFiltro(ganadorDe(a, cat.id)[0]));
    const vistas = conCat.filter((a) => { const g = ganadorDe(a, cat.id)[0]; return g && verPeli(g).m; }).length;
    let dec = 0;
    return `<div class="pv-ctrl">${chipsCat}<div class="pv-ctrl-d">${selCat}${segFiltro}</div></div>
      <div class="pv-muro-res"><b>${vistas}</b> de ${conCat.length} ganador${cat.persona ? "es" : "as"} vist${cat.persona ? "os" : "as"}<div class="pv-barra"><i style="width:${conCat.length ? (100 * vistas) / conCat.length : 0}%"></i></div></div>
      <div class="pv-muro">${L.map((a) => { const g = ganadorDe(a, cat.id)[0]; if (!g) return ""; const { f, m } = verPeli(g);
        const d = Math.floor(a / 10) * 10, sep = d !== dec ? `<div class="pv-dec">${d}s</div>` : ""; dec = d;
        return `${sep}<div class="pv-mc ${m ? "vista" : ""}"><span class="pv-mc-c">${enlacePeli(f, m, carteL(f), "pv-img")}${m ? notaChip(m.nota) : ""}</span><span class="pv-mc-a">${a}</span><span class="pv-mc-t">${tituloE(g)}</span>${obraE(g) ? `<span class="pv-mc-s">${obraE(g)}</span>` : ""}${m ? "" : afHTML(f, a)}</div>`; }).join("")}</div>`;
  };

  // ---- récords y «tú y el premio» (debajo de todas las vistas; plegados en las compactas)
  const lista = (L) => L.map((x) => esc(x.t || x.n)).join(", ");
  const rec = (v1, l, s) => `<div class="pr-rec">${estatuilla(id)}<div><div class="v">${v1}</div><div class="l">${l}</div><div class="s">${s}</div></div></div>`;
  const media = (L) => (L.length ? mean(L) : null);
  const notasG = ganVistas.map((e) => mia(peliDe(e)?.i, peliDe(e)?.t).nota).filter((x) => x != null);
  const nomPrincipal = anios.flatMap((a) => ((D.ediciones[a] || {})[principal.id] || []).filter((e) => !e.g));
  const notasN = nomPrincipal.map((e) => mia(peliDe(e)?.i, peliDe(e)?.t)).filter(Boolean).map((m) => m.nota).filter((x) => x != null);
  const faltan = ganPrincipal.filter((e) => !mia(peliDe(e)?.i, peliDe(e)?.t)).map((e) => ({ e, f: peliDe(e), a: anios.find((a) => ganadorDe(a, principal.id)[0] === e) }));
  const plegado = vista === "palmares" || vista === "muro";
  const extra = `
    <details class="pv-pliegue" ${plegado ? "" : "open"}><summary><h2>Récords</h2></summary>
      <div class="pr-recs">
        ${E.masPremios[0] ? rec(E.masPremios[0].g, "Más premios para una película", lista(E.masPremios)) : ""}
        ${E.masCandidaturas[0] ? rec(E.masCandidaturas[0].n, "Más candidaturas en una edición", E.masCandidaturas.map((x) => `${esc(x.t)} (${x.anio})`).join(", ")) : ""}
        ${E.sinGanar[0] && E.sinGanar[0].n > 1 ? rec(E.sinGanar[0].n, "Más candidaturas sin ganar", lista(E.sinGanar)) : ""}
        ${E.personaPremios[0] && E.personaPremios[0].g ? rec(E.personaPremios[0].g, "Persona con más premios", E.personaPremios.filter((x) => x.g).map((x) => `<a class="pr-persona" href="#/persona?q=${x.q}">${esc(x.n)}</a>`).join(", ")) : ""}
        ${E.personaCandidaturas[0] ? rec(E.personaCandidaturas[0].c, "Persona con más candidaturas", E.personaCandidaturas.map((x) => `<a class="pr-persona" href="#/persona?q=${x.q}">${esc(x.n)}</a>`).join(", ")) : ""}
        ${rec(D.desde, "Primer año registrado", `${anios.length} años de historia`)}
      </div></details>
    ${S.db.peliculas.length ? `<details class="pv-pliegue" ${plegado ? "" : "open"}><summary><h2>Tú y ${esc(nombre)}</h2></summary><div class="pv-tu-g">
      <div><p class="pv-frase">${notasG.length && notasN.length ? (media(notasG) > media(notasN) ? "Las ganadoras te gustan más que el resto de candidatas." : "Prefieres a las que no ganaron.") : "Aún no hay bastantes para comparar."}</p>
        ${notasG.length ? `<div class="pr-barra"><span>Ganadoras</span><div class="track"><div class="fill" style="width:${media(notasG) * 10}%;background:#e0b44a"></div></div><b>${fmt1(media(notasG))}</b></div>` : ""}
        ${notasN.length ? `<div class="pr-barra"><span>Candidatas</span><div class="track"><div class="fill" style="width:${media(notasN) * 10}%;background:var(--bombilla)"></div></div><b>${fmt1(media(notasN))}</b></div>` : ""}</div>
      ${faltan.length ? `<div><h3 class="pv-h">Ganadoras de «${esc(corto(principal.n))}» que te faltan · ${faltan.length}</h3><ul class="pv-faltan" id="pvFaltan">${faltan.slice(0, 40).map(({ e, f, a }) => `<li data-pct=""><span>${a || ""}</span><span>${enlacePeli(f, null, esc(f.t || f.n))}</span>${afHTML(f, a)}${ro() ? "" : `<button class="icon-btn" data-prpend="${esc(f.t || f.n)}" title="Guardar en pendientes">${icon("bookmark")}</button>`}</li>`).join("")}</ul></div>` : ""}
    </div></details>` : ""}`;

  const cuerpo = { gala, historia, palmares, muro }[vista]();
  $("#prCuerpo").innerHTML = `
  <section class="pv-cab">
    <div class="pv-cab-t"><div class="eyebrow">${esc(org)}</div><h1>${esc(nombre)}</h1><p>${esc(txt)}</p></div>
    <div class="pv-kpis">
      <div><b>${anios.length}</b><span>ediciones (${D.desde}–${D.hasta})</span></div>
      <div><b>${cats.length}</b><span>categorías</span></div>
      <div class="oro"><b>${E.masPremios[0] ? E.masPremios[0].g : "–"}</b><span>récord: ${lista(E.masPremios.filter((x) => x.g === E.masPremios[0]?.g).slice(0, 2))}</span></div>
      <div class="coral"><b>${ganVistas.length}<small>/${ganPrincipal.length}</small></b><span>ganadoras de «${esc(corto(principal.n).toLowerCase())}» vistas</span><div class="pv-barra"><i style="width:${pct}%"></i></div></div>
    </div>
  </section>
  <nav class="pv-vistas" aria-label="Cómo verlo">${VISTAS_PREMIOS.map(([k, l, d]) => `<a class="${k === vista ? "on" : ""}" href="${enlace({ v: k })}" data-pvv="${k}"><b>${l}</b><span>${d}</span></a>`).join("")}</nav>
  <div class="pv-cuerpo pv-v-${vista}">${cuerpo}</div>
  ${extra}`;
  // eventos
  $$("[data-pvv]").forEach((a) => (a.onclick = () => { try { localStorage.setItem("filora.premios.vista", a.dataset.pvv); } catch (e) { /* */ } }));
  const sc = $("#pvCat"); if (sc) sc.onchange = () => (location.hash = enlace({ c: sc.value, a: "" }));
  const sa = $("#pvAnio"); if (sa) sa.onchange = () => (location.hash = enlace({ a: sa.value }));
  $$("[data-pvf]").forEach((b) => (b.onclick = () => { st.filtro = b.dataset.pvf; render._keep = true; render(); }));
  const ma = $("#prMasAnios"); if (ma) ma.onclick = () => { st.anios += 20; render._keep = true; render(); };
  $$("[data-pvdec]").forEach((b) => (b.onclick = (ev) => { ev.preventDefault(); const el = $(`#pra-${b.dataset.pvdec}`); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 130, behavior: "smooth" }); }));
  document.querySelectorAll("[data-prpend]").forEach((b) => (b.onclick = async (ev) => { ev.stopPropagation(); b.disabled = true; await addPending({ titulo: b.dataset.prpend }, `Ganadora · ${nombre}`); }));
  if (irA && vista !== "gala") setTimeout(() => { const el = $(".pr-ir"); if (el) el.scrollIntoView({ block: "center", behavior: "smooth" }); }, 80);
  if (typeof mejorarFotos === "function") mejorarFotos($("#prCuerpo"));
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
  const r = await wmFetch("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(q));
  if (!r.ok) throw new Error("Wikidata no responde");
  return (await r.json()).results.bindings;
}
async function resolverPersona(nombre) {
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
