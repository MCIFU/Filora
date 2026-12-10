// ---------------------------------------------------------------- Estadísticas · «Tu ficha de cinéfilo» (dic-2026, el usuario eligió la A de 3 propuestas)
// #/estadisticas (pestaña «Tu ficha», antes Resumen y Mis gustos juntos) · #/gustos y ?t=gustos llevan aquí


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
  // nombre debajo de las burbujas grandes que no se pisan con otra ya rotulada
  const etiquetas = [];
  for (const g of G.slice(0, 8)) { const [la, lo] = ES_GEO[g.k], r = 4 + 22 * Math.sqrt(g.n / max), cx = x(lo), cy = y(la);
    if (r > 8 && !etiquetas.some(([, ex, ey]) => Math.abs(ex - cx) < 70 && Math.abs(ey - cy) < 40)) etiquetas.push([g, cx, cy, r]); }
  const rejilla = [-120, -60, 0, 60, 120].map((l) => `<line x1="${x(l)}" x2="${x(l)}" y1="0" y2="${H}"/>`).join("") + [60, 30, 0, -30].map((l) => `<line x1="0" x2="${W}" y1="${y(l)}" y2="${y(l)}"/>`).join("");
  return `<svg class="es-mapa" viewBox="0 0 ${W} ${H}" width="100%"><g class="es-mapa-rej">${rejilla}</g>
    ${[...G].reverse().map((g) => { const [la, lo] = ES_GEO[g.k], r = 4 + 22 * Math.sqrt(g.n / max); return `<a href="${esHref.pais(g.k)}"><circle cx="${x(lo).toFixed(1)}" cy="${y(la).toFixed(1)}" r="${r.toFixed(1)}" fill="${scoreColor(g.media ?? 6)}" data-tip="${esc(g.k)}: ${esPl(g.n, "película", "películas")}${g.media != null ? ` · tu media ${fmt1(g.media)}` : ""}"/>${r > 13 ? `<text x="${x(lo).toFixed(1)}" y="${(y(la) + 4).toFixed(1)}">${g.n}</text>` : ""}</a>`; }).join("")}
    ${etiquetas.map(([g, cx, cy, r]) => `<text class="es-mapa-n" x="${cx.toFixed(1)}" y="${(cy + r + 13).toFixed(1)}">${esc(g.k)}</text>`).join("")}
  </svg>`;
}
// continente de cada país (para «De dónde viene lo que ves»)
const ES_CONT = { "Norteamérica": ["Estados Unidos", "Canadá"], "Latinoamérica": ["México", "Brasil", "Argentina", "Chile", "Colombia", "Perú", "Cuba", "Uruguay", "Venezuela", "Bolivia", "Ecuador", "Paraguay", "Guatemala", "Costa Rica", "Puerto Rico", "República Dominicana"],
  "Asia": ["India", "China", "Hong Kong", "Taiwán", "Japón", "Corea del Sur", "Corea del Norte", "Tailandia", "Indonesia", "Filipinas", "Vietnam", "Malasia", "Singapur", "Irán", "Israel", "Líbano", "Turquía", "Kazajistán", "Pakistán", "Bangladés", "Jordania", "Arabia Saudí", "Palestina", "Siria", "Irak", "Afganistán", "Georgia", "Armenia"],
  "África": ["Egipto", "Marruecos", "Túnez", "Argelia", "Sudáfrica", "Nigeria", "Senegal", "Kenia", "Etiopía", "Mali", "Burkina Faso", "Chad", "Mauritania", "Ghana"],
  "Oceanía": ["Australia", "Nueva Zelanda"] };
const esContinente = (pais) => Object.keys(ES_CONT).find((c) => ES_CONT[c].includes(pais)) || (pais ? "Europa" : null);

