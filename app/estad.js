// ---------------------------------------------------------------- Estadísticas · 3 propuestas (dic-2026, el usuario quiere verlas antes de elegir)
// #/estadisticas?v=a|b|c|actual · A «Tu ficha de cinéfilo» · B «Explorador» · C «Tu evolución» · «La de ahora» = Resumen y Mis gustos de antes
const SUB_RESUMEN_ACTUAL = SUB.resumen;

// ---------- piezas comunes
const esPl = (n, uno, varios) => `${fmtInt(n)} ${n === 1 ? uno : varios}`;
const esMedia = (L) => { const n = L.filter((p) => p.nota != null).map((p) => p.nota); return n.length ? mean(n) : null; };
const esNotaTxt = (m) => (m != null ? `<span class="es-nt" style="color:${scoreColor(m)}">${fmt1(m)}</span>` : "");
// grupos: [{k, n, media, items}] por una clave (o varias) de cada película
function esGrupos(P, claves) {
  const m = new Map();
  for (const p of P) for (const k of [].concat(claves(p) || [])) { if (k == null || k === "") continue; const o = m.get(k) || { k, items: [] }; o.items.push(p); m.set(k, o); }
  return [...m.values()].map((o) => ({ ...o, n: o.items.length, media: esMedia(o.items) }));
}
// adónde lleva tocar cada cosa
const esHref = {
  genero: (k) => `#/coleccion?ver=vistas&genre=${encodeURIComponent(k)}`,
  pais: (k) => `#/coleccion?ver=vistas&country=${encodeURIComponent(k)}`,
  decada: (k) => `#/coleccion?ver=vistas&decade=${k}`,
  anio: (k) => `#/coleccion?ver=vistas&anio=${k}`,
  visto: (k) => `#/coleccion?ver=vistas&visto=${k}`,
  lugar: (k) => `#/coleccion?ver=vistas&lugar=${encodeURIComponent(k)}`,
  saga: (k) => `#/coleccion?ver=vistas&saga=${encodeURIComponent(k)}`,
  persona: (k) => `#/persona?n=${encodeURIComponent(k)}`,
};
const esPeliA = (p) => `href="#/coleccion?ficha=${encodeURIComponent(p.id)}"`;
const esMini = (p, extra = "") => `<a class="es-mini" ${esPeliA(p)} title="${esc(tit(p))}${p.nota != null ? ` · ${fmt1(p.nota)}` : ""}">${posterHTML(p)}${p.nota != null ? `<span class="es-mini-n" style="background:${scoreColor(p.nota)}">${fmt1(p.nota)}</span>` : ""}${extra}</a>`;
// barras horizontales que llevan a tus películas
function esBarras(L, { href, valor = (g) => g.n, max, derecha, color } = {}) {
  const M = max ?? Math.max(1, ...L.map(valor));
  return `<div class="es-bars">${L.map((g) => `<a class="es-bar" ${href ? `href="${href(g.k)}"` : ""} data-tip="${esc(String(g.k))}: ${esPl(g.n, "película", "películas")}${g.media != null ? ` · tu media ${fmt1(g.media)}` : ""}">
    <span class="es-bar-k">${esc(String(g.etq ?? g.k))}</span><span class="es-bar-t"><i style="width:${Math.max(2, (100 * Math.abs(valor(g))) / M)}%;background:${color ? color(g) : g.media != null ? scoreColor(g.media) : "var(--bombilla)"}"></i></span>
    <span class="es-bar-v">${derecha ? derecha(g) : `${g.n}${g.media != null ? ` ${esNotaTxt(g.media)}` : ""}`}</span></a>`).join("")}</div>`;
}
const esTramosDur = [[0, 90, "Menos de 1 h 30"], [90, 110, "1 h 30 – 1 h 50"], [110, 130, "1 h 50 – 2 h 10"], [130, 150, "2 h 10 – 2 h 30"], [150, 999, "Más de 2 h 30"]];
const esTramo = (d) => { const t = esTramosDur.find(([a, b]) => d >= a && d < b); return t ? t[2] : null; };
const esWebs = (p) => (typeof mediaFinalWebs === "function" ? mediaFinalWebs(p) : null) ?? (notaImdb(p) ? notaImdb(p)[0] : null);
function esCifras(P, all) {
  const horas = all.reduce((a, p) => a + (p.duracion || 0), 0) / 60, mu = esMedia(P);
  return [[fmtInt(all.length), "películas", `${S.db.series.length ? `y ${esPl(S.db.series.length, "serie", "series")}` : ""}`],
    [fmtInt(horas), "horas de cine", `${fmt1(horas / 24)} días seguidos`],
    [mu != null ? fmt1(mu) : "–", "tu nota media", `mediana ${P.length ? fmt1([...P].sort((a, b) => a.nota - b.nota)[Math.floor(P.length / 2)].nota) : "–"}`],
    [fmtInt(P.filter((p) => p.nota >= 9).length), "con un 9 o más", `${Math.round((100 * P.filter((p) => p.nota < 5).length) / Math.max(1, P.length))} % suspensas`]];
}
const esCifrasHTML = (c) => `<div class="es-cif">${c.map(([b, t, s]) => `<div><b>${b}</b><span>${t}</span>${s ? `<small>${s}</small>` : ""}</div>`).join("")}</div>`;
// fecha en que la viste (sin las importadas de golpe, como Tu año en cine)
function esFechas(P) {
  const { fecha } = typeof fechasReales === "function" ? fechasReales(P) : { fecha: (p) => p.fechaVisto || null };
  return P.map((p) => ({ p, f: fecha(p) })).filter((x) => x.f && +x.f.slice(0, 4) >= 1950);
}
// el retrato en una frase
function esRetrato(pr) {
  const G = [...pr.genres.values()].filter((g) => g.n >= 5).sort((a, b) => b.adj - a.adj);
  const D = [...pr.directors.values()].filter((d) => d.n >= 3).sort((a, b) => b.adj - a.adj);
  const C = [...pr.countries.values()].filter((c) => c.n >= 5).sort((a, b) => b.adj - a.adj);
  const exig = pr.mu < 6 ? "exigente" : pr.mu < 6.8 ? "equilibrado" : "generoso";
  const conW = pr.P.filter((p) => esWebs(p) != null), dif = conW.length >= 10 ? mean(conW.map((p) => p.nota - esWebs(p))) : null;
  const partes = [];
  if (G[0]) partes.push(`te mueven <em>${frase(G[0].key)}</em>${G[1] ? ` y <em>${frase(G[1].key)}</em>` : ""}`);
  if (C[0] && C[0].key !== "Estados Unidos") partes.push(`tienes debilidad por el cine de <em>${esc(C[0].key)}</em>`);
  if (D[0]) partes.push(`confías en <em>${esc(D[0].key)}</em>${D[1] ? ` y <em>${esc(D[1].key)}</em>` : ""}`);
  const crit = dif == null ? "" : Math.abs(dif) < 0.25 ? " Puntúas casi igual que la crítica." : dif > 0 ? ` Eres más generoso que la crítica (${fmt1(dif)} más de media).` : ` Eres más exigente que la crítica (${fmt1(-dif)} menos de media).`;
  return `Eres un espectador <em>${exig}</em>${partes.length ? `: ${partes.join(", ")}` : ""}.${crit}`;
}

