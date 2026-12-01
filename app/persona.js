// Filora · Página de persona: tres propuestas para elegir (#/persona?…&v=a | b | c). Comparte el ámbito global.
// A · Cartel (cabecera de cine y barra lateral)  B · Dossier (compacta, con pestañas y tabla)  C · Retrospectiva (editorial, línea de tiempo)

function selectorPersona(v) {
  const base = location.hash.replace(/([?&])v=[abc]?(&|$)/, "$1").replace(/[?&]$/, "");
  const con = (k) => base + (base.includes("?") ? "&" : "?") + "v=" + k;
  return `<nav class="ini-elige" aria-label="Elegir diseño"><span>Diseño de persona:</span>${[["a", "A · Cartel"], ["b", "B · Dossier"], ["c", "C · Retrospectiva"], ["", "Actual"]].map(([k, l]) => `<a class="chip ${k === v ? "on" : ""}" href="${con(k)}">${l}</a>`).join("")}</nav>`;
}

// ---- datos (comunes a las tres)
async function datosPersona(q) {
  const ent = ((await wdApi({ action: "wbgetentities", ids: q, props: "labels|descriptions|claims|sitelinks", languages: "es|en", sitefilter: "eswiki|enwiki" })).entities || {})[q];
  if (!ent) return null;
  const lab = (e) => (e && e.labels && (e.labels.es || e.labels.en || {}).value) || "";
  const cv = (p) => ((ent.claims || {})[p] || []).filter((c) => c.rank !== "deprecated").map((c) => c.mainsnak.datavalue && c.mainsnak.datavalue.value).filter(Boolean);
  const refs = [...new Set([...cv("P27"), ...cv("P106"), ...cv("P19"), ...cv("P20")].map((x) => x.id))].slice(0, 40);
  const labs = refs.length ? (await wdApi({ action: "wbgetentities", ids: refs.join("|"), props: "labels", languages: "es|en" })).entities || {} : {};
  const P = { q, nombre: lab(ent), imdb: cv("P345")[0] || null, desc: (ent.descriptions && (ent.descriptions.es || ent.descriptions.en || {}).value) || "" };
  let foto = cv("P18")[0];
  const imdbFoto = !foto && P.imdb && typeof buscarWeb === "function" ? await buscarWeb(P.imdb).then((r) => (r.personas[0] || {}).foto).catch(() => null) : null;
  P.foto = imdbFoto ? (w) => imdbFoto.replace("UX240", `UX${w}`) : foto ? (w) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(foto)}?width=${w}` : null;
  const tn = (cv("P569")[0] || {}).time, tm = (cv("P570")[0] || {}).time;
  const lugar = (p) => lab(labs[(cv(p)[0] || {}).id]);
  P.nace = tn ? { f: fechaWD(tn), a: (partesFecha(tn) || {}).a, l: lugar("P19") } : null;
  P.muere = tm ? { f: fechaWD(tm), a: (partesFecha(tm) || {}).a, l: lugar("P20") } : null;
  P.edad = edad(tn, tm);
  P.oficios = [...new Set(cv("P106").map((x) => lab(labs[x.id])).filter(Boolean))].slice(0, 4);
  P.paises = [...new Set(cv("P27").map((x) => lab(labs[x.id])).filter(Boolean))].slice(0, 2);
  P.titEs = ent.sitelinks && ent.sitelinks.eswiki && ent.sitelinks.eswiki.title;
  P.iniciales = P.nombre.split(" ").map((x) => x[0]).slice(0, 2).join("");
  return P;
}
async function premiosPersona(q) {
  const filas = await sparqlWD(`SELECT ?premio ?premioLabel ?fecha ?tipo ?obraLabel WHERE {
    { wd:${q} p:P166 ?s . ?s ps:P166 ?premio . BIND("g" AS ?tipo) } UNION { wd:${q} p:P1411 ?s . ?s ps:P1411 ?premio . BIND("n" AS ?tipo) }
    OPTIONAL { ?s pq:P585 ?fecha } OPTIONAL { ?s pq:P1686 ?obra }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en". } }`);
  const lista = [], visto = new Set();
  let g = 0, n = 0;
  for (const b of filas) {
    const nom = b.premioLabel.value;
    if (/^Q\d+$/.test(nom)) continue;
    const a = b.fecha ? +b.fecha.value.slice(0, 4) : null, k = `${nom}|${a}|${b.tipo.value}`;
    if (visto.has(k)) continue;
    visto.add(k);
    if (b.tipo.value === "g") g++; else n++;
    const fam = FAMILIAS.find(([, , rx]) => rx.test(nom.toLowerCase()));
    if (fam) lista.push({ f: fam[0], n: nom, obra: b.obraLabel ? b.obraLabel.value : "", a, g: b.tipo.value === "g" });
  }
  lista.sort((x, y) => (y.a || 0) - (x.a || 0));
  return { lista, ganados: g, nominaciones: n + g };
}
// por familia: [{f, nombre, g: ganados, n: candidaturas}]
const familiasPremios = (lista) => FAMILIAS.map(([f, nombre]) => { const L = lista.filter((x) => x.f === f); return L.length ? { f, nombre, g: L.filter((x) => x.g).length, n: L.length } : null; }).filter(Boolean)
  .sort((a, b) => b.g - a.g || b.n - a.n);
