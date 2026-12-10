// ---------------------------------------------------------------- Compañías · 3 propuestas para el directorio (dic-2026, el usuario quiere verlas y elegir)
// #/companias?v=a|b|c|actual · A «Tus compañías» · B «Escaparate» · C «Quién es dueño de qué» · «La de ahora» = el directorio de antes
const COMP_DIR_ACTUAL = VIEWS.companias;

// ---------- piezas comunes
const CD_NOMBRE = new Map(COMP_GRUPOS.flatMap((g) => g[3].map(([q, n]) => [q, n])));
const CD_GRUPO = new Map(COMP_GRUPOS.flatMap((g) => g[3].map(([q]) => [q, g[0]])));
// año de fundación cuando Wikidata no responde (los más conocidos)
const CD_FUND = { Q168383: 1912, Q159846: 1912, Q126399: 1923, Q191224: 1923, Q186941: 1918, Q434841: 1935, Q179200: 1924, Q219400: 1919, Q267282: 1928, Q17076072: 1997,
  Q127552: 1986, Q367466: 1993, Q242446: 1971, Q192557: 1994, Q500088: 2004, Q79202: 1967, Q621364: 2000, Q457893: 1981, Q16984664: 2000, Q28252: 2001, Q622848: 1987,
  Q16248298: 2012, Q30603559: 2017, Q649649: 2002, Q953040: 1994, Q1320443: 1992, Q465449: 1979, Q16242963: 2011, Q632323: 1991, Q891732: 1978,
  Q907311: 1997, Q23633: 1972, Q1630304: 2007, Q693730: 2007, Q1324070: 1985, Q2450848: 1988, Q913462: 1895, Q1544011: 1896, Q2060840: 1983, Q301092: 1972, Q191158: 1992, Q1891982: 1906, Q1375196: 1999 };
