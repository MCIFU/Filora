/* Filora · Premios · Propuesta C «Línea del tiempo»: los datos. Oscuro, monoespaciada, cronologías, mapas de calor, río de carteles y gráficos. */
VISTAS_PREMIOS.c = async (v, qs, ctx) => {
  if (!ctx) return ltPortada(v);
  const tabs = [["", "Cronología"], ["edicion", "Edición"], ["records", "Datos"], ["tu", "Tú"]];
  const k = ctx.ver === "historia" ? "" : ctx.ver;
  const R = k === "records" ? ctx.records(alcanceDe(ctx, qs)) : null;
  const col = COLOR_PREMIO[ctx.id] || "#8f7cff";
  // candidaturas por año (todas las categorías) para la línea de la cabecera
  const serie = ctx.anios.slice().reverse().map((a) => [a, Object.values(ctx.D.ediciones[a] || {}).reduce((s, L) => s + L.length, 0)]);
  const pv = ctx.ganPrincipal.length ? Math.round((100 * ctx.ganVistas.length) / ctx.ganPrincipal.length) : 0;
  v.innerHTML = `<div class="lt" style="--lt-c:${col}">
    <header class="lt-cab">
      <a class="lt-volver" href="#/premios?d=c">${icon("chevleft")}todos los premios</a>
      <div class="lt-cab-t"><span class="lt-est">${ctx.est()}</span><div><h1 class="lt-h1">${esc(ctx.nombre)}</h1><p class="lt-org">${esc(ctx.org)}</p></div></div>
      <div class="lt-kpis">${ltKpi(ctx.anios.length, "ediciones")}${ltKpi(ctx.cats.length, "categorías")}${ltKpi(fmtInt(serie.reduce((s, x) => s + x[1], 0)), "candidaturas")}${ltKpi(`${pv}<small>%</small>`, `ganadoras vistas · ${ctx.ganVistas.length}/${ctx.ganPrincipal.length}`)}</div>
      <figure class="lt-spark"><figcaption>Candidaturas por edición · ${serie[0][0]}–${serie[serie.length - 1][0]}</figcaption>${ltSpark(serie)}</figure>
    </header>
    <nav class="lt-tabs">${tabs.map(([x, l]) => `<a href="${ctx.enlace({ ver: x, rc: "" })}" class="${x === k ? "on" : ""}">${l}</a>`).join("")}</nav>
    <div class="lt-cuerpo">${k === "edicion" ? ltEdicion(ctx) : k === "records" ? ltRecords(ctx, R) : k === "tu" ? ltTu(ctx) : ltCrono(ctx)}</div></div>`;
  ltEventos(v, ctx);
  const box = v.querySelector("[data-edades]");
  if (box && R) { box.dataset.edades = "propio"; box._pintar = (nac) => ltEdades(ctx, R, nac); }
  despuesPremios(v, ctx, { edades: R && R.personas.length ? R : null });
};
const ltKpi = (n, l) => `<div class="lt-kpi"><b>${n}</b><span>${l}</span></div>`;
function ltSpark(serie) {
  if (serie.length < 2) return "";
  const W = 600, H = 60, max = Math.max(...serie.map((x) => x[1])) || 1, a0 = serie[0][0], a1 = serie[serie.length - 1][0] || a0 + 1;
  const X = (a) => ((a - a0) / (a1 - a0 || 1)) * W, Y = (n) => H - 4 - (n / max) * (H - 10);
  const d = serie.map(([a, n], i) => `${i ? "L" : "M"}${X(a).toFixed(1)},${Y(n).toFixed(1)}`).join("");
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" class="lt-spark-s" role="img" aria-label="Candidaturas por edición"><path d="${d}L${W},${H}L0,${H}Z" class="area"/><path d="${d}" class="linea"/></svg>`;
}