// notas de IMDb de una lista de películas (troceadas en app/data/imdb/NN.json; una petición por trozo)
async function notasImdbLista(L) {
  const trozos = new Map();
  for (const x of L) if (/^tt\d+$/.test(x.i || "")) trozos.set(x.i.slice(-2), [...(trozos.get(x.i.slice(-2)) || []), x]);
  await Promise.all([...trozos].map(async ([t, X]) => { try { const r = await fetch(`${WEB_FILORA()}/data/imdb/${t}.json`); if (!r.ok) return; const d = await r.json(); for (const x of X) if (d[x.i]) x.imdb = d[x.i]; } catch (e) { /* sin notas */ } }));
}

// ---- piezas comunes
const cartelP = (x) => `<div class="ph" data-fq="${x.q}"><b>${esc(x.t)}</b><span>${x.anio || ""}</span></div>`;
const notaDe = (x) => (x.m && x.m.nota != null ? scoreBadge(x.m.nota) : "");
const abrirX = (x) => (x.m ? `data-open="${x.m.id}"` : `onclick="location.hash='#/pelicula?q=${x.q}'"`);
const vidaTxt = (P) => [P.nace && `${P.muere ? "" : "Nace "}${P.nace.f}${P.nace.l ? ` en ${P.nace.l}` : ""}`, P.muere && `muere ${P.muere.f}${P.muere.l ? ` en ${P.muere.l}` : ""}`].filter(Boolean).join(" · ");
const enlacesP = (P) => `${P.titEs ? `<a class="ext" href="https://es.wikipedia.org/wiki/${encodeURIComponent(P.titEs)}" target="_blank" rel="noopener"><span class="logo" style="background:#4b4573">W</span>Wikipedia</a>` : ""}${P.imdb ? `<a class="ext" href="https://www.imdb.com/es-es/name/${P.imdb}/" target="_blank" rel="noopener">${logoWeb("IMDb")}IMDb</a>` : ""}<a class="ext" href="https://www.filmaffinity.com/es/search.php?stype=director&stext=${encodeURIComponent(P.nombre)}" target="_blank" rel="noopener">${logoWeb("FA")}FilmAffinity</a>`;
const fotoP = (P, w, cls = "") => (P.foto ? `<img class="${cls}" src="${P.foto(w)}" alt="${esc(P.nombre)}" referrerpolicy="no-referrer">` : `<div class="ph ${cls}"><b>${esc(P.iniciales)}</b></div>`);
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