const cdFund = (q, D) => ((D || {})[q] || {}).fund || CD_FUND[q] || null;
const cdIni = (n) => esc(String(n).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join(""));
function cdLogo(q, n, D, cls = "") {
  const d = (D || {})[q] || {};
  return `<span class="cpd-logo ${cls}">${d.logo ? `<img src="${esc(fotoCommons(d.logo, 300))}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.outerHTML='<b>${cdIni(n)}</b>'">` : `<b>${cdIni(n)}</b>`}</span>`;
}
// lo tuyo de una compañía del directorio: por su Q o por el nombre (Wikidata tiene a veces dos «Warner Bros.»)
function cdTuya(q, n, T) {
  if (!T) return null;
  return T.todas.find((x) => x.q === q) || T.todas.find((x) => x.nombre && mismaEmpresa(x.nombre, n)) || null;
}
const cdPelis = (x, k = 5) => (x ? [...x.P].filter((p) => p.nota != null).sort((a, b) => b.nota - a.nota).slice(0, k) : []);
const cdPl = (n) => `${fmtInt(n)} ${n === 1 ? "película" : "películas"}`;
const cdBuscaHTML = (st) => `<div class="cpd-busca"><span>${icon("search")}</span><input id="cpBusca" class="input" type="search" placeholder="Buscar cualquier compañía (A24, Pathé, Bteam…)" autocomplete="off" value="${esc(st.q || "")}"><div id="cpRes" class="cpd-res"></div></div>`;
// el buscador de Wikidata (igual en las tres)
function cdBuscador(v, st) {
  let tm = null;
  v.oninput = (e) => {
    if (e.target.id !== "cpBusca") return;
    st.q = e.target.value;
    clearTimeout(tm);
    tm = setTimeout(async () => {
      const box = $("#cpRes", v), t = (st.q || "").trim();
      if (!box) return;
      if (t.length < 2) { box.innerHTML = ""; return; }
      const s = await wdApi({ action: "wbsearchentities", search: t, language: "es", uselang: "es", type: "item", limit: "12" }).catch(() => ({}));
      if ((st.q || "").trim() !== t) return;
      const L = (s.search || []).filter((x) => !/^(Wikimedia|página de desambiguación)/i.test(x.description || ""));
      const emp = L.filter((x) => /compa[ñn][ií]a|empresa|estudio|productora|distribuidora|company|studio|film|cine|televisi|television|broadcaster|streaming|distribut|media/i.test(x.description || ""));
      box.innerHTML = (emp.length ? emp : L).slice(0, 8).map((x) => `<a href="#/compania?q=${x.id}"><b>${esc(x.label || x.id)}</b><small>${esc(x.description || "")}</small></a>`).join("") || `<p class="dim">Nada con ese nombre.</p>`;
    }, 350);
  };
}
// logotipos de las compañías de tu colección que no están en el directorio (60 días)
async function cdLogos(qs) {
  const c = cacheLeer("cdlogos1", 60) || {}, faltan = qs.filter((q) => !(q in c)).slice(0, 60);
  if (faltan.length) {
    const r = await sparqlRapido(`SELECT ?c (SAMPLE(?l) AS ?logo) (MIN(?f) AS ?fund) WHERE { VALUES ?c { ${faltan.map((x) => "wd:" + x).join(" ")} } OPTIONAL { ?c wdt:P154 ?l } OPTIONAL { ?c wdt:P571 ?f } } GROUP BY ?c`).catch(() => null);
    if (r) { for (const q of faltan) c[q] = {}; for (const b of r) c[qDe(b.c.value)] = { logo: b.logo ? decodeURIComponent(b.logo.value.split("/").pop()) : null, fund: b.fund ? anioWD(b.fund.value) : null }; cacheGuardar("cdlogos1", c); }
  }
  return c;
}
// carga lo de siempre (logotipos del directorio y tus compañías) y repinta al llegar cada cosa
function cdCargar(v, pintar) {
  const h0 = location.hash, aqui = () => location.hash === h0 && v.isConnected;
  const M = { D: null, T: null, L: {} };
  const repintar = () => {
    if (!aqui()) return;
    const y = scrollY, foco = document.activeElement && document.activeElement.id === "cpBusca";
    pintar(M);
    scrollTo({ top: y });
    if (foco) { const i = $("#cpBusca", v); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
  };
  repintar();
  datosDirectorio().catch(() => ({})).then((d) => { M.D = d; repintar(); });
  (S.db.peliculas.length ? tusCompanias().catch(() => null) : Promise.resolve(null)).then(async (t) => {
    M.T = t || { todas: [], prod: [], dist: [], es: [], conIcaa: 0, total: 0 }; repintar();
    const qs = M.T.todas.slice(0, 24).map((x) => x.q).filter((q) => q && !CD_NOMBRE.has(q));
    if (qs.length) { M.L = await cdLogos(qs).catch(() => ({})); repintar(); }
  });
  return M;
}
const cdTodasD = (M) => ({ ...(M.L || {}), ...(M.D || {}) });
// tus compañías ordenadas y sin las que solo tienen una película
const cdTuyas = (T) => (T ? T.todas.filter((x) => x.n >= 2) : []);

// ================================================================ A · Tus compañías (lo tuyo primero)
function cdPropA(v, st) {
  cdCargar(v, (M) => {
    const T = M.T, D = cdTodasD(M), tuyas = cdTuyas(T);
    const mejor = tuyas.filter((x) => x.n >= 4 && x.media != null).sort((a, b) => b.media - a.media);
    const peor = [...mejor].reverse();
    const top = tuyas.slice(0, 6);
    const es = T ? T.es.slice(0, 8) : [], maxEsp = Math.max(1, ...es.map((x) => x.esp || 0));
    const g = st.g || "";
    const dir = COMP_GRUPOS.filter((x) => !g || x[0] === g);
    const frase = T && tuyas.length ? `Tus películas salen de <b>${fmtInt(T.todas.length)}</b> compañías. La que más ves es <b>${esc(tuyas[0].nombre)}</b> (${cdPl(tuyas[0].n)})${mejor[0] ? ` y la que mejor te trata, <b>${esc(mejor[0].nombre)}</b> (${fmt1(mejor[0].media)} de media)` : ""}.` : "Productoras, distribuidoras y plataformas: qué han hecho, cuántas has visto y cuáles te gustan más.";
    const fila = (x, i, extra) => `<li><span class="cpt-n">${i + 1}</span>${enlaceEmp(x.nombre, x.q)}<span class="cpt-c">${extra || cdPl(x.n)}</span>${x.media != null ? scoreBadge(x.media) : "<span></span>"}</li>`;
    v.innerHTML = `<div class="cpdir cd cd-a">
      <header class="cd-cab"><div><div class="es-k">Compañías</div><h1 class="h1">Quién hace lo que ves</h1><p class="cd-frase">${frase}</p></div>${cdBuscaHTML(st)}</header>
      ${T ? (top.length ? `<section class="cd-sec"><h2 class="cpd-h">Las tuyas</h2>
        <div class="cd-tops">${top.map((x, i) => `<a class="cd-top" href="#/compania?q=${x.q}"><i>${i + 1}</i>${cdLogo(x.q, x.nombre, D)}<span class="cd-top-t"><b>${esc(x.nombre)}</b><small>${cdPl(x.n)}${x.media != null ? ` · tu media <em style="color:${scoreColor(x.media)}">${fmt1(x.media)}</em>` : ""}</small><small>${x.p && x.d ? "Produce y distribuye" : x.d ? "Distribuye" : "Produce"}</small></span><span class="cd-top-p">${cdPelis(x, 4).map((p) => `<span class="cd-mini">${posterHTML(p)}</span>`).join("")}</span></a>`).join("")}</div></section>
      <div class="cd-tres">
        ${mejor.length ? `<section><h3 class="pz-h3">Las que mejor te tratan</h3><p class="cpt-pie">Tu media, con 4 películas o más</p><ol class="cpt-l">${mejor.slice(0, 6).map((x, i) => fila(x, i)).join("")}</ol></section>` : ""}
        ${peor.length > 6 ? `<section><h3 class="pz-h3">Las que menos</h3><p class="cpt-pie">Donde tus notas bajan</p><ol class="cpt-l">${peor.slice(0, 6).map((x, i) => fila(x, i)).join("")}</ol></section>` : ""}
        ${es.length ? `<section><h3 class="pz-h3">Quién te las trajo a España</h3><p class="cpt-pie">Distribuidora en España según el ICAA</p><div class="cd-es">${es.map((x) => `<a href="#/compania?n=${encodeURIComponent(x.nombre)}"><span>${esc(x.nombre)}</span><i><b style="width:${Math.max(3, (100 * (x.esp || 0)) / maxEsp)}%"></b></i><small>${cdPl(x.n)}${x.esp ? ` · ${fmtInt(x.esp)} espect.` : ""}</small></a>`).join("")}</div></section>` : ""}
      </div>` : `<p class="dim">${S.db.peliculas.length ? "Aún no hay datos de compañías de tus películas." : "Cuando tengas películas en tu colección, aquí verás qué compañías ves más."}</p>`) : `<div class="pz-cargando">Buscando las compañías de tus películas…</div>`}
      <section class="cd-sec"><div class="cd-dir-cab"><h2 class="cpd-h">Directorio</h2>
        <nav class="cd-chips"><a class="chip ${!g ? "on" : ""}" data-cdg="">Todas</a>${COMP_GRUPOS.map((x) => `<a class="chip ${g === x[0] ? "on" : ""}" data-cdg="${x[0]}">${esc(x[1])}</a>`).join("")}</nav></div>
        ${dir.map(([k, t, pie, L]) => `<div class="cd-grupo"><h3 class="pz-h3">${t}</h3><p class="cpd-pie">${pie}</p><div class="cd-logos">${L.map(([q, n]) => { const x = cdTuya(q, n, T); return `<a class="cd-lg" href="#/compania?q=${q}" title="${esc(n)}">${cdLogo(q, n, D)}<span><b>${esc(n)}</b><small>${cdFund(q, M.D) ? `Desde ${cdFund(q, M.D)}` : ""}${x ? ` · <em>${x.n}</em>` : ""}</small></span></a>`; }).join("")}</div></div>`).join("")}
      </section>
    </div>`;
  });
  v.onclick = (e) => { const b = e.target.closest("[data-cdg]"); if (b) { e.preventDefault(); st.g = b.dataset.cdg; render(); } };
}

// ================================================================ B · Escaparate (todas las compañías como fichas, con filtros)
const CD_ORDEN = { grupo: "Por grupos", vistas: "Las que más ves", media: "Tu media", antiguas: "Más antiguas", nuevas: "Más nuevas", az: "A–Z" };
function cdPropB(v, st) {
  cdCargar(v, (M) => {
    const T = M.T, D = cdTodasD(M), g = st.g || "", o = st.o || "grupo";
    let L = COMP_GRUPOS.flatMap(([k, , , Ls]) => Ls.map(([q, n]) => ({ q, n, k, fund: cdFund(q, M.D), x: cdTuya(q, n, T) })));
    if (g) L = L.filter((c) => c.k === g);
    if (st.vistas) L = L.filter((c) => c.x);
    const ord = { vistas: (a, b) => (b.x ? b.x.n : 0) - (a.x ? a.x.n : 0), media: (a, b) => ((b.x && b.x.media) || 0) - ((a.x && a.x.media) || 0), antiguas: (a, b) => (a.fund || 9999) - (b.fund || 9999), nuevas: (a, b) => (b.fund || 0) - (a.fund || 0), az: (a, b) => a.n.localeCompare(b.n, "es") }[o];
    if (ord) L = [...L].sort(ord);
    const maxN = Math.max(1, ...L.map((c) => (c.x ? c.x.n : 0)));
    const ficha = (c) => `<a class="cd-ficha${c.x ? "" : " sin"}" href="#/compania?q=${c.q}">${cdLogo(c.q, c.n, D)}
      <span class="cd-ficha-t"><b>${esc(c.n)}</b><small>${[c.fund ? `Desde ${c.fund}` : "", (COMP_GRUPOS.find((x) => x[0] === c.k) || [])[1]].filter(Boolean).join(" · ")}</small></span>
      ${c.x ? `<span class="cd-ficha-n"><b>${c.x.n}</b> vistas${c.x.media != null ? ` · media <em style="color:${scoreColor(c.x.media)}">${fmt1(c.x.media)}</em>` : ""}<i><u style="width:${Math.max(3, (100 * c.x.n) / maxN)}%"></u></i></span>
        <span class="cd-ficha-p">${cdPelis(c.x, 4).map((p) => `<span class="cd-mini">${posterHTML(p)}</span>`).join("")}</span>` : `<span class="cd-ficha-n dim">Ninguna vista</span>`}</a>`;
    const bloques = o === "grupo" && !g ? COMP_GRUPOS.map(([k, t, pie]) => { const Lk = L.filter((c) => c.k === k); return Lk.length ? `<h2 class="cpd-h cd-bh">${t}</h2><p class="cpd-pie">${pie}</p><div class="cd-fichas">${Lk.map(ficha).join("")}</div>` : ""; }).join("") : `<div class="cd-fichas">${L.map(ficha).join("")}</div>`;
    const lado = T ? `<aside class="cd-lado"><h3 class="pz-h3">Tus compañías</h3>${T.todas.length ? tusCompaniasHTML(T, 6) : `<p class="dim">Aún no hay datos.</p>`}</aside>` : `<aside class="cd-lado"><div class="pz-cargando">Buscando las compañías de tus películas…</div></aside>`;
    v.innerHTML = `<div class="cpdir cd cd-b">
      <div class="page-head"><div><h1 class="h1">Compañías</h1><p>${L.length} compañías del directorio${T && T.todas.length ? ` · de ${L.filter((c) => c.x).length} has visto algo` : ""}. Toca una para ver todas sus películas.</p></div></div>
      ${cdBuscaHTML(st)}
      <div class="cd-barra"><nav class="cd-chips"><a class="chip ${!g ? "on" : ""}" data-cdg="">Todas</a>${COMP_GRUPOS.map((x) => `<a class="chip ${g === x[0] ? "on" : ""}" data-cdg="${x[0]}">${esc(x[1])}</a>`).join("")}</nav>
        <label class="cd-sel">Orden <select id="cdOrden" class="input">${Object.entries(CD_ORDEN).map(([k, t]) => `<option value="${k}" ${k === o ? "selected" : ""}>${t}</option>`).join("")}</select></label>
        <label class="cd-chk"><input type="checkbox" id="cdVistas" ${st.vistas ? "checked" : ""}> Solo las que he visto</label></div>
      <div class="cd-b-g"><div>${bloques || `<p class="dim">Ninguna compañía con esos filtros.</p>`}</div>${lado}</div>
    </div>`;
  });
  v.onclick = (e) => { const b = e.target.closest("[data-cdg]"); if (b) { e.preventDefault(); st.g = b.dataset.cdg; render(); } };
  v.onchange = (e) => {
    if (e.target.id === "cdOrden") { st.o = e.target.value; render(); }
    if (e.target.id === "cdVistas") { st.vistas = e.target.checked; render(); }
  };
}

// ================================================================ C · Quién es dueño de qué (familias y un siglo de compañías)
// grupos empresariales a finales de 2026 (año = cuándo entró en la familia; sin año = la fundó el grupo)
const CD_FAMILIAS = [
  ["Disney", "The Walt Disney Company", "El grupo más grande: animación, superhéroes, Star Wars y, desde 2019, todo el cine de Fox.",
    [["Q191224", "Walt Disney Pictures"], ["Q127552", "Pixar", 2006], ["Q367466", "Marvel Studios", 2009], ["Q242446", "Lucasfilm", 2012], ["Q434841", "20th Century Studios", 2019], ["Q953040", "Searchlight Pictures", 2019], ["Q1630304", "Hulu", 2019], ["Q54958752", "Disney+"], ["Q1323594", "Walt Disney Studios Motion Pictures"]]],
  ["Warner", "Warner Bros. Discovery", "Warner, el catálogo de New Line (El señor de los anillos) y HBO.",
    [["Q126399", "Warner Bros."], ["Q79202", "New Line Cinema", 1996], ["Q622848", "Castle Rock", 1996], ["Q23633", "HBO"]]],
  ["Universal", "NBCUniversal (Comcast)", "Universal y sus sellos: Focus para el cine de autor y DreamWorks Animation desde 2016.",
    [["Q168383", "Universal Pictures"], ["Q649649", "Focus Features"], ["Q500088", "DreamWorks Animation", 2016], ["Q2060840", "Working Title"]]],
  ["Sony", "Sony Group", "Sony compró Columbia en 1989; Sony Pictures Classics es su sello de autor.",
    [["Q186941", "Columbia Pictures", 1989], ["Q1320443", "Sony Pictures Classics"], ["Q40266137", "Sony Pictures Releasing"]]],
  ["Amazon", "Amazon", "Con la compra de MGM en 2022 se quedó también con United Artists y Orion.",
    [["Q4740868", "Amazon MGM Studios"], ["Q179200", "Metro-Goldwyn-Mayer", 2022], ["Q219400", "United Artists", 2022], ["Q891732", "Orion Pictures", 2022], ["Q4740856", "Prime Video"]]],
  ["Paramount", "Paramount Skydance", "Paramount, unida a Skydance en 2025; tiene además casi la mitad de Miramax.",
    [["Q159846", "Paramount Pictures"], ["Q465449", "Miramax (49 %)", 2020]]],
  ["Lionsgate", "Lionsgate", "Los juegos del hambre y Crepúsculo, de Summit, que compró en 2012.",
    [["Q17076072", "Lionsgate"], ["Q632323", "Summit Entertainment", 2012]]],
  ["Europa", "Las televisiones de Europa", "En Europa el cine lo pagan en buena parte las televisiones, públicas y privadas.",
    [["Q2450848", "StudioCanal (Canal+)"], ["Q5448886", "Film4 (Channel 4)"], ["Q971446", "BBC Film (BBC)"], ["Q3929491", "Rai Cinema (RAI)"], ["Q3304113", "Medusa Film (Mediaset)"], ["Q2864822", "Arte France Cinéma (Arte)"]]],
  ["España", "Las televisiones en España", "La ley obliga a las televisiones a invertir en cine español: por eso están detrás de casi todo lo grande.",
    [["Q5696776", "Atresmedia Cine (Atresmedia)"], ["Q5641909", "Telecinco Cinema (Mediaset España)"], ["Q54829", "RTVE"], ["Q2429494", "Televisió de Catalunya"], ["Q16928132", "Movistar Plus+ (Telefónica)"]]],
  ["Independientes", "Sin un gran grupo detrás", "Independientes que compiten con los grandes en premios y taquilla.",
    [["Q16248298", "A24"], ["Q30603559", "Neon"], ["Q16242963", "Annapurna Pictures"], ["Q16984664", "Blumhouse"], ["Q28252", "Plan B"], ["Q621364", "Legendary Pictures"], ["Q457893", "Amblin Entertainment"], ["Q907311", "Netflix"]]],
];
function cdPropC(v, st) {
  cdCargar(v, (M) => {
    const T = M.T, D = cdTodasD(M);
    const fams = CD_FAMILIAS.map(([k, n, pie, L]) => {
      const hijos = L.map(([q, nom, an]) => ({ q, nom, an, x: cdTuya(q, nom.replace(/ \(.*\)$/, ""), T), fund: cdFund(q, M.D) }));
      const P = new Set(hijos.flatMap((h) => (h.x ? [...h.x.P] : [])));
      const notas = [...P].map((p) => p.nota).filter((x) => x != null);
      return { k, n, pie, hijos, nP: P.size, media: notas.length ? mean(notas) : null };
    });
    const orden = T ? [...fams].sort((a, b) => b.nP - a.nP) : fams;
    const totalP = T ? T.total : 0;
    // un siglo de compañías: cada una en su año de fundación
    const linea = COMP_GRUPOS.flatMap((g) => g[3]).map(([q, n]) => ({ q, n, f: cdFund(q, M.D), x: cdTuya(q, n, T) })).filter((c) => c.f && c.f >= 1890).sort((a, b) => a.f - b.f);
    const a0 = 1890, a1 = new Date().getFullYear() + 2, X = (a) => (100 * (a - a0)) / (a1 - a0);
    const carriles = [];
    for (const c of linea) { let i = carriles.findIndex((u) => X(c.f) - u > 9.5); if (i < 0) { i = carriles.length; carriles.push(-99); } carriles[i] = X(c.f); c.r = i; }
    const filasL = Math.max(1, carriles.length);
    v.innerHTML = `<div class="cpdir cd cd-c">
      <header class="cd-cab"><div><div class="es-k">Compañías</div><h1 class="h1">Quién es dueño de qué</h1><p class="cd-frase">Detrás de cada logotipo hay un grupo. ${T && orden[0] && orden[0].nP ? `El que más ves es <b>${esc(orden[0].k)}</b>: ${cdPl(orden[0].nP)}${totalP ? `, el ${Math.round((100 * orden[0].nP) / totalP)} % de tu colección` : ""}.` : ""}</p></div>${cdBuscaHTML(st)}</header>
      ${T && fams.some((f) => f.nP) ? `<div class="cd-reparto" aria-label="Tus películas por grupo">${orden.filter((f) => f.nP).map((f, i) => `<a href="#cdf-${f.k}" data-cdfam="${f.k}" style="flex:${f.nP};--c:hsl(${(i * 47 + 250) % 360} 50% 50%)" data-tip="${esc(f.n)}: ${cdPl(f.nP)}"><b>${esc(f.k)}</b><span>${f.nP}</span></a>`).join("")}</div>` : ""}
      <div class="cd-fams">${orden.map((f) => `<section class="cd-fam" id="cdf-${f.k}"><header><h2>${esc(f.k)}</h2><span>${esc(f.n)}</span>${f.nP ? `<em>${cdPl(f.nP)}${f.media != null ? ` · media <b style="color:${scoreColor(f.media)}">${fmt1(f.media)}</b>` : ""}</em>` : ""}</header><p>${f.pie}</p>
        <div class="cd-hijos">${f.hijos.map((h) => `<a class="cd-hijo${h.x ? "" : " sin"}" href="#/compania?q=${h.q}">${cdLogo(h.q, h.nom, D)}<span><b>${esc(h.nom)}</b><small>${[h.an ? `en el grupo desde ${h.an}` : h.fund ? `desde ${h.fund}` : "", h.x ? `has visto ${h.x.n}` : ""].filter(Boolean).join(" · ")}</small></span></a>`).join("")}</div></section>`).join("")}</div>
      <section class="cd-sec"><h2 class="cpd-h">Un siglo de compañías</h2><p class="cpd-pie">Cada una en el año en que se fundó. En verde, las que has visto.</p>
        <div class="cd-linea-w"><div class="cd-linea" style="--filas:${filasL}">${[1900, 1920, 1940, 1960, 1980, 2000, 2020].map((a) => `<span class="cd-dec" style="left:${X(a)}%">${a}</span>`).join("")}
          ${linea.map((c) => `<a class="cd-hito${c.x ? " vista" : ""}" href="#/compania?q=${c.q}" style="left:${X(c.f).toFixed(2)}%;--r:${c.r}" data-tip="${esc(c.n)} · ${c.f}${c.x ? ` · has visto ${c.x.n}` : ""}"><b>${esc(c.n)}</b><small>${c.f}</small></a>`).join("")}</div></div></section>
      ${T && T.todas.length ? `<section class="cd-sec"><h2 class="cpd-h">Tus compañías</h2>${tusCompaniasHTML(T, 6)}</section>` : ""}
    </div>`;
  });
  v.onclick = (e) => {
    const b = e.target.closest("[data-cdfam]");
    if (b) { e.preventDefault(); const el = document.getElementById("cdf-" + b.dataset.cdfam); if (el) scrollTo({ top: el.getBoundingClientRect().top + scrollY - 80, behavior: "smooth" }); }
  };
}

// ================================================================ la vista con el selector
const CD_PROPS = [["a", "A · Tus compañías"], ["b", "B · Escaparate"], ["c", "C · Quién es dueño de qué"], ["actual", "La de ahora"]];
VIEWS.companias = (v, qs) => {
  const p = (qs && qs.get("v")) || "a", st = S.companias_;
  const sel = `<nav class="es-prop" aria-label="Propuestas"><span>Propuestas</span>${CD_PROPS.map(([k, t]) => `<a class="chip ${k === p ? "on" : ""}" href="#/companias?v=${k}">${t}</a>`).join("")}</nav>`;
  if (p === "actual") {
    // el directorio de antes repinta él solo: el selector va en un hermano fijo encima
    const box = document.createElement("div");
    v.innerHTML = sel; v.appendChild(box);
    return COMP_DIR_ACTUAL(box, qs);
  }
  const box = document.createElement("div");
  v.innerHTML = sel; v.appendChild(box);
  cdBuscador(box, st);
  ({ a: cdPropA, b: cdPropB, c: cdPropC }[p] || cdPropA)(box, st);
};