async function ltPortada(v) {
  v.innerHTML = `<div class="cargando"><span class="bobina"></span>Trazando la línea del tiempo…</div>`;
  const R = await resumenPremios(), vis = vistasResumen(R), mia = indiceColeccion();
  const hoy = new Date().getFullYear(), a0 = Math.min(...R.map((r) => r.desde)), W = 1000;
  const X = (a) => ((a - a0) / (hoy - a0)) * W;
  const nom = (id) => PREMIOS_ORDEN.find(([k]) => k === id)[1];
  const ticks = []; for (let a = Math.ceil(a0 / 10) * 10; a <= hoy; a += 10) ticks.push(a);
  const totW = R.reduce((s, r) => s + r.w.length, 0), totV = R.reduce((s, r) => s + vis[r.id], 0);
  v.innerHTML = `<div class="lt lt-port">
    <header class="lt-cab"><div class="lt-cab-t"><div><span class="lt-eyebrow">premios.timeline</span><h1 class="lt-h1">${hoy - a0} años de premios</h1>
      <p class="lt-org">Cada punto es la ganadora del premio mayor de un año. Los encendidos, los has visto.</p></div></div>
      <div class="lt-kpis">${ltKpi(R.length, "certámenes")}${ltKpi(fmtInt(R.reduce((s, r) => s + r.ed, 0)), "ediciones")}${ltKpi(fmtInt(R.reduce((s, r) => s + r.cand, 0)), "candidaturas")}${ltKpi(`${totW ? Math.round((100 * totV) / totW) : 0}<small>%</small>`, `ganadoras vistas · ${totV}/${totW}`)}</div></header>
    <section class="lt-crono-p" aria-label="Línea del tiempo de los premios">
      <div class="lt-ejes">${ticks.map((a) => `<span style="left:${(X(a) / W) * 100}%">${a}</span>`).join("")}</div>
      ${R.map((r) => `<a class="lt-carril" href="#/premios?p=${r.id}&d=c" style="--lt-c:${COLOR_PREMIO[r.id]}">
        <span class="lt-carril-n">${esc(nom(r.id))}<small>${vis[r.id]}/${r.w.length}</small></span>
        <span class="lt-carril-l"><i class="lt-ini" style="left:${(X(r.desde) / W) * 100}%"></i>${r.w.map(([a, t, i]) => `<i class="lt-p ${mia(i, t) ? "on" : ""}" style="left:${(X(a) / W) * 100}%" title="${a} · ${esc(t)}"></i>`).join("")}</span></a>`).join("")}
    </section>
    <section class="lt-sec"><h2 class="lt-h2">// lo que has visto de cada uno</h2><div class="lt-barras">${R.slice().sort((a, b) => vis[b.id] / (b.w.length || 1) - vis[a.id] / (a.w.length || 1)).map((r) => { const p = r.w.length ? (100 * vis[r.id]) / r.w.length : 0;
      return `<a class="lt-barra" href="#/premios?p=${r.id}&d=c&ver=tu" style="--lt-c:${COLOR_PREMIO[r.id]}"><span>${esc(nom(r.id))}</span><span class="lt-b"><i style="width:${p.toFixed(1)}%"></i></span><b>${Math.round(p)}%</b></a>`; }).join("")}</div></section>
    <section class="lt-sec lt-dos"><div><h2 class="lt-h2">// la más premiada de cada uno</h2><ol class="lt-rank">${R.filter((r) => r.topPeli).sort((a, b) => b.topPeli.g - a.topPeli.g).map((r) => `<li style="--lt-c:${COLOR_PREMIO[r.id]}"><b>${r.topPeli.g}</b><span>${enlacePeli({ q: r.topPeli.q, i: r.topPeli.i, t: r.topPeli.t }, mia(r.topPeli.i, r.topPeli.t), esc(r.topPeli.t))}<small>${esc(nom(r.id))} · ${r.topPeli.a}</small></span></li>`).join("")}</ol></div>
      <div><h2 class="lt-h2">// quién más ha ganado</h2><ol class="lt-rank">${R.filter((r) => r.topPersona).sort((a, b) => b.topPersona.g - a.topPersona.g).map((r) => `<li style="--lt-c:${COLOR_PREMIO[r.id]}"><b>${r.topPersona.g}</b><span><a href="#/persona?q=${r.topPersona.q}">${esc(r.topPersona.n)}</a><small>${esc(nom(r.id))} · ${r.topPersona.c} candidaturas</small></span></li>`).join("")}</ol></div></section>
    <nav class="lt-mas"><a href="#/premios?ver=mios&d=c">Tus premios</a><a href="#/premios?ver=todos&d=c">Más premios</a></nav></div>`;
  despuesPremios(v, null);
}