// ================================================================ A · Cartel
const PERSONA_A = {
  esqueleto: (P) => `<div class="pa">
    <section class="pa-hero">${P.foto ? `<div class="pa-fondo" style="background-image:url('${P.foto(500)}')"></div>` : ""}
      <div class="pa-foto">${fotoP(P, 480)}</div>
      <div class="pa-datos">
        <div class="eyebrow">${esc(P.oficios.join(" · ") || "Cine")}</div>
        <h1 class="pa-nombre">${esc(P.nombre)}</h1>
        <div class="pa-vida">${esc(vidaTxt(P))}${P.edad != null && !P.muere ? ` · <b>${P.edad} años</b>` : P.edad != null ? ` · a los ${P.edad} años` : ""}${P.paises.length ? ` · ${esc(P.paises.join(" y "))}` : ""}</div>
        <div class="pa-cifras" id="psCifras"></div>
        <div class="links">${enlacesP(P)}</div>
      </div>
    </section>
    <section class="section" id="psConocido"></section>
    <div class="pa-cols">
      <div class="pa-main"><section><h3 class="pa-h">Biografía</h3><p class="pa-bio" id="psBio">${esc(P.desc)}</p></section>
        <section id="psTray"></section></div>
      <aside class="pa-lado"><section id="psTuya"></section><section id="psPremios"></section></aside>
    </div>
    <section class="section" id="psFilmoSec">${sectionHead("Filmografía")}<div id="psFilmo"><div class="cargando"><span class="bobina"></span>Cargando sus películas…</div></div></section></div>`,
  cifras: (c) => [[c.peliculas, "películas"], [c.ganados, "premios"], [c.nominaciones, "candidaturas"], [c.tuyas, "has visto"]].filter(([x]) => x != null).map(([x, l]) => `<div><b>${x}</b><span>${l}</span></div>`).join(""),
  conocido: (X) => `${sectionHead("Conocido por")}<div class="pa-top">${X.map((x, i) => `<div class="pa-tc" ${abrirX(x)}><span class="pa-tc-c">${cartelP(x)}<b class="pa-rank">${i + 1}</b>${notaDe(x)}</span><span class="pa-tc-t">${esc(x.t)}</span><span class="pa-tc-s">${x.anio || ""}${x.imdb ? ` · IMDb ${fmt1(x.imdb[0])}` : ""}</span></div>`).join("")}</div>`,
  tray: (L) => { const h = trayectoriaHTML(L); return h ? `<h3 class="pa-h">Trayectoria</h3>${h}<div class="ps-tray-ley"><span><i></i>Sus películas</span><span><i class="m"></i>Las que has visto</span></div>` : ""; },
  tuya: (T, P) => `<h3 class="pa-h">Tú y ${esc(P.nombre.split(" ")[0])}</h3>${T.vistas.length ? `<div class="pa-tu"><b>${T.vistas.length}</b> vistas${T.media != null ? ` · media <b>${fmt1(T.media)}</b>` : ""}</div>
      <ol class="pa-lista">${T.vistas.slice(0, 5).map((x) => `<li ${abrirX(x)}><span>${esc(x.t)}</span>${notaDe(x)}</li>`).join("")}</ol>` : `<p class="dim">Aún no has visto ninguna de sus películas.</p>`}
    ${T.faltan.length ? `<div class="pa-sub">Te faltan, por tu afinidad</div><ol class="pa-lista">${T.faltan.slice(0, 5).map((x) => `<li ${abrirX(x)}><span>${esc(x.t)} <i class="dim">${x.anio || ""}</i></span>${matchTag(x.pct, x.crit)}</li>`).join("")}</ol>` : ""}`,
  premios: (Pr) => { const F = familiasPremios(Pr.lista); return F.length ? `<h3 class="pa-h">Premios</h3><ul class="pa-premios">${F.map((g) => `<li class="${g.g ? "gana" : ""}"><span class="pi">${estatuilla(g.f)}</span><b>${g.nombre}</b><span>${g.g ? `${g.g} ${g.g === 1 ? "ganado" : "ganados"}` : ""}${g.g && g.n > g.g ? " · " : ""}${g.n > g.g ? `${g.n} ${g.n === 1 ? "candidatura" : "candidaturas"}` : ""}</span></li>`).join("")}</ul>` : ""; },
  filmo: (F) => { const dec = new Map(); for (const x of F) { const d = x.anio ? Math.floor(x.anio / 10) * 10 : 0; dec.set(d, [...(dec.get(d) || []), x]); }
    return [...dec].map(([d, X]) => `<div class="pa-dec"><div class="pa-dec-t">${d ? `${d}s` : "—"}<span>${X.length}</span></div><div class="pa-rej">${X.map((x) => `<div class="pa-fc ${x.m ? "vista" : ""}" ${abrirX(x)}><span class="pa-fc-c">${cartelP(x)}${notaDe(x)}</span><span class="pa-fc-t">${esc(x.t)}</span><span class="pa-fc-s">${x.anio || ""}</span></div>`).join("")}</div></div>`).join(""); },
};