// ================================================================ A · Tu ficha de cinéfilo
// burbujas de países sobre un planisferio sin costas (latitud y longitud aproximadas del centro de cada país)
const ES_GEO = { "Estados Unidos": [39, -98], "Canadá": [56, -106], "México": [23, -102], "Brasil": [-10, -52], "Argentina": [-35, -64], "Chile": [-33, -71], "Colombia": [4, -73], "Perú": [-9, -75], "Cuba": [22, -79], "Uruguay": [-33, -56], "Venezuela": [7, -66],
  "España": [40, -4], "Portugal": [39.5, -8], "Francia": [46.5, 2.5], "Reino Unido": [53, -2], "Irlanda": [53.3, -8], "Italia": [42.8, 12.5], "Alemania": [51, 10], "Países Bajos": [52.2, 5.5], "Bélgica": [50.6, 4.5], "Suiza": [46.8, 8.2], "Austria": [47.5, 14.5],
  "Dinamarca": [56, 10], "Suecia": [62, 15], "Noruega": [61, 9], "Finlandia": [63, 26], "Islandia": [65, -18], "Polonia": [52, 19], "Chequia": [49.8, 15.5], "República Checa": [49.8, 15.5], "Hungría": [47.2, 19.5], "Rumanía": [46, 25], "Grecia": [39, 22], "Rusia": [58, 50], "Ucrania": [49, 31], "Turquía": [39, 35],
  "Israel": [31.5, 35], "Irán": [32.5, 54], "Líbano": [33.9, 35.8], "Egipto": [26.5, 30], "Marruecos": [32, -6], "Túnez": [34, 9.5], "Sudáfrica": [-29, 24], "Nigeria": [9.5, 8], "Senegal": [14.5, -14.5],
  "India": [22, 79], "China": [35, 103], "Hong Kong": [22.3, 114.2], "Taiwán": [23.7, 121], "Japón": [36.5, 138], "Corea del Sur": [36.5, 127.8], "Tailandia": [15, 101], "Indonesia": [-2, 118], "Filipinas": [12.5, 122], "Australia": [-25, 134], "Nueva Zelanda": [-41.5, 173] };