// Cronología: mapa de calor de todos los años + río de carteles de la categoría
function ltCrono(ctx) {
  const c = ctx.cat, L = ctx.conCat(c.id).slice().reverse(); // de antiguo a reciente
  const a0 = ctx.masCerca(L, ctx.irA) || L[L.length - 1];
  const dec = new Map(); for (const a of L) { const d = Math.floor(a / 10) * 10; dec.set(d, [...(dec.get(d) || []), a]); }
  const vistas = L.filter((a) => ctx.ganadorDe(a, c.id).some(ctx.vista)).length;
  return `<div class="lt-catsel"><select class="select lt-sel" data-ir aria-label="Categoría">${ctx.cats.map((x) => `<option value="${ctx.enlace({ ver: "", c: x.id, a: "" })}" ${x.id === c.id ? "selected" : ""}>${esc(corto(x.n))}</option>`).join("")}</select>
      <span class="lt-meta">${L.length} años · ${vistas} vistas · ${L.length ? Math.round((100 * vistas) / L.length) : 0}%</span></div>
    <section class="lt-calor" aria-label="Años de la categoría">${[...dec].map(([d, A]) => `<div class="lt-calor-f"><span>${d}s</span>${Array.from({ length: 10 }, (_, k) => d + k).map((a) => A.includes(a)
      ? `<button class="lt-c ${ctx.ganadorDe(a, c.id).some(ctx.vista) ? "on" : ""} ${a === a0 ? "sel" : ""}" data-ltir="${a}" title="${a}">${String(a).slice(2)}</button>` : `<i class="lt-c vacio"></i>`).join("")}</div>`).join("")}
      <p class="lt-ley"><i class="lt-c on"></i> la has visto <i class="lt-c"></i> te falta</p></section>
    <section class="lt-rio" aria-label="Ganadoras año a año"><div class="lt-rio-in">${L.map((a) => { const G = ctx.ganadorDe(a, c.id), e = G[0], N = ctx.candDe(a, c.id).length;
      return `<figure class="lt-r ${e && ctx.vista(e) ? "on" : ""} ${a === a0 ? "sel" : ""}" data-ltano="${a}">${e ? ctx.imagenE(e, "lt-r-i") : `<span class="lt-r-i"><span class="ph"></span></span>`}
        <figcaption><span class="lt-r-a">${a}</span><b>${e ? ctx.nombreE(e) : "—"}</b>${e && ctx.obraE(e) ? `<small>${ctx.obraE(e)}</small>` : ""}<span class="lt-r-n">${N} cand.</span>${e ? ctx.tuyaE(e, a) : ""}</figcaption></figure>`; }).join("")}</div></section>
    <section class="lt-sec" id="ltAnio">${ltAnio(ctx, c, a0)}</section>`;
}
function ltAnio(ctx, c, a) {
  const T = ctx.candDe(a, c.id);
  return `<h2 class="lt-h2">// ${a} · ${esc(corto(c.n))}</h2><ol class="lt-cands">${T.map((e) => `<li class="${e.g ? "g" : ""} ${ctx.vista(e) ? "on" : ""}">${ctx.imagenE(e, "lt-cand-i")}<span><b>${ctx.nombreE(e)}</b>${ctx.obraE(e) ? `<small>${ctx.obraE(e)}</small>` : ""}</span><span class="lt-tag">${e.g ? "ganó" : "cand."}</span>${ctx.tuyaE(e, a)}</li>`).join("")}</ol>
    <p class="lt-mas"><a href="${ctx.enlace({ ver: "edicion", a })}">toda la edición de ${a}</a></p>`;
}