// ================================================================ B · Dossier
const PERSONA_B = {
  esqueleto: (P) => `<div class="pb">
    <section class="pb-cab">
      <div class="pb-foto">${fotoP(P, 300)}</div>
      <div class="pb-id"><h1 class="pb-nombre">${esc(P.nombre)}</h1><div class="pb-ofi">${esc(P.oficios.join(" · "))}</div>
        <dl class="pb-dl">${P.nace ? `<div><dt>Nacimiento</dt><dd>${esc(P.nace.f)}${P.nace.l ? `<br><span class="dim">${esc(P.nace.l)}</span>` : ""}</dd></div>` : ""}
          ${P.muere ? `<div><dt>Fallecimiento</dt><dd>${esc(P.muere.f)}${P.edad != null ? `<br><span class="dim">a los ${P.edad} años</span>` : ""}</dd></div>` : P.edad != null ? `<div><dt>Edad</dt><dd>${P.edad} años</dd></div>` : ""}
          ${P.paises.length ? `<div><dt>Nacionalidad</dt><dd>${esc(P.paises.join(" y "))}</dd></div>` : ""}</dl>
        <div class="links">${enlacesP(P)}</div></div>
      <div class="pb-kpis" id="psCifras"></div>
    </section>
    <nav class="pb-tabs" id="pbTabs">${[["resumen", "Resumen"], ["filmo", "Filmografía"], ["premios", "Premios"], ["bio", "Biografía"]].map(([k, l], i) => `<button class="${i ? "" : "on"}" data-pbt="${k}">${l}</button>`).join("")}</nav>
    <div class="pb-panel" data-pbp="resumen"><div class="pb-res"><div><section id="psConocido"></section><section id="psTray"></section></div><aside id="psTuya"></aside></div></div>
    <div class="pb-panel" data-pbp="filmo" hidden><div id="psFilmo"><div class="cargando"><span class="bobina"></span>Cargando sus películas…</div></div></div>
    <div class="pb-panel" data-pbp="premios" hidden><div id="psPremios"><p class="dim">Buscando sus premios…</p></div></div>
    <div class="pb-panel" data-pbp="bio" hidden><p class="pb-bio" id="psBio">${esc(P.desc)}</p></div></div>`,
  tras: () => $$("[data-pbt]").forEach((b) => (b.onclick = () => { $$("[data-pbt]").forEach((x) => x.classList.toggle("on", x === b)); $$("[data-pbp]").forEach((p) => (p.hidden = p.dataset.pbp !== b.dataset.pbt)); })),
  cifras: (c) => [[c.peliculas, "películas"], [c.ganados, "premios"], [c.nominaciones, "candidaturas"], [c.tuyas, "vistas"], [c.media, "tu media"]].filter(([x]) => x != null).map(([x, l]) => `<div><b>${x}</b><span>${l}</span></div>`).join(""),
  conocido: (X) => `<h3 class="pb-h">Conocido por</h3><div class="pb-top">${X.map((x) => `<div class="pb-tc" ${abrirX(x)}><span class="pb-tc-c">${cartelP(x)}${notaDe(x)}</span><span class="pb-tc-t">${esc(x.t)}</span><span class="pb-tc-s">${x.anio || ""}</span></div>`).join("")}</div>`,
  tray: (L) => { const h = trayectoriaHTML(L); return h ? `<h3 class="pb-h">Películas por año</h3>${h}` : ""; },
  tuya: (T) => `<h3 class="pb-h">Tu historial</h3>${T.vistas.length ? `<table class="pb-mini">${T.vistas.slice(0, 8).map((x) => `<tr ${abrirX(x)}><td>${x.anio || ""}</td><td>${esc(x.t)}</td><td>${notaDe(x)}</td></tr>`).join("")}</table>` : `<p class="dim">Ninguna vista todavía.</p>`}
    ${T.faltan.length ? `<h3 class="pb-h">Siguientes para ti</h3><table class="pb-mini">${T.faltan.slice(0, 6).map((x) => `<tr ${abrirX(x)}><td>${x.anio || ""}</td><td>${esc(x.t)}</td><td>${matchTag(x.pct, x.crit)}</td></tr>`).join("")}</table>` : ""}`,
  premios: (Pr) => { const F = familiasPremios(Pr.lista); if (!F.length) return `<p class="dim">Sin premios registrados en Wikidata.</p>`;
    return `<div class="pb-pfam">${F.map((g) => `<div class="${g.g ? "gana" : ""}"><span class="pi">${estatuilla(g.f)}</span><b>${g.g}</b><span>${g.nombre}<br><small>${g.n} ${g.n === 1 ? "candidatura" : "candidaturas"}</small></span></div>`).join("")}</div>
      <table class="pb-tabla"><thead><tr><th>Año</th><th>Premio</th><th>Por</th><th></th></tr></thead><tbody>${Pr.lista.map((x) => `<tr class="${x.g ? "gana" : ""}"><td>${x.a || ""}</td><td>${esc(x.n)}</td><td>${esc(x.obra)}</td><td>${x.g ? "Ganado" : "Candidatura"}</td></tr>`).join("")}</tbody></table>`; },
  filmo: (F) => `<table class="pb-tabla pb-filmo"><thead><tr><th>Año</th><th></th><th>Título</th><th>Como</th><th>IMDb</th><th>Tú</th></tr></thead><tbody>${F.map((x) => `<tr class="${x.m ? "vista" : ""}" ${abrirX(x)}>
      <td>${x.anio || ""}</td><td><span class="pb-mc">${cartelP(x)}</span></td><td><b>${esc(x.t)}</b></td><td class="dim">${[...x.roles].join(", ")}</td><td>${x.imdb ? fmt1(x.imdb[0]) : ""}</td><td>${x.m ? notaDe(x) : x.pct != null ? matchTag(x.pct, x.crit) : ""}</td></tr>`).join("")}</tbody></table>`,
};