function esCarta(titulo, cuerpo, { frase: f = "", ancho = 1, mas, id = "" } = {}) {
  return cuerpo ? `<section class="es-carta"${id ? ` id="${id}"` : ""} style="grid-column:span ${ancho}"><header><h3>${titulo}</h3>${mas ? `<a class="es-mas" href="${mas[0]}">${mas[1]}</a>` : ""}</header>${f ? `<p class="es-frase">${f}</p>` : ""}${cuerpo}</section>` : "";
}
// lista numerada de personas; a partir de la 9.ª, plegada con «Ver las N»
function esRanking(L, desde = 8) {
  const fila = (d) => `<li><a href="${esHref.persona(d.key)}"><span>${esc(d.key)}</span><em>${d.n}</em>${esNotaTxt(d.mean)}</a></li>`;
  return `<ol class="es-rank">${L.slice(0, desde).map(fila).join("")}</ol>${L.length > desde ? `<details class="es-plus"><summary>Ver ${L.length > 25 ? "las 25 primeras" : `los ${L.length}`}</summary><ol class="es-rank" start="${desde + 1}">${L.slice(desde, 25).map(fila).join("")}</ol></details>` : ""}`;
}
// la película ideal: lo que mejor puntúas en cada cosa, y la tuya que más se le parece
function esIdeal(pr) {
  const N = pr.P.length, mejor = (map, min) => [...map.values()].filter((x) => x.n >= min).sort((a, b) => b.adj - a.adj)[0];
  // solo lo que ves a menudo: un género raro con dos notas altas no es «tu película ideal»
  const g = mejor(pr.genres, Math.max(8, N * 0.06)), c = mejor(pr.countries, Math.max(6, N * 0.04)), d = mejor(pr.decades, Math.max(6, N * 0.05)), dir = mejor(pr.directors, 3);
  const T = esTramosDur.map(([, , t]) => ({ t, L: pr.P.filter((p) => p.duracion && esTramo(p.duracion) === t) })).filter((x) => x.L.length >= Math.max(5, N * 0.08)).map((x) => ({ ...x, m: esMedia(x.L) })).sort((a, b) => b.m - a.m)[0];
  if (!g) return null;
  const dec = d ? +String(d.key).replace(/\D/g, "").slice(0, 4) : null;
  const encaja = (p) => (g && (p.generos || []).includes(g.key) ? 1 : 0) + (c && [].concat(p.pais || []).includes(c.key) ? 1 : 0) + (dec && p.anio && Math.floor(p.anio / 10) * 10 === dec ? 1 : 0) + (T && p.duracion && esTramo(p.duracion) === T.t ? 0.5 : 0) + (dir && splitDir(p.director).includes(dir.key) ? 1 : 0);
  const pare = [...pr.P].map((p) => ({ p, e: encaja(p) })).sort((a, b) => b.e - a.e || b.p.nota - a.p.nota)[0];
  const txt = `de <em>${esc(g.key.toLowerCase())}</em>${c ? ` de <em>${esc(c.key)}</em>` : ""}${dec ? ` de los <em>${dec}</em>` : ""}${T ? `, de <em>${T.t.toLowerCase()}</em>` : ""}${dir ? `, dirigida por <em>${esc(dir.key)}</em>` : ""}`;
  return { txt, pare: pare && pare.e >= 2 ? pare.p : null, g, c, dec };
}
function fichaCinefilo(v, pr) {
  const P = pr.P, all = S.db.peliculas;
  const G = esGrupos(P, (p) => p.generos).sort((a, b) => b.n - a.n);
  const Gadj = [...pr.genres.values()].filter((g) => g.n >= 5).sort((a, b) => b.adj - a.adj);
  const D = [...pr.directors.values()].filter((d) => d.n >= 3).sort((a, b) => b.adj - a.adj);
  const A = [...pr.actores.values()].filter((d) => d.n >= 3).sort((a, b) => b.n - a.n || b.mean - a.mean);
  const C = esGrupos(P, (p) => p.pais).sort((a, b) => b.n - a.n);
  const Cont = esGrupos(P, (p) => [...new Set([].concat(p.pais || []).map(esContinente).filter(Boolean))]).sort((a, b) => b.n - a.n);
  const Dec = esGrupos(P, (p) => (p.anio ? Math.floor(p.anio / 10) * 10 : null)).sort((a, b) => a.k - b.k).map((g) => ({ ...g, etq: g.k < 1930 ? String(g.k) : `${String(g.k).slice(2)}s` }));
  const Dur = esTramosDur.map(([, , t]) => esGrupos(P.filter((p) => p.duracion && esTramo(p.duracion) === t), () => t)[0]).filter(Boolean);
  const durLarga = esMedia(P.filter((p) => p.duracion >= 140)), durCorta = esMedia(P.filter((p) => p.duracion && p.duracion < 100));
  const conW = P.filter((p) => esWebs(p) != null).map((p) => ({ p, d: p.nota - esWebs(p) }));
  const difM = conW.length ? mean(conW.map((x) => x.d)) : null, coinc = conW.length ? conW.filter((x) => Math.abs(x.d) <= 1).length / conW.length : 0;
  const defiendes = [...conW].sort((a, b) => b.d - a.d).slice(0, 4), contra = [...conW].sort((a, b) => a.d - b.d).slice(0, 4);
  const decTop = Dec.filter((d) => d.n >= 5).sort((a, b) => b.media - a.media)[0];
  const totG = G.reduce((a, g) => a + g.n, 0) || 1;
  const sMedia = esMedia(S.db.series);
  const olimpo = [...P].sort((a, b) => b.nota - a.nota || (esWebs(b) ?? 0) - (esWebs(a) ?? 0)).slice(0, 10);
  const favs = all.filter((p) => p.favorita).length;
  // dónde la ves
  const Lug = esGrupos(P, (p) => (p.lugar ? String(p.lugar).trim() : null)).sort((a, b) => b.n - a.n);
  const enCine = P.filter((p) => p.lugar && typeof esCineLugar === "function" && esCineLugar(p.lugar)), enCasa = P.filter((p) => p.lugar && !(typeof esCineLugar === "function" && esCineLugar(p.lugar)));
  // año a año (por la fecha en que la viste)
  const F = esFechas(all), porAnio = new Map();
  for (const { p, f } of F) { const a = +f.slice(0, 4); porAnio.set(a, [...(porAnio.get(a) || []), p]); }
  const anios = [...porAnio.keys()].sort((a, b) => a - b).filter((a) => porAnio.get(a).length >= 1), maxA = Math.max(1, ...anios.map((a) => porAnio.get(a).length));
  // sagas
  const Sag = esGrupos(P, (p) => p.saga || null).filter((g) => g.n >= 2).sort((a, b) => b.n - a.n || b.media - a.media);
  const ideal = esIdeal(pr);
  // Duración, Sagas y Series van juntas en una fila: la última se estira hasta cerrarla
  const peq = ["dur", Sag.length && "sag", S.db.series.length && "ser"].filter(Boolean);
  const anchoPeq = (k) => (k === peq[peq.length - 1] ? 4 - peq.length : 1);
  const ins = [...(typeof insights === "function" ? insights() : []), ...(typeof seriesInsights === "function" ? seriesInsights() : [])];
  const insHTML = (L) => L.map((i) => `<div><b>${esc(String(i.big))}</b><strong>${esc(i.ttl)}</strong><p>${esc(i.txt)}</p></div>`).join("");
  const filaVs = (x) => `<a class="es-vs" ${esPeliA(x.p)}><span class="es-vs-c">${posterHTML(x.p)}</span><span><b>${esc(tit(x.p))}</b><small>Tú ${fmt1(x.p.nota)} · webs ${fmt1(esWebs(x.p))}</small></span><em class="${x.d >= 0 ? "sube" : "baja"}">${x.d >= 0 ? "+" : ""}${fmt1(x.d)}</em></a>`;
  const modaNota = +Object.entries(P.reduce((a, p) => ((a[Math.round(p.nota * 2) / 2] = (a[Math.round(p.nota * 2) / 2] || 0) + 1), a), {})).sort((a, b) => b[1] - a[1])[0][0];
  const encanta = Gadj.slice(0, 3), cuesta = Gadj.length > 4 ? Gadj.slice(-2).reverse() : [];
  v.innerHTML = `<div class="es es-a">
    <header class="es-a-cab">
      <div><div class="es-k">Tu ficha de cinéfilo · ${esPl(P.length, "nota", "notas")}</div><p class="es-retrato">${esRetrato(pr)}</p></div>
      ${esCifrasHTML(esCifras(P, all))}
    </header>
    <div class="es-adn" aria-label="Tus géneros">${G.slice(0, 10).map((g) => `<a href="${esHref.genero(g.k)}" style="flex:${g.n};--c:hsl(${GEN_HUE[g.k] ?? 40} 55% 46%)" data-tip="${esc(g.k)}: ${g.n} · tu media ${fmt1(g.media)}"><b>${esc(g.k)}</b><span>${Math.round((100 * g.n) / totG)} % · ${fmt1(g.media)}</span></a>`).join("")}</div>
    <section class="es-olimpo"><header><h3>Tu Olimpo</h3><span>Tus ${olimpo.length} mejores${favs ? ` · <a href="#/coleccion?ver=vistas&fav=1">${esPl(favs, "favorita", "favoritas")} ★</a>` : ""}</span></header>
      <div class="es-olimpo-t">${olimpo.map((p, i) => `<div class="es-ol"><i>${i + 1}</i>${esMini(p)}<span>${esc(tit(p))}</span></div>`).join("")}</div></section>
    <div class="es-mosaico">
      ${esCarta("Cómo puntúas", typeof histogram === "function" ? histogram(P) : "", { ancho: 2, frase: `Tu nota más habitual es un ${fmt1(modaNota)}; el ${Math.round((100 * P.filter((p) => p.nota >= 8).length) / P.length)} % de lo que ves se lleva un 8 o más y el ${Math.round((100 * P.filter((p) => p.nota < 6).length) / P.length)} %, menos de un 6.` })}
      ${esCarta("Géneros", `${esBarras(Gadj.slice(0, 8).map((g) => ({ k: g.key, n: g.n, media: g.mean })), { href: esHref.genero })}
        ${encanta.length ? `<div class="es-dos es-ec"><div><div class="sub">Te encantan</div>${encanta.map((g) => `<a href="${esHref.genero(g.key)}">${esc(g.key)} ${esNotaTxt(g.mean)}</a>`).join("")}</div>${cuesta.length ? `<div><div class="sub">Te cuestan</div>${cuesta.map((g) => `<a href="${esHref.genero(g.key)}">${esc(g.key)} ${esNotaTxt(g.mean)}</a>`).join("")}</div>` : ""}</div>` : ""}`, { frase: "Ordenados por lo que te gustan, teniendo en cuenta cuántas has visto." })}
      ${esCarta("Directores", D.length ? esRanking(D) : "", { frase: "Con 3 películas o más, por lo que te gustan" })}
      ${esCarta("Actores y actrices", A.length ? esRanking(A) : "", { frase: "Los que más se repiten en lo que ves" })}
      ${esCarta("Épocas", esBarras(Dec, { href: esHref.decada }), { frase: decTop ? `Tu década dorada: los <b>${decTop.k}</b> (${fmt1(decTop.media)}).` : "" })}
      ${esCarta("Países", `${esMapa(P)}<div class="es-cont">${Cont.slice(0, 5).map((c) => `<span><b>${Math.round((100 * c.n) / P.length)} %</b> ${esc(c.k)} ${esNotaTxt(c.media)}</span>`).join("")}</div>${esBarras(C.slice(0, 6), { href: esHref.pais })}`, { ancho: 2, frase: `${esPl(C.length, "país", "países")}. Fuera de Estados Unidos, el que más ves es <b>${esc((C.find((c) => c.k !== "Estados Unidos") || {}).k || "—")}</b>.` })}
      ${typeof radar === "function" && [...pr.genres.values()].filter((g) => g.n >= 6).length >= 3 ? esCarta("Tu huella", `${radar(pr)}<div class="legend" style="justify-content:center"><span><i style="background:var(--bombilla)"></i>Tu nota por género</span><span><i style="background:rgba(var(--fg-rgb),.35)"></i>Tu media (${fmt1(pr.mu)})</span></div>`, { frase: "Por fuera de la línea discontinua, lo que te gusta más que la media." }) : ""}
      ${conW.length >= 10 ? esCarta("Tú frente a las webs", `<div class="es-vs-cab"><div><b>${difM >= 0 ? "+" : ""}${fmt1(difM)}</b><span>de media frente a la crítica</span></div><div><b>${Math.round(coinc * 100)} %</b><span>coincides (±1 punto)</span></div></div>
        <div class="es-dos"><div><div class="sub">Las defiendes</div>${defiendes.map(filaVs).join("")}</div><div><div class="sub">Vas contra corriente</div>${contra.map(filaVs).join("")}</div></div>`, { ancho: 2 }) : ""}
      ${ideal ? esCarta("Tu película ideal", `<p class="es-ideal">Una película ${ideal.txt}.</p>${ideal.pare ? `<div class="sub">La tuya que más se le parece</div><div class="es-ideal-p">${esMini(ideal.pare)}<span><b>${esc(tit(ideal.pare))}</b><small>${esc([ideal.pare.anio, splitDir(ideal.pare.director)[0]].filter(Boolean).join(" · "))}</small></span></div>` : ""}<a class="btn btn-sm" href="#/coleccion?ver=porver&genre=${encodeURIComponent(ideal.g.key)}">Buscar una que no hayas visto</a>`, { frase: "Lo que mejor puntúas en cada cosa, todo junto." }) : ""}
      ${Lug.length ? esCarta("Dónde la ves", `${enCine.length && enCasa.length ? `<div class="es-vs-cab"><div><b>${Math.round((100 * enCine.length) / (enCine.length + enCasa.length))} %</b><span>en el cine · media ${fmt1(esMedia(enCine))}</span></div><div><b>${fmt1(esMedia(enCasa))}</b><span>tu media en casa</span></div></div>` : ""}${esBarras(Lug.slice(0, 6), { href: esHref.lugar })}`, { frase: enCine.length && enCasa.length ? (esMedia(enCine) > esMedia(enCasa) + 0.3 ? "En la sala puntúas más alto." : esMedia(enCasa) > esMedia(enCine) + 0.3 ? "En casa puntúas más alto que en la sala." : "Puntúas parecido en el cine y en casa.") : "" }) : ""}
      ${anios.length >= 2 ? esCarta("Año a año", `<div class="es-anios">${anios.map((a) => { const L = porAnio.get(a), m = esMedia(L); return `<a href="#/estadisticas?t=anio&a=${a}" data-tip="${a}: ${esPl(L.length, "película", "películas")}${m != null ? ` · media ${fmt1(m)}` : ""}"><b>${L.length}</b><i style="height:${Math.round((100 * L.length) / maxA)}%;background:${m != null ? scoreColor(m) : "var(--bombilla)"}"></i><span>${a}</span><em>${m != null ? fmt1(m) : ""}</em></a>`; }).join("")}</div>`, { ancho: 2, frase: "Las que viste cada año; el color es tu media. Toca un año para abrir Tu año en cine.", mas: ["#/estadisticas?t=anio", "Tu año en cine"] }) : ""}
      ${esCarta("Duración", esBarras(Dur, {}), { ancho: anchoPeq("dur"), frase: durLarga != null && durCorta != null ? (durLarga > durCorta + 0.4 ? `Te van las largas: ${fmt1(durLarga)} a las de más de 2 h 20 frente a ${fmt1(durCorta)} a las de menos de 1 h 40.` : durCorta > durLarga + 0.4 ? `Mejor si es corta: ${fmt1(durCorta)} frente a ${fmt1(durLarga)} de las largas.` : "La duración te da igual: puntúas parecido las cortas y las largas.") : "" })}
      ${Sag.length ? esCarta("Sagas", esBarras(Sag.slice(0, 6), { href: esHref.saga }), { ancho: anchoPeq("sag"), frase: `La que más te gusta: <b>${esc([...Sag].sort((a, b) => b.media - a.media)[0].k)}</b>.` }) : ""}
      ${S.db.series.length ? esCarta("Series", `<div class="es-tira">${[...S.db.series].filter((s) => s.nota != null).sort((a, b) => b.nota - a.nota).slice(0, 12).map((s) => `<a class="es-mini" data-serie="${s.id}" title="${esc(s.titulo)}">${posterHTML(s)}${s.nota != null ? `<span class="es-mini-n" style="background:${scoreColor(s.nota)}">${fmt1(s.nota)}</span>` : ""}</a>`).join("")}</div>`, { ancho: anchoPeq("ser"), frase: `${esPl(S.db.series.length, "serie", "series")}${sMedia != null ? ` · media ${fmt1(sMedia)}` : ""}`, mas: ["#/coleccion?t=series", "Tus series"] }) : ""}
      ${ins.length ? esCarta("Lo que dicen tus notas", `<div class="es-ins">${insHTML(ins.slice(0, 6))}</div>${ins.length > 6 ? `<details class="es-plus"><summary>${ins.length - 6} conclusiones más</summary><div class="es-ins">${insHTML(ins.slice(6))}</div></details>` : ""}`, { ancho: 3 }) : ""}
      ${esCarta("Compañías", `<div id="esComp" class="pz-cargando">Buscando las compañías de tus películas…</div>`, { ancho: 3, frase: "Quién hace y quién te trae lo que ves", mas: ["#/companias", "Todas las compañías"], id: "esCompC" })}
    </div>
  </div>`;
  // las compañías se piden a Wikidata solo cuando llegas a esa tarjeta
  const box = v.querySelector("#esComp"), carta = v.querySelector("#esCompC");
  if (box && typeof pintarTusCompanias === "function") {
    const ir = () => { if (!box.dataset.hecho) { box.dataset.hecho = "1"; box.classList.remove("pz-cargando"); pintarTusCompanias(box, 8); } };
    if ("IntersectionObserver" in window) { const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { io.disconnect(); ir(); } }, { rootMargin: "300px" }); io.observe(carta); } else ir();
  }
}

SUB.resumen = (v) => {
  const pr = profile();
  if (pr.P.length < 2) {
    v.innerHTML = `<div class="page-head"><h1 class="h1">Tu ficha de cinéfilo</h1></div><div class="empty"><div class="h2">Aún no hay datos</div>Cuando tengas al menos un par de películas con nota verás aquí cómo puntúas, tus géneros, directores, países y más.<br><a class="btn btn-primary rw" href="#/anadir">Añadir una película</a></div>`;
    return;
  }
  fichaCinefilo(v, pr);
};