// Edición: barras de candidaturas por película y cuadro de ganadores
function ltEdicion(ctx) {
  const a = anioPP(ctx, ctx.anios), i = ctx.anios.indexOf(a), ant = ctx.anios[i + 1], sig = ctx.anios[i - 1];
  const cats = ctx.cats.filter((c) => ctx.candDe(a, c.id).length);
  const porPeli = new Map();
  for (const c of cats) for (const e of ctx.candDe(a, c.id)) { const f = peliDe(e); if (!f || !f.q) continue; const o = porPeli.get(f.q) || { f, n: 0, g: 0 }; o.n++; if (e.g) o.g++; porPeli.set(f.q, o); }
  const P = [...porPeli.values()].sort((x, y) => y.n - x.n || y.g - x.g).slice(0, 14), max = P.length ? P[0].n : 1;
  return `<div class="lt-ednav">${ant ? `<a href="${ctx.enlace({ ver: "edicion", a: ant })}">${icon("chevleft")}${ant}</a>` : "<span></span>"}
      <select class="select lt-sel" data-ir aria-label="Año">${ctx.anios.map((x) => `<option value="${ctx.enlace({ ver: "edicion", a: x })}" ${x === a ? "selected" : ""}>${x} · ${ctx.anios.length - ctx.anios.indexOf(x)}.ª</option>`).join("")}</select>
      ${sig ? `<a href="${ctx.enlace({ ver: "edicion", a: sig })}">${sig}${icon("chevright")}</a>` : "<span></span>"}</div>
    ${P.length ? `<section class="lt-sec"><h2 class="lt-h2">// candidaturas por película · ${a}</h2><div class="lt-gbar">${P.map((x) => { const m = ctx.mia(x.f.i, x.f.t);
      return `<div class="lt-gb ${m ? "on" : ""}"><span class="lt-gb-t">${enlacePeli(x.f, m, esc(x.f.t || x.f.n))}</span><span class="lt-gb-b"><i class="g" style="width:${(100 * x.g) / max}%"></i><i class="n" style="width:${(100 * (x.n - x.g)) / max}%"></i></span><b>${x.g}<small>/${x.n}</small></b></div>`; }).join("")}</div>
      <p class="lt-ley"><i class="lt-sw g"></i> premios <i class="lt-sw n"></i> candidaturas sin premio</p></section>` : ""}
    <section class="lt-sec"><h2 class="lt-h2">// ganadores · ${cats.length} categorías</h2><table class="lt-tab"><tbody>${cats.map((c) => { const G = ctx.ganadorDe(a, c.id), N = ctx.candDe(a, c.id).length;
      return `<tr class="${G.some(ctx.vista) ? "on" : ""}"><td class="lt-tab-c"><a href="${ctx.enlace({ ver: "", c: c.id, a })}">${esc(corto(c.n))}</a></td><td>${G.map((e) => `${ctx.nombreE(e)}${ctx.obraE(e) ? ` <small>${ctx.obraE(e)}</small>` : ""}`).join(", ") || "—"}</td><td class="n">${N}</td><td>${G[0] ? ctx.tuyaE(G[0], a) : ""}</td></tr>`; }).join("")}</tbody></table></section>`;
}