// ================================================================ C · Retrospectiva
const PERSONA_C = {
  esqueleto: (P) => `<div class="pc">
    <section class="pc-cab">
      <div class="pc-txt"><div class="pc-ofi">${esc(P.oficios.join(" · "))}</div>
        <h1 class="pc-nombre">${esc(P.nombre)}</h1>
        <div class="pc-anios">${P.nace ? P.nace.a || "" : ""}${P.muere ? ` – ${P.muere.a}` : P.nace ? " –" : ""}</div>
        <div class="pc-vida">${esc(vidaTxt(P))}${P.paises.length ? ` · ${esc(P.paises.join(" y "))}` : ""}</div>
        <div class="pc-cifras" id="psCifras"></div>
      </div>
      <div class="pc-foto">${fotoP(P, 640)}</div>
    </section>
    <section class="pc-intro"><p class="pc-bio" id="psBio">${esc(P.desc)}</p><div class="links">${enlacesP(P)}</div></section>
    <section class="pc-sec" id="psConocido"></section>
    <section class="pc-sec" id="psPremios"></section>
    <div class="pc-dos"><section class="pc-sec" id="psTuya"></section><section class="pc-sec" id="psTray"></section></div>
    <section class="pc-sec"><div class="pc-h"><h2>Filmografía completa</h2></div><div id="psFilmo"><div class="cargando"><span class="bobina"></span>Cargando sus películas…</div></div></section></div>`,
  cifras: (c) => [[c.peliculas, "películas"], [c.ganados, "premios"], [c.tuyas, "vistas por ti"]].filter(([x]) => x != null).map(([x, l]) => `<span><b>${x}</b> ${l}</span>`).join(""),
  // la carrera en una línea: sus películas más conocidas en orden, con el año
  conocido: (X, L) => { const T = [...L].filter((x) => x.anio).sort((a, b) => b.sl - a.sl).slice(0, 12).sort((a, b) => a.anio - b.anio);
    return `<div class="pc-h"><h2>La carrera, película a película</h2></div><div class="pc-linea">${T.map((x) => `<div class="pc-hito ${x.m ? "vista" : ""}" ${abrirX(x)}><span class="pc-hito-a">${x.anio}</span><span class="pc-hito-c">${cartelP(x)}${notaDe(x)}</span><span class="pc-hito-t">${esc(x.t)}</span></div>`).join("")}</div>`; },
  premios: (Pr) => { const F = familiasPremios(Pr.lista); return F.length ? `<div class="pc-h"><h2>Palmarés</h2></div><div class="pc-palm">${F.map((g) => `<div class="${g.g ? "gana" : ""}"><b>${g.g || g.n}</b><span>${g.g ? (g.g === 1 ? `${g.nombre}` : g.nombre) : `candidaturas al ${g.nombre}`}</span>${g.g && g.n > g.g ? `<small>de ${g.n} candidaturas</small>` : ""}</div>`).join("")}</div>` : ""; },
  tuya: (T, P) => `<div class="pc-h"><h2>Tú y su cine</h2></div>${T.vistas.length ? `<p class="pc-frase">Has visto <b>${T.vistas.length}</b> de sus películas${T.media != null ? ` y les das de media un <b>${fmt1(T.media)}</b>` : ""}.${T.mejor ? ` Tu favorita: <b>${esc(T.mejor.t)}</b>.` : ""}</p>` : `<p class="pc-frase">Todavía no has visto nada de ${esc(P.nombre)}.</p>`}
    ${T.faltan.length ? `<p class="pc-frase">Por dónde seguir: ${T.faltan.slice(0, 3).map((x) => `<a ${abrirX(x)} href="javascript:void 0"><b>${esc(x.t)}</b></a> (${x.pct} %)`).join(", ")}.</p>` : ""}`,
  tray: (L) => { const h = trayectoriaHTML(L); return h ? `<div class="pc-h"><h2>Ritmo de trabajo</h2></div>${h}` : ""; },
  filmo: (F) => { const dec = new Map(); for (const x of F) { const d = x.anio ? Math.floor(x.anio / 10) * 10 : 0; dec.set(d, [...(dec.get(d) || []), x]); }
    return `<div class="pc-cols">${[...dec].map(([d, X]) => `<div class="pc-dec"><h4>${d ? `Años ${String(d).slice(2)}` : "Sin fecha"}</h4><ul>${X.map((x) => `<li class="${x.m ? "vista" : ""}" ${abrirX(x)}><span class="pc-a">${x.anio || ""}</span><span class="pc-t">${esc(x.t)}${x.roles.has("Dirección") || x.roles.size !== 1 ? "" : ` <i>(${[...x.roles][0].toLowerCase()})</i>`}</span>${x.m && x.m.nota != null ? `<span class="pc-n">${fmt1(x.m.nota)}</span>` : ""}</li>`).join("")}</ul></div>`).join("")}</div>`; },
};