function esMapa(P) {
  const G = esGrupos(P, (p) => p.pais).filter((g) => ES_GEO[g.k]).sort((a, b) => b.n - a.n);
  if (!G.length) return "";
  const W = 620, H = 250, x = (lon) => ((lon + 170) / 340) * W, y = (lat) => ((70 - lat) / 118) * H, max = Math.max(...G.map((g) => g.n));
  const rejilla = [-120, -60, 0, 60, 120].map((l) => `<line x1="${x(l)}" x2="${x(l)}" y1="0" y2="${H}"/>`).join("") + [60, 30, 0, -30].map((l) => `<line x1="0" x2="${W}" y1="${y(l)}" y2="${y(l)}"/>`).join("");
  return `<svg class="es-mapa" viewBox="0 0 ${W} ${H}" width="100%"><g class="es-mapa-rej">${rejilla}</g>
    ${[...G].reverse().map((g) => { const [la, lo] = ES_GEO[g.k], r = 4 + 22 * Math.sqrt(g.n / max); return `<a href="${esHref.pais(g.k)}"><circle cx="${x(lo).toFixed(1)}" cy="${y(la).toFixed(1)}" r="${r.toFixed(1)}" fill="${scoreColor(g.media ?? 6)}" data-tip="${esc(g.k)}: ${esPl(g.n, "película", "películas")}${g.media != null ? ` · tu media ${fmt1(g.media)}` : ""}"/>${r > 13 ? `<text x="${x(lo).toFixed(1)}" y="${(y(la) + 4).toFixed(1)}">${g.n}</text>` : ""}</a>`; }).join("")}
  </svg>`;
}
function esCarta(titulo, cuerpo, { frase: f = "", ancho = 1, mas } = {}) {
  return cuerpo ? `<section class="es-carta" style="grid-column:span ${ancho}"><header><h3>${titulo}</h3>${mas ? `<a class="es-mas" href="${mas[0]}">${mas[1]}</a>` : ""}</header>${f ? `<p class="es-frase">${f}</p>` : ""}${cuerpo}</section>` : "";
}
function propuestaA(v, pr) {
  const P = pr.P, all = S.db.peliculas;
  const G = esGrupos(P, (p) => p.generos).sort((a, b) => b.n - a.n);
  const Gadj = [...pr.genres.values()].filter((g) => g.n >= 5).sort((a, b) => b.adj - a.adj);
  const D = [...pr.directors.values()].filter((d) => d.n >= 3).sort((a, b) => b.adj - a.adj).slice(0, 8);
  const A = [...pr.actores.values()].filter((d) => d.n >= 3).sort((a, b) => b.n - a.n || b.mean - a.mean).slice(0, 8);
  const C = esGrupos(P, (p) => p.pais).sort((a, b) => b.n - a.n);
  const Dec = esGrupos(P, (p) => (p.anio ? Math.floor(p.anio / 10) * 10 : null)).sort((a, b) => a.k - b.k).map((g) => ({ ...g, etq: `${String(g.k).slice(2)}s` }));
  const Dur = esTramosDur.map(([, , t]) => esGrupos(P.filter((p) => p.duracion && esTramo(p.duracion) === t), () => t)[0]).filter(Boolean);
  const durLarga = esMedia(P.filter((p) => p.duracion >= 140)), durCorta = esMedia(P.filter((p) => p.duracion && p.duracion < 100));
  const conW = P.filter((p) => esWebs(p) != null).map((p) => ({ p, d: p.nota - esWebs(p) }));
  const difM = conW.length ? mean(conW.map((x) => x.d)) : null, coinc = conW.length ? conW.filter((x) => Math.abs(x.d) <= 1).length / conW.length : 0;
  const defiendes = [...conW].sort((a, b) => b.d - a.d).slice(0, 4), contra = [...conW].sort((a, b) => a.d - b.d).slice(0, 4);
  const decTop = Dec.filter((d) => d.n >= 5).sort((a, b) => b.media - a.media)[0];
  const generosTira = G.slice(0, 10);
  const totG = G.reduce((a, g) => a + g.n, 0) || 1;
  const sMedia = esMedia(S.db.series);
  const ins = typeof insights === "function" ? insights() : [];
  const filaVs = (x) => `<a class="es-vs" ${esPeliA(x.p)}><span class="es-vs-c">${posterHTML(x.p)}</span><span><b>${esc(tit(x.p))}</b><small>Tú ${fmt1(x.p.nota)} · webs ${fmt1(esWebs(x.p))}</small></span><em class="${x.d >= 0 ? "sube" : "baja"}">${x.d >= 0 ? "+" : ""}${fmt1(x.d)}</em></a>`;
  v.innerHTML = `<div class="es es-a">
    <header class="es-a-cab">
      <div><div class="es-k">Tu ficha de cinéfilo · ${esPl(P.length, "nota", "notas")}</div><p class="es-retrato">${esRetrato(pr)}</p></div>
      ${esCifrasHTML(esCifras(P, all))}
    </header>
    <div class="es-adn" aria-label="Tus géneros">${generosTira.map((g) => `<a href="${esHref.genero(g.k)}" style="flex:${g.n};--c:hsl(${GEN_HUE[g.k] ?? 40} 55% 46%)" data-tip="${esc(g.k)}: ${g.n} · tu media ${fmt1(g.media)}"><b>${esc(g.k)}</b><span>${Math.round((100 * g.n) / totG)} % · ${fmt1(g.media)}</span></a>`).join("")}</div>
    <div class="es-mosaico">
      ${esCarta("Cómo puntúas", typeof histogram === "function" ? histogram(P) : "", { ancho: 2, frase: `Tu nota más habitual es un ${fmt1(+Object.entries(P.reduce((a, p) => ((a[Math.round(p.nota * 2) / 2] = (a[Math.round(p.nota * 2) / 2] || 0) + 1), a), {})).sort((a, b) => b[1] - a[1])[0][0])}; el ${Math.round((100 * P.filter((p) => p.nota >= 8).length) / P.length)} % de lo que ves se lleva un 8 o más.` })}
      ${esCarta("Géneros", esBarras(Gadj.slice(0, 8).map((g) => ({ k: g.key, n: g.n, media: g.mean })), { href: esHref.genero }), { frase: Gadj[0] ? `Donde más brillas: <b>${esc(Gadj[0].key)}</b> (${fmt1(Gadj[0].mean)}). Te cuesta: <b>${esc(Gadj[Gadj.length - 1].key)}</b> (${fmt1(Gadj[Gadj.length - 1].mean)}).` : "", mas: ["#/coleccion?ver=vistas", "Tu colección"] })}
      ${esCarta("Directores", D.length ? `<ol class="es-rank">${D.map((d) => `<li><a href="${esHref.persona(d.key)}"><span>${esc(d.key)}</span><em>${d.n}</em>${esNotaTxt(d.mean)}</a></li>`).join("")}</ol>` : "", { frase: "Con 3 películas o más, por lo que te gustan" })}
      ${esCarta("Actores y actrices", A.length ? `<ol class="es-rank">${A.map((d) => `<li><a href="${esHref.persona(d.key)}"><span>${esc(d.key)}</span><em>${d.n}</em>${esNotaTxt(d.mean)}</a></li>`).join("")}</ol>` : "", { frase: "Los que más se repiten en lo que ves" })}
      ${esCarta("Países", `${esMapa(P)}${esBarras(C.slice(0, 5), { href: esHref.pais })}`, { ancho: 2, frase: `${esPl(C.length, "país", "países")}. Fuera de Estados Unidos, el que más ves es <b>${esc((C.find((c) => c.k !== "Estados Unidos") || {}).k || "—")}</b>.` })}
      ${esCarta("Épocas", esBarras(Dec, { href: esHref.decada }), { frase: decTop ? `Tu década dorada: los <b>${decTop.k}</b> (${fmt1(decTop.media)}).` : "" })}
      ${esCarta("Duración", esBarras(Dur, {}), { frase: durLarga != null && durCorta != null ? (durLarga > durCorta + 0.4 ? `Te van las largas: ${fmt1(durLarga)} a las de más de 2 h 20 frente a ${fmt1(durCorta)} a las de menos de 1 h 40.` : durCorta > durLarga + 0.4 ? `Mejor si es corta: ${fmt1(durCorta)} frente a ${fmt1(durLarga)} de las largas.` : "La duración te da igual: puntúas parecido las cortas y las largas.") : "" })}
      ${conW.length >= 10 ? esCarta("Tú frente a las webs", `<div class="es-vs-cab"><div><b>${difM >= 0 ? "+" : ""}${fmt1(difM)}</b><span>de media frente a la crítica</span></div><div><b>${Math.round(coinc * 100)} %</b><span>coincides (±1 punto)</span></div></div>
        <div class="es-dos"><div><div class="sub">Las defiendes</div>${defiendes.map(filaVs).join("")}</div><div><div class="sub">Vas contra corriente</div>${contra.map(filaVs).join("")}</div></div>`, { ancho: 2 }) : ""}
      ${S.db.series.length ? esCarta("Series", `<div class="es-tira">${[...S.db.series].filter((s) => s.nota != null).sort((a, b) => b.nota - a.nota).slice(0, 5).map((s) => `<a class="es-mini" data-serie="${s.id}" title="${esc(s.titulo)}">${posterHTML(s)}${s.nota != null ? `<span class="es-mini-n" style="background:${scoreColor(s.nota)}">${fmt1(s.nota)}</span>` : ""}</a>`).join("")}</div>`, { frase: `${esPl(S.db.series.length, "serie", "series")}${sMedia != null ? ` · media ${fmt1(sMedia)}` : ""}`, mas: ["#/coleccion?t=series", "Tus series"] }) : ""}
      ${esCarta("Compañías", `<div id="esComp"><button class="btn btn-sm" id="esCompGo">Ver tus productoras y distribuidoras</button></div>`, { frase: "Quién hace y quién te trae lo que ves", mas: ["#/companias", "Todas"] })}
      ${ins.length ? esCarta("Lo que dicen tus notas", `<div class="es-ins">${ins.slice(0, 6).map((i) => `<div><b>${esc(String(i.big))}</b><strong>${esc(i.ttl)}</strong><p>${esc(i.txt)}</p></div>`).join("")}</div>`, { ancho: 2 }) : ""}
    </div>
  </div>`;
  const go = v.querySelector("#esCompGo");
  if (go) go.onclick = () => { if (typeof pintarTusCompanias === "function") pintarTusCompanias(v.querySelector("#esComp"), 6); };
}