// Datos: barras apiladas, mosaicos de cifras y dispersión de edades
function ltRecords(ctx, R) {
  const OF = oficiosPremio(ctx.D), alc = R.alcance;
  const apil = (t, L, g, n, nombre, det) => { if (!L.length) return ""; const T = L.slice(0, 12), max = Math.max(...T.map(n)) || 1;
    return `<section class="lt-sec"><h2 class="lt-h2">// ${t}</h2><div class="lt-gbar">${T.map((x) => `<div class="lt-gb"><span class="lt-gb-t">${nombre(x)}<small>${det(x)}</small></span><span class="lt-gb-b"><i class="g" style="width:${(100 * g(x)) / max}%"></i><i class="n" style="width:${(100 * (n(x) - g(x))) / max}%"></i></span><b>${g(x)}<small>/${n(x)}</small></b></div>`).join("")}</div></section>`; };
  const nomP = (x) => `<a href="#/persona?q=${x.q}">${esc(x.n)}</a>`, nomF = (x) => enlacePeli(x, ctx.mia(x.i, x.t), esc(x.t));
  const gan = R.personas.filter((x) => x.g).length, P1 = R.perfectos[0], UE = R.unaEdicion[0], RG = R.rachaG[0], LA = R.largas[0], ES = R.masEspero[0];
  const tile = (n, l, s) => `<div class="lt-tile"><b>${n}</b><span>${l}</span><small>${s}</small></div>`;
  return `<div class="lt-alc">${[["", "todo"], ...OF.map(([k, l]) => ["of:" + k, l.toLowerCase()])].map(([k, l]) => `<a href="${ctx.enlace({ ver: "records", rc: k })}" class="${k === alc ? "on" : ""}">${esc(l)}</a>`).join("")}
      <select class="select lt-sel" data-ir aria-label="Una categoría"><option value="${ctx.enlace({ ver: "records", rc: "" })}">categoría…</option>${ctx.cats.map((c) => `<option value="${ctx.enlace({ ver: "records", rc: c.id })}" ${c.id === alc ? "selected" : ""}>${esc(corto(c.n))}</option>`).join("")}</select></div>
    <div class="lt-tiles">
      ${tile(fmtInt(R.candidaturas), "candidaturas", `${fmtInt(R.premios)} premios`)}
      ${tile(fmtInt(R.personas.length), "personas", `${fmtInt(gan)} con premio`)}
      ${gan ? tile(`${Math.round((100 * R.aLaPrimera.length) / gan)}%`, "ganó a la primera", `${fmtInt(R.aLaPrimera.length)} personas`) : ""}
      ${P1 ? tile(`${P1.c}/${P1.c}`, "nunca perdió", nomP(P1)) : ""}
      ${UE ? tile(UE.mejorEd[1], "en una noche", `${nomP(UE)} · ${UE.mejorEd[0]}`) : ""}
      ${RG ? tile(RG.rachaG.n, "ediciones seguidas", `${nomP(RG)} · ${RG.rachaG.desde}`) : ""}
      ${ES ? tile(ES.antes, "derrotas antes de ganar", `${nomP(ES)} · ${ES.primeraG}`) : ""}
      ${LA && LA.ultima > LA.primera ? tile(LA.ultima - LA.primera, "años de carrera", `${nomP(LA)} · ${LA.primera}–${LA.ultima}`) : ""}
    </div>
    ${apil("más premios · personas", R.masPremios, (x) => x.g, (x) => x.c, nomP, (x) => rangoAnios(x))}
    ${apil("más candidaturas sin ganar", R.sinGanar, (x) => x.g, (x) => x.c, nomP, (x) => rangoAnios(x))}
    ${apil("más premios · películas", R.pelisPremios, (x) => x.g, (x) => x.n, nomF, (x) => `${x.anio}`)}
    ${apil("más candidaturas · películas", R.pelisCand, (x) => x.g, (x) => x.n, nomF, (x) => `${x.anio}`)}
    <p class="lt-ley"><i class="lt-sw g"></i> premios <i class="lt-sw n"></i> candidaturas sin premio</p>
    ${R.personas.length ? `<section class="lt-sec"><h2 class="lt-h2">// edad el día de la ceremonia</h2><div class="lt-edades" data-edades><div class="cargando"><span class="bobina"></span>Buscando fechas de nacimiento…</div></div></section>` : ""}`;
}
// dispersión: cada premio (o candidatura) por año y edad; arriba y abajo los extremos
function ltEdades(ctx, R, nac) {
  const pts = [];
  for (const p of R.personas) { const x = nac[p.q]; if (!x) continue;
    for (const c of p.C) { const e = edadEn(x[0], fechaCeremonia(ctx.D.id, c.a, c)); if (e.anios >= 3 && e.anios < 110) pts.push({ a: c.a, e: e.anios, g: c.g, p }); } }
  if (!pts.length) return `<p class="dim">Wikidata no tiene las fechas de nacimiento de estas personas.</p>`;
  const W = 900, H = 300, a0 = Math.min(...pts.map((x) => x.a)), a1 = Math.max(...pts.map((x) => x.a)) || a0 + 1, e1 = Math.max(90, ...pts.map((x) => x.e));
  const X = (a) => 40 + ((a - a0) / (a1 - a0 || 1)) * (W - 50), Y = (e) => H - 24 - (e / e1) * (H - 40);
  const G = pts.filter((x) => x.g), viejo = G.reduce((m, x) => (x.e > m.e ? x : m), G[0] || pts[0]), joven = G.reduce((m, x) => (x.e < m.e ? x : m), G[0] || pts[0]);
  const ejeY = [20, 40, 60, 80].filter((e) => e <= e1).map((e) => `<line x1="40" x2="${W}" y1="${Y(e)}" y2="${Y(e)}" class="rej"/><text x="34" y="${Y(e) + 4}" text-anchor="end">${e}</text>`).join("");
  const ejeX = []; for (let a = Math.ceil(a0 / 10) * 10; a <= a1; a += 10) ejeX.push(`<text x="${X(a)}" y="${H - 6}" text-anchor="middle">${a}</text>`);
  const mediaG = G.length ? mean(G.map((x) => x.e)) : null;
  return `<svg viewBox="0 0 ${W} ${H}" class="lt-disp" role="img" aria-label="Edad de cada candidato por año">${ejeY}${ejeX.join("")}
      ${pts.filter((x) => !x.g).map((x) => `<circle cx="${X(x.a).toFixed(1)}" cy="${Y(x.e).toFixed(1)}" r="2.4" class="n"><title>${esc(x.p.n)} · ${x.a} · ${x.e} años</title></circle>`).join("")}
      ${G.map((x) => `<circle cx="${X(x.a).toFixed(1)}" cy="${Y(x.e).toFixed(1)}" r="2.8" class="g"><title>${esc(x.p.n)} · ${x.a} · ${x.e} años · ganó</title></circle>`).join("")}
      ${mediaG ? `<line x1="40" x2="${W}" y1="${Y(mediaG)}" y2="${Y(mediaG)}" class="media"/><text x="${W - 4}" y="${Y(mediaG) - 5}" text-anchor="end" class="media-t">media de los ganadores · ${fmt1(mediaG)}</text>` : ""}</svg>
    <p class="lt-ley"><i class="lt-sw g"></i> ganó <i class="lt-sw n"></i> candidato · ${fmtInt(pts.length)} candidaturas con fecha de nacimiento</p>
    <div class="lt-tiles">${G.length ? `<div class="lt-tile"><b>${viejo.e}</b><span>ganador de más edad</span><small><a href="#/persona?q=${viejo.p.q}">${esc(viejo.p.n)}</a> · ${viejo.a}</small></div><div class="lt-tile"><b>${joven.e}</b><span>ganador más joven</span><small><a href="#/persona?q=${joven.p.q}">${esc(joven.p.n)}</a> · ${joven.a}</small></div>` : ""}</div>`;
}