// ================================================================ montaje común
async function personaPropuesta(v, q, dis, yo) {
  const LAY = { a: PERSONA_A, b: PERSONA_B, c: PERSONA_C }[dis];
  let P;
  try { P = await datosPersona(q); } catch (e) { /* */ }
  if (location.hash !== yo) return;
  if (!P) { v.innerHTML = `<div class="empty"><div class="h2">No se ha podido cargar</div>Comprueba tu conexión.</div>`; return; }
  v.innerHTML = selectorPersona(dis) + LAY.esqueleto(P);
  if (LAY.tras) LAY.tras();
  const cif = {};
  const pintaCif = () => { const c = $("#psCifras"); if (c) c.innerHTML = LAY.cifras(cif); };
  const pon = (id, html) => { const el = $(id); if (el) el.innerHTML = html; };
  if (P.titEs) wmFetch(`https://es.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(P.titEs)}`).then((r) => r.json()).then((d) => { if (d.extract && location.hash === yo) pon("#psBio", esc(d.extract)); }).catch(() => {});
  premiosPersona(q).then((Pr) => { if (location.hash !== yo) return; cif.ganados = Pr.ganados; cif.nominaciones = Pr.nominaciones; pintaCif(); pon("#psPremios", LAY.premios(Pr)); }).catch(() => pon("#psPremios", ""));
  let L;
  try { L = (await filmografiaRapida(q)).map((x) => ({ ...x, roles: new Set(x.roles) })); } catch (e) { pon("#psFilmo", `<div class="empty">No se ha podido cargar la filmografía.</div>`); return; }
  if (location.hash !== yo) return;
  const mia = indiceColeccion();
  for (const x of L) x.m = mia(x.i, x.t);
  // si dirige (4 o más), su cine como director va primero; los documentales donde sale como sí mismo, en «Todo»
  const director = L.filter((x) => x.roles.has("Dirección")).length >= 4;
  const suyas = director ? L.filter((x) => x.roles.has("Dirección")) : L;
  if (S.persona_.q !== q) S.persona_ = { q, rol: director ? "Dirección" : "" };
  const pinta = () => {
    const vistas = L.filter((x) => x.m).sort((a, b) => (b.m.nota ?? -1) - (a.m.nota ?? -1));
    const notas = vistas.map((x) => x.m.nota).filter((n) => n != null);
    // las que te faltan, por tu afinidad (como director: su cine y lo que opina IMDb)
    const hoy = new Date().getFullYear();
    for (const x of L) if (!x.m && x.anio && x.anio <= hoy) { const m = predict({ titulo: x.t, anio: x.anio, director: x.roles.has("Dirección") ? P.nombre : "", imdbNota: x.imdb }); x.pct = m.pct; x.crit = m.critica; }
    const faltan = L.filter((x) => x.pct != null && (x.roles.has("Dirección") || x.sl >= 20)).sort((a, b) => b.pct - a.pct);
    const T = { vistas, media: notas.length ? mean(notas) : null, mejor: vistas[0], faltan };
    Object.assign(cif, { peliculas: L.length, tuyas: vistas.length, media: notas.length ? fmt1(mean(notas)) : null }); pintaCif();
    const conocido = [...suyas].sort((a, b) => b.sl - a.sl).slice(0, 6);
    pon("#psConocido", conocido.length ? LAY.conocido(conocido, suyas) : "");
    pon("#psTray", LAY.tray(L));
    pon("#psTuya", LAY.tuya(T, P));
    // filmografía con filtro por papel (dirección, reparto, guion)
    const roles = ["Dirección", "Reparto", "Guion"].filter((r) => L.some((x) => x.roles.has(r)));
    const filmo = () => {
      const R = roles.includes(S.persona_.rol) ? S.persona_.rol : "";
      pon("#psFilmo", `${roles.length > 1 ? `<div class="chips ps-roles"><button class="chip ${!R ? "on" : ""}" data-psrol="">Todo · ${L.length}</button>${roles.map((r) => `<button class="chip ${R === r ? "on" : ""}" data-psrol="${r}">${r} · ${L.filter((x) => x.roles.has(r)).length}</button>`).join("")}</div>` : ""}${LAY.filmo(L.filter((x) => !R || x.roles.has(R)))}`);
      $$("[data-psrol]").forEach((b) => (b.onclick = () => { S.persona_.rol = b.dataset.psrol; filmo(); rellenar(); }));
    };
    filmo();
  };
  pinta();
  // después, sin hacer esperar: notas de IMDb (mejoran el % de las que te faltan) y carteles
  const cart = {};
  const rellenar = () => document.querySelectorAll("#view [data-fq]").forEach((ph) => { const u = cart[ph.dataset.fq]; if (u) ph.outerHTML = `<img src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.outerHTML=this.dataset.ph" data-ph="${esc(ph.outerHTML)}">`; });
  await notasImdbLista(L.filter((x) => x.roles.has("Dirección") || x.sl >= 20).slice(0, 80));
  if (location.hash !== yo) return;
  pinta();
  const lote = await cartelesWiki([...L].sort((a, b) => b.sl - a.sl).map((x) => x.w).filter(Boolean).slice(0, 300)).catch(() => ({}));
  for (const x of L) if (x.w && lote[x.w]) cart[x.q] = lote[x.w];
  if (location.hash !== yo) return;
  rellenar();
  if (typeof posterWeb === "function") {
    const faltan = [...L].sort((a, b) => b.sl - a.sl).filter((x) => !cart[x.q] && x.i).slice(0, 40);
    for (let i = 0; i < faltan.length; i += 8) {
      await Promise.all(faltan.slice(i, i + 8).map(async (x) => { const r = await posterWeb({ ids: { imdb: x.i } }).catch(() => ({})); if (r.poster) cart[x.q] = r.poster; }));
      if (location.hash !== yo) return;
      rellenar();
    }
  }
}