// ================================================================ B · Explorador
const ES_DIM = {
  genero: ["Género", (p) => p.generos, esHref.genero],
  director: ["Director", (p) => splitDir(p.director), esHref.persona],
  actor: ["Actor o actriz", (p) => repartoNombres(p).slice(0, 5), esHref.persona],
  pais: ["País", (p) => p.pais, esHref.pais],
  decada: ["Década", (p) => (p.anio ? Math.floor(p.anio / 10) * 10 : null), esHref.decada],
  anio: ["Año de estreno", (p) => p.anio || null, esHref.anio],
  visto: ["Año en que la viste", (p) => (p.fechaVisto ? +String(p.fechaVisto).slice(0, 4) : null), esHref.visto],
  lugar: ["Dónde la viste", (p) => (p.lugar ? String(p.lugar).trim() : null), esHref.lugar],
  duracion: ["Duración", (p) => (p.duracion ? esTramo(p.duracion) : null), null],
  saga: ["Saga", (p) => p.saga || null, esHref.saga],
  webs: ["Nota de las webs", (p) => { const w = esWebs(p); return w == null ? null : w >= 8 ? "8 o más" : w >= 7 ? "7 – 7,9" : w >= 6 ? "6 – 6,9" : "Menos de 6"; }, null],
};
const ES_MED = {
  n: ["Cuántas has visto", (g) => g.n, (x) => fmtInt(x)],
  media: ["Tu nota media", (g) => g.media, (x) => fmt1(x)],
  final: ["Nota final media", (g) => { const n = g.items.map((p) => (typeof notaFinal === "function" ? notaFinal(p) : null)).filter((x) => x != null); return n.length ? mean(n) : null; }, (x) => fmt1(x)],
  vs: ["Tú frente a las webs", (g) => { const n = g.items.filter((p) => esWebs(p) != null && p.nota != null).map((p) => p.nota - esWebs(p)); return n.length ? mean(n) : null; }, (x) => `${x >= 0 ? "+" : ""}${fmt1(x)}`],
  horas: ["Horas", (g) => g.items.reduce((a, p) => a + (p.duracion || 0), 0) / 60, (x) => fmtInt(x)],
};
const ES_PREG = [
  ["¿Qué director me decepciona más?", { d: "director", m: "media", o: "asc", min: 3 }],
  ["¿Con quién coincido menos con la crítica?", { d: "director", m: "vs", o: "asc", min: 3 }],
  ["¿Dónde puntúo mejor: cine o casa?", { d: "lugar", m: "media", o: "desc", min: 3 }],
  ["¿Qué actor me sale siempre bien?", { d: "actor", m: "media", o: "desc", min: 3 }],
  ["¿En qué años vi más cine?", { d: "visto", m: "n", o: "desc", min: 1 }],
  ["¿Qué épocas me gustan más?", { d: "decada", m: "media", o: "desc", min: 5 }],
  ["¿Me gustan más las largas?", { d: "duracion", m: "media", o: "desc", min: 1 }],
  ["¿A qué países dedico más horas?", { d: "pais", m: "horas", o: "desc", min: 1 }],
];
function propuestaB(v, pr) {
  const P = pr.P, all = S.db.peliculas;
  const st = (S.esB = S.esB || { d: "genero", m: "media", o: "desc", min: 3, abierto: null, todo: false });
  const ins = typeof insights === "function" ? insights() : [];
  const sel = (id, ops, val) => `<select class="select" id="${id}">${ops.map(([k, t]) => `<option value="${k}" ${String(k) === String(val) ? "selected" : ""}>${t}</option>`).join("")}</select>`;
  const pintar = () => {
    const [nomD, fn, href] = ES_DIM[st.d], [nomM, med, fmtM] = ES_MED[st.m];
    const base = st.m === "n" || st.m === "horas" ? all : P;
    let L = esGrupos(base, fn).filter((g) => g.n >= st.min).map((g) => ({ ...g, val: med(g) })).filter((g) => g.val != null);
    L.sort((a, b) => (st.o === "desc" ? b.val - a.val : a.val - b.val) || b.n - a.n);
    if (st.d === "duracion" && st.m !== "media" && st.m !== "final" && st.m !== "vs") L.sort((a, b) => esTramosDur.findIndex((t) => t[2] === a.k) - esTramosDur.findIndex((t) => t[2] === b.k));
    const total = L.length, ver = st.todo ? L : L.slice(0, 15);
    const max = Math.max(...L.map((g) => Math.abs(g.val)), 0.01);
    const esNota = st.m === "media" || st.m === "final";
    const color = (g) => (st.m === "vs" ? (g.val >= 0 ? "var(--salida)" : "var(--telon)") : esNota ? scoreColor(g.val) : "var(--bombilla)");
    const ancho = (g) => (esNota ? Math.max(2, ((g.val - 3) / 7) * 100) : (100 * Math.abs(g.val)) / max);
    const res = v.querySelector("#esRes");
    res.innerHTML = `<div class="es-res-cab"><b>${esPl(total, `${nomD.toLowerCase()}`, `${nomD.toLowerCase()}${/[aeiou]$/.test(nomD.toLowerCase()) ? "s" : "es"}`)}</b> con ${st.min > 1 ? `${st.min} películas o más` : "alguna película"} · ${nomM.toLowerCase()}, de ${st.o === "desc" ? "más a menos" : "menos a más"}</div>
      ${ver.length ? `<ol class="es-xl">${ver.map((g, i) => `<li class="${st.abierto === String(g.k) ? "on" : ""}">
        <button type="button" class="es-xl-f" data-esk="${esc(String(g.k))}"><span class="es-xl-i">${i + 1}</span><span class="es-xl-k">${esc(String(g.k))}</span>
          <span class="es-xl-t"><i style="width:${ancho(g)}%;background:${color(g)}"></i></span><span class="es-xl-v">${fmtM(g.val)}</span><span class="es-xl-n">${esPl(g.n, "peli", "pelis")}</span>${icon("chevdown")}</button>
        ${st.abierto === String(g.k) ? `<div class="es-xl-d"><div class="es-tira">${[...g.items].sort((a, b) => (b.nota ?? -1) - (a.nota ?? -1)).slice(0, 14).map((p) => esMini(p)).join("")}</div>${href ? `<a class="btn btn-sm btn-ghost" href="${href(g.k)}">${st.d === "director" || st.d === "actor" ? "Ver su página" : "Ver en tu colección"}</a>` : ""}</div>` : ""}
      </li>`).join("")}</ol>${total > 15 && !st.todo ? `<button class="btn btn-sm" id="esTodo">Ver los ${total}</button>` : ""}` : `<div class="empty">Nada con ese mínimo de películas. Prueba a bajarlo.</div>`}`;
    v.querySelectorAll("[data-esp]").forEach((b) => b.classList.toggle("on", ES_PREG[+b.dataset.esp][1].d === st.d && ES_PREG[+b.dataset.esp][1].m === st.m && ES_PREG[+b.dataset.esp][1].o === st.o));
  };
  v.innerHTML = `<div class="es es-b">
    <header class="es-b-cab"><div><div class="es-k">Explorador</div><h2 class="es-h">Pregúntale a tu colección</h2></div>${esCifrasHTML(esCifras(P, all))}</header>
    <div class="es-preg">${ES_PREG.map(([t], i) => `<button type="button" class="chip" data-esp="${i}">${t}</button>`).join("")}</div>
    <div class="es-herr">
      <label><span>Agrupar por</span>${sel("esD", Object.entries(ES_DIM).map(([k, [t]]) => [k, t]), st.d)}</label>
      <label><span>Medir</span>${sel("esM", Object.entries(ES_MED).map(([k, [t]]) => [k, t]), st.m)}</label>
      <label><span>Orden</span>${sel("esO", [["desc", "De más a menos"], ["asc", "De menos a más"]], st.o)}</label>
      <label><span>Mínimo de películas</span>${sel("esMin", [[1, "1"], [2, "2"], [3, "3"], [5, "5"], [10, "10"]], st.min)}</label>
    </div>
    <div id="esRes" class="es-res"></div>
    ${ins.length ? `<section class="section"><h2 class="h2">Lo que dicen tus notas</h2><div class="es-ins es-ins-b">${ins.map((i) => `<div><b>${esc(String(i.big))}</b><strong>${esc(i.ttl)}</strong><p>${esc(i.txt)}</p></div>`).join("")}</div></section>` : ""}
  </div>`;
  v.onchange = (e) => {
    const t = e.target, k = { esD: "d", esM: "m", esO: "o", esMin: "min" }[t.id];
    if (!k) return;
    st[k] = k === "min" ? +t.value : t.value; st.abierto = null; st.todo = false; pintar();
  };
  v.onclick = (e) => {
    const p = e.target.closest("[data-esp]"), f = e.target.closest("[data-esk]"), todo = e.target.closest("#esTodo");
    if (p) { Object.assign(st, ES_PREG[+p.dataset.esp][1], { abierto: null, todo: false }); for (const [id, k] of [["esD", "d"], ["esM", "m"], ["esO", "o"], ["esMin", "min"]]) v.querySelector("#" + id).value = st[k]; pintar(); }
    else if (f) { st.abierto = st.abierto === f.dataset.esk ? null : f.dataset.esk; pintar(); }
    else if (todo) { st.todo = true; pintar(); }
  };
  pintar();
}