// Tú: anillo, comparación y las que te faltan
function ltTu(ctx) {
  const T = tuPremio(ctx), n = ctx.ganPrincipal.length, v = ctx.ganVistas.length, p = n ? v / n : 0;
  const r = 52, C = 2 * Math.PI * r;
  const nomE = (e) => { const f = ctx.verPeli(e).f || e; return esc(f.t || f.n || e.n); };
  return `<div class="lt-tu">
      <figure class="lt-anillo"><svg viewBox="0 0 140 140" role="img" aria-label="${Math.round(p * 100)} % vistas"><circle cx="70" cy="70" r="${r}" class="fondo"/><circle cx="70" cy="70" r="${r}" class="valor" stroke-dasharray="${(C * p).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 70 70)"/></svg>
        <figcaption><b>${Math.round(p * 100)}%</b><span>${v} de ${n} ganadoras de «${esc(corto(ctx.principal.n).toLowerCase())}»</span></figcaption></figure>
      <div class="lt-comp">
        ${T.mediaG != null ? `<div><span>tu media a las ganadoras</span><span class="lt-b"><i style="width:${T.mediaG * 10}%"></i></span><b>${fmt1(T.mediaG)}</b></div>` : ""}
        ${T.mediaN != null ? `<div><span>a las que no ganaron</span><span class="lt-b"><i class="n" style="width:${T.mediaN * 10}%"></i></span><b>${fmt1(T.mediaN)}</b></div>` : ""}
        ${T.juicios.length ? `<div><span>coincides con el jurado</span><span class="lt-b"><i style="width:${(100 * T.coinciden) / T.juicios.length}%"></i></span><b>${T.coinciden}/${T.juicios.length}</b></div>` : ""}
      </div></div>
    <section class="lt-sec"><h2 class="lt-h2">// vistas por década</h2><div class="lt-decs">${T.decadas.slice().reverse().map((d) => `<div class="lt-dec"><span class="lt-dec-b"><i style="height:${(100 * d.v) / d.n}%"></i></span><b>${d.v}/${d.n}</b><span>${d.d}s</span></div>`).join("")}</div></section>
    ${T.faltan.length ? `<section class="lt-sec"><h2 class="lt-h2">// te faltan ${T.faltan.length} · ordenadas por tu %</h2><ol class="lt-cands" data-orden-af>${T.faltan.slice(0, 50).map((x) => `<li>${ctx.cartelE(x.e, "lt-cand-i")}<span><b>${enlacePeli(x.f, null, nomE(x.e))}</b><small>${x.a}</small></span>${afHTML(x.f, x.a)}${btnPend(x.f)}</li>`).join("")}</ol></section>` : ""}`;
}
function ltEventos(v, ctx) {
  const rio = v.querySelector(".lt-rio");
  const centrar = (a, suave) => { const el = v.querySelector(`[data-ltano="${a}"]`); if (el && rio) rio.scrollTo({ left: el.offsetLeft - rio.clientWidth / 2 + el.clientWidth / 2, behavior: suave ? "smooth" : "auto" }); };
  const sel = v.querySelector(".lt-r.sel"); if (sel) requestAnimationFrame(() => centrar(sel.dataset.ltano, false));
  v.onclick = (ev) => {
    const b = ev.target.closest("[data-ltir]"); if (!b) return;
    const a = +b.dataset.ltir;
    v.querySelectorAll(".lt-c.sel, .lt-r.sel").forEach((x) => x.classList.remove("sel"));
    b.classList.add("sel"); const r = v.querySelector(`[data-ltano="${a}"]`); if (r) r.classList.add("sel");
    centrar(a, true);
    const box = v.querySelector("#ltAnio"); if (box) { box.innerHTML = ltAnio(ctx, ctx.cat, a); despuesPremios(box, ctx); }
    history.replaceState(null, "", ctx.enlace({ ver: "", a }));
  };
}