// ================================================================ C · Tu evolución
const ES_COL = ["#8f7cff", "#ff6b4a", "#3ecf8e", "#f5c542", "#4fb3ff", "#e86fd0", "#9aa0b4"];
function esLineas(anios, series, { min = 0, max = 10, alto = 200, cero = null, fmtY = fmt1 } = {}) {
  const W = 620, H = alto, pl = 46, pr = 14, pt = 12, pb = 26, n = anios.length;
  const X = (i) => pl + (n === 1 ? (W - pl - pr) / 2 : (i * (W - pl - pr)) / (n - 1)), Y = (v) => pt + (1 - (v - min) / (max - min)) * (H - pt - pb);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => min + f * (max - min));
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" class="es-graf">
    ${ticks.map((t) => `<line x1="${pl}" x2="${W - pr}" y1="${Y(t)}" y2="${Y(t)}" class="es-g-l"/><text x="${pl - 6}" y="${Y(t) + 4}" text-anchor="end" class="es-g-t">${fmtY(t)}</text>`).join("")}
    ${cero != null ? `<line x1="${pl}" x2="${W - pr}" y1="${Y(cero)}" y2="${Y(cero)}" class="es-g-0"/>` : ""}
    ${anios.map((a, i) => (n <= 14 || i % 2 === 0 ? `<text x="${X(i)}" y="${H - 6}" text-anchor="middle" class="es-g-t">${a}</text>` : "")).join("")}
    ${series.map((s) => { const pts = s.v.map((v, i) => (v == null ? null : [X(i), Y(v)])); return `<polyline points="${pts.filter(Boolean).map((p) => p.join(",")).join(" ")}" fill="none" stroke="${s.c}" stroke-width="2.5" stroke-linejoin="round"/>${pts.map((p, i) => (p ? `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="${s.c}" data-tip="${anios[i]} · ${esc(s.k)}: ${s.fmt ? s.fmt(s.v[i]) : fmt1(s.v[i])}"/>` : "")).join("")}`; }).join("")}
  </svg>${series.length > 1 ? `<div class="legend">${series.map((s) => `<span><i style="background:${s.c}"></i>${esc(s.k)}</span>`).join("")}</div>` : ""}`;
}
function esApilado(anios, capas) { // capas: [{k, c, v:[proporción por año]}]
  const W = 1100, H = 260, pl = 52, pr = 14, pt = 10, pb = 26, n = anios.length;
  const X = (i) => pl + (n === 1 ? 0 : (i * (W - pl - pr)) / (n - 1)), Y = (f) => pt + (1 - f) * (H - pt - pb);
  const acum = anios.map(() => 0), polys = [];
  for (const c of capas) {
    const abajo = acum.slice(), arriba = acum.map((a, i) => a + c.v[i]);
    polys.push(`<polygon fill="${c.c}" opacity=".85" points="${arriba.map((v, i) => `${X(i)},${Y(v)}`).join(" ")} ${abajo.map((v, i) => `${X(i)},${Y(v)}`).reverse().join(" ")}"><title>${esc(c.k)}</title></polygon>`);
    arriba.forEach((v, i) => (acum[i] = v));
  }
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" class="es-graf">${polys.join("")}
    ${[0, 0.5, 1].map((f) => `<text x="${pl - 6}" y="${Y(f) + 4}" text-anchor="end" class="es-g-t">${Math.round(f * 100)} %</text>`).join("")}
    ${anios.map((a, i) => (n <= 14 || i % 2 === 0 ? `<text x="${X(i)}" y="${H - 6}" text-anchor="middle" class="es-g-t">${a}</text>` : "")).join("")}
  </svg><div class="legend">${capas.map((c) => `<span><i style="background:${c.c}"></i>${esc(c.k)}</span>`).join("")}</div>`;
}
function propuestaC(v, pr) {
  const P = pr.P, all = S.db.peliculas;
  const F = esFechas(all).sort((a, b) => a.f.localeCompare(b.f));
  const porAnio = new Map();
  for (const x of F) { const a = +x.f.slice(0, 4); porAnio.set(a, [...(porAnio.get(a) || []), x.p]); }
  const anios = [...porAnio.keys()].sort((a, b) => a - b).filter((a) => porAnio.get(a).length >= 3);
  if (anios.length < 2) { v.innerHTML = `<div class="es es-c"><div class="empty"><div class="h2">Aún no hay bastante historia</div>Cuando tengas películas con fecha de al menos dos años distintos, aquí verás cómo cambian tus gustos.</div></div>`; return; }
  const L = anios.map((a) => porAnio.get(a));
  const conN = L.map((X) => X.filter((p) => p.nota != null));
  // géneros por año
  const topG = esGrupos(F.map((x) => x.p), (p) => p.generos).sort((a, b) => b.n - a.n).slice(0, 6).map((g) => g.k);
  const capas = [...topG.map((g, i) => ({ k: g, c: ES_COL[i], v: L.map((X) => { const t = X.reduce((s, p) => s + (p.generos || []).length, 0) || 1; return X.reduce((s, p) => s + ((p.generos || []).includes(g) ? 1 : 0), 0) / t; }) })),
    { k: "Otros", c: ES_COL[6], v: L.map((X) => { const t = X.reduce((s, p) => s + (p.generos || []).length, 0) || 1; return X.reduce((s, p) => s + (p.generos || []).filter((g) => !topG.includes(g)).length, 0) / t; }) }];
  const medias = conN.map((X) => (X.length ? mean(X.map((p) => p.nota)) : null));
  const webs = conN.map((X) => { const w = X.filter((p) => esWebs(p) != null); return w.length >= 3 ? mean(w.map((p) => p.nota - esWebs(p))) : null; });
  const estrenos = L.map((X, i) => { const c = X.filter((p) => p.anio); return c.length ? c.filter((p) => p.anio >= anios[i] - 1).length / c.length : null; });
  const edad = L.map((X, i) => { const c = X.filter((p) => p.anio); return c.length ? mean(c.map((p) => anios[i] - p.anio)) : null; });
  const cine = L.map((X) => { const c = X.filter((p) => p.lugar); return c.length ? c.filter((p) => esCineLugar(p.lugar)).length / c.length : null; });
  const cuentas = L.map((X) => X.length), maxC = Math.max(...cuentas);
  // antes y ahora: los dos últimos años frente a todo lo anterior
  const corte = anios[anios.length - 1] - 1, antes = F.filter((x) => +x.f.slice(0, 4) < corte).map((x) => x.p), ahora = F.filter((x) => +x.f.slice(0, 4) >= corte).map((x) => x.p);
  const cuota = (X, fn) => { const G = esGrupos(X, fn); const t = X.length || 1; return new Map(G.map((g) => [g.k, { n: g.n, s: g.n / t, media: g.media }])); };
  const comparar = (fn, min) => {
    const A = cuota(antes, fn), B = cuota(ahora, fn);
    return [...B].filter(([, b]) => b.n >= min).map(([k, b]) => ({ k, b, a: A.get(k) || { n: 0, s: 0, media: null }, d: b.s - (A.get(k) || { s: 0 }).s })).sort((x, y) => y.b.n - x.b.n).slice(0, 6);
  };
  const flecha = (d) => (d > 0.02 ? `<em class="sube">▲ ${Math.round(d * 100)}</em>` : d < -0.02 ? `<em class="baja">▼ ${Math.round(-d * 100)}</em>` : `<em>=</em>`);
  const tabla = (rows, href) => `<ol class="es-ah">${rows.map((r) => `<li><a ${href ? `href="${href(r.k)}"` : ""}><span>${esc(String(r.k))}</span><b>${Math.round(r.b.s * 100)} %</b><small>antes ${Math.round(r.a.s * 100)} %</small>${flecha(r.d)}</a></li>`).join("")}</ol>`;
  // hitos
  const orden = F.map((x) => x.p), hitos = [];
  const primera9 = F.find((x) => x.p.nota >= 9);
  hitos.push([F[0].f, "Tu primera película con fecha", F[0].p]);
  if (primera9) hitos.push([primera9.f, "La primera a la que pusiste un 9", primera9.p]);
  for (const k of [50, 100, 250, 500, 750, 1000]) if (orden.length >= k) hitos.push([F[k - 1].f, `Tu película número ${k}`, F[k - 1].p]);
  const vistosDir = new Map();
  for (const x of F) for (const d of splitDir(x.p.director)) { const n = (vistosDir.get(d) || 0) + 1; vistosDir.set(d, n); if (n === 3) hitos.push([x.f, `Tercera de ${d}: ya es de los tuyos`, x.p]); }
  hitos.sort((a, b) => a[0].localeCompare(b[0]));
  const hitosV = hitos.filter((h, i) => i < 2 || !/Tercera/.test(h[1]) || hitos.filter((x) => /Tercera/.test(x[1])).indexOf(h) < 4);
  // tendencias por género: media de cada año, pendiente
  const tend = topG.concat(esGrupos(P, (p) => p.generos).sort((a, b) => b.n - a.n).slice(6, 12).map((g) => g.k)).map((g) => {
    const pts = anios.map((a, i) => { const X = conN[i].filter((p) => (p.generos || []).includes(g)); return X.length >= 2 ? [i, mean(X.map((p) => p.nota)), a] : null; }).filter(Boolean);
    if (pts.length < 3) return null;
    const mx = mean(pts.map((p) => p[0])), my = mean(pts.map((p) => p[1]));
    const b = pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / (pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0) || 1);
    return { g, b, desde: pts[0][2], d: pts[pts.length - 1][1] - pts[0][1] };
  }).filter((x) => x && Math.abs(x.d) >= 0.4).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 4);
  const fmtP = (x) => `${Math.round(x * 100)} %`;
  v.innerHTML = `<div class="es es-c">
    <header class="es-c-cab"><div><div class="es-k">Tu evolución · desde ${anios[0]}</div><h2 class="es-h">Cómo han cambiado tus gustos</h2>
      <p class="es-retrato">${tend[0] ? `${tend.slice(0, 2).map((t) => `${t.d > 0 ? "Cada vez te gusta más" : "Cada vez te convence menos"} <em>${frase(t.g)}</em> (${t.d > 0 ? "+" : ""}${fmt1(t.d)} desde ${t.desde})`).join(". ")}.` : "Tus gustos se mantienen bastante estables año a año."}</p></div>
      ${esCifrasHTML(esCifras(P, all))}</header>
    <div class="es-c-g">
      <section class="es-carta" style="grid-column:span 2"><header><h3>Películas y nota, año a año</h3></header>
        <div class="es-anios">${anios.map((a, i) => `<a href="#/estadisticas?t=anio&a=${a}" data-tip="${a}: ${esPl(cuentas[i], "película", "películas")}${medias[i] != null ? ` · media ${fmt1(medias[i])}` : ""}"><b>${cuentas[i]}</b><i style="height:${Math.round((100 * cuentas[i]) / maxC)}%;background:${medias[i] != null ? scoreColor(medias[i]) : "var(--bombilla)"}"></i><span>${a}</span><em>${medias[i] != null ? fmt1(medias[i]) : ""}</em></a>`).join("")}</div>
        <p class="es-frase">El color de cada barra es tu nota media de ese año. Toca un año para abrir Tu año en cine.</p></section>
      <section class="es-carta" style="grid-column:span 2"><header><h3>Qué géneros ves</h3></header><p class="es-frase">Parte de lo que viste cada año que era de cada género.</p>${esApilado(anios, capas)}</section>
      <section class="es-carta"><header><h3>Tu exigencia</h3></header><p class="es-frase">Tu nota menos la de las webs, cada año. Por encima de la línea, más generoso que la crítica.</p>${esLineas(anios, [{ k: "Tú − webs", c: "var(--bombilla)", v: webs, fmt: (x) => `${x >= 0 ? "+" : ""}${fmt1(x)}` }], { min: -2, max: 2, cero: 0, fmtY: (x) => `${x > 0 ? "+" : ""}${fmt1(x)}` })}</section>
      <section class="es-carta"><header><h3>Estrenos o clásicos</h3></header><p class="es-frase">Cuánto de lo que ves es de ese año o del anterior, y qué edad tiene de media.</p>${esLineas(anios, [{ k: "Estrenos", c: "var(--telon)", v: estrenos, fmt: fmtP }, { k: "En el cine", c: "var(--salida)", v: cine, fmt: fmtP }], { min: 0, max: 1, fmtY: fmtP })}
        <p class="es-frase">Edad media de lo que ves: ${edad.map((e, i) => (e != null ? `${anios[i]} <b>${Math.round(e)}</b> años` : "")).filter(Boolean).slice(-4).join(" · ")}.</p></section>
      <section class="es-carta"><header><h3>Antes y ahora · géneros</h3></header><p class="es-frase">Desde ${corte} frente a antes de ${corte}: qué parte de lo que ves es de cada uno.</p>${tabla(comparar((p) => p.generos, 3), esHref.genero)}</section>
      <section class="es-carta"><header><h3>Antes y ahora · países</h3></header><p class="es-frase">El mismo cambio, por países.</p>${tabla(comparar((p) => p.pais, 2), esHref.pais)}</section>
      <section class="es-carta" style="grid-column:span 2"><header><h3>Tus hitos</h3></header>
        <ol class="es-hitos">${hitosV.map(([f, t, p]) => `<li><time>${fechaVistaTxt(f)}</time><a ${esPeliA(p)}><span class="es-mini es-mini-s">${posterHTML(p)}</span><span><b>${esc(t)}</b><small>${esc(tit(p))}${p.nota != null ? ` · ${fmt1(p.nota)}` : ""}</small></span></a></li>`).join("")}</ol></section>
    </div>
  </div>`;
}

// ================================================================ la vista con el selector
const ES_PROPS = [["a", "A · Tu ficha de cinéfilo"], ["b", "B · Explorador"], ["c", "C · Tu evolución"], ["actual", "La de ahora"]];
SUB.resumen = (v, qs) => {
  const p = (qs && qs.get("v")) || "a";
  const pr = profile();
  const sel = `<nav class="es-prop" aria-label="Propuestas"><span>Propuestas</span>${ES_PROPS.map(([k, t]) => `<a class="chip ${k === p ? "on" : ""}" href="#/estadisticas?v=${k}">${t}</a>`).join("")}</nav>`;
  if (p === "actual" || pr.P.length < 2) { SUB_RESUMEN_ACTUAL(v, qs); v.insertAdjacentHTML("afterbegin", sel); return; }
  const box = document.createElement("div");
  v.innerHTML = sel; v.appendChild(box);
  ({ a: propuestaA, b: propuestaB, c: propuestaC }[p] || propuestaA)(box, pr);
};
