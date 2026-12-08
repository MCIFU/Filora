/* Filora · Premios · Propuesta A «Gala»: la ceremonia. Escenario negro, oro, foco sobre la ganadora y el sobre de cada categoría. */
VISTAS_PREMIOS.a = async (v, qs, ctx) => {
  if (!ctx) return galaPortada(v);
  const tabs = [["", "La gala"], ["historia", "Una categoría"], ["records", "Salón de la fama"], ["tu", "Tu palco"]];
  const k = ctx.ver === "edicion" ? "" : ctx.ver;
  const R = k === "records" ? ctx.records(alcanceDe(ctx, qs)) : null;
  const pv = ctx.ganPrincipal.length ? Math.round((100 * ctx.ganVistas.length) / ctx.ganPrincipal.length) : 0;
  v.innerHTML = `
  <header class="ga-cab">
    <a class="ga-volver" href="#/premios?d=a">${icon("chevleft")}Todos los premios</a>
    <div class="ga-cab-est">${ctx.est()}</div>
    <div class="ga-eyebrow">${esc(ctx.org)}</div>
    <h1 class="ga-h1">${esc(ctx.nombre)}</h1>
    <p class="ga-txt">${esc(ctx.txt)}</p>
    <dl class="ga-kpis"><div><dt>Galas</dt><dd>${ctx.anios.length}</dd></div><div><dt>Desde</dt><dd>${ctx.anios[ctx.anios.length - 1]}</dd></div><div><dt>Categorías</dt><dd>${ctx.cats.length}</dd></div>
      <div><dt>Has visto</dt><dd>${ctx.ganVistas.length}<small>/${ctx.ganPrincipal.length}</small></dd><span class="ga-kbar"><i style="width:${pv}%"></i></span></div></dl>
  </header>
  <nav class="ga-tabs">${tabs.map(([x, l]) => `<a href="${ctx.enlace({ ver: x, rc: "" })}" class="${x === k ? "on" : ""}">${l}</a>`).join("")}</nav>
  <div class="ga-cuerpo">${k === "historia" ? galaHistoria(ctx) : k === "records" ? galaRecords(ctx, R, qs) : k === "tu" ? galaTu(ctx) : galaEdicion(ctx)}</div>`;
  galaEventos(v, ctx);
  despuesPremios(v, ctx, { edades: R && R.personas.length ? R : null });
};

async function galaPortada(v) {
  v.innerHTML = `<div class="cargando"><span class="bobina"></span>Encendiendo los focos…</div>`;
  const R = await resumenPremios(), vis = vistasResumen(R);
  const mia = indiceColeccion();
  const ultimas = R.map((r) => ({ r, w: r.w[r.w.length - 1] })).filter((x) => x.w);
  v.innerHTML = `
  <header class="ga-cab ga-cab-portada">
    <div class="ga-eyebrow">Temporada de premios</div>
    <h1 class="ga-h1">Y el premio es para…</h1>
    <p class="ga-txt">Nueve ceremonias con toda su historia: cada gala, cada sobre, cada récord. Y cuántas de sus ganadoras has visto tú.</p>
  </header>
  <section class="ga-escenario" aria-label="Premios">
    ${R.map((r) => { const ult = r.w[r.w.length - 1], pct = r.w.length ? Math.round((100 * vis[r.id]) / r.w.length) : 0;
      return `<a class="ga-ped" href="#/premios?p=${r.id}&d=a"><span class="ga-ped-est">${estatuilla(r.id)}</span><b>${esc(PREMIOS_ORDEN.find(([k]) => k === r.id)[1])}</b>
        <small>${r.desde} · ${r.ed} galas</small>${ult ? `<span class="ga-ped-ult">Última: <i>${esc(ult[1])}</i></span>` : ""}
        <span class="ga-ped-tu"><span class="ga-kbar"><i style="width:${pct}%"></i></span>${vis[r.id]} de ${r.w.length} vistas</span></a>`; }).join("")}
    <a class="ga-ped ga-ped-otro" href="#/premios?ver=mios"><span class="ga-ped-est">${estatuilla("laurel")}</span><b>Tus premios</b><small>Tu gala de cada año, entre lo que has visto</small></a>
    <a class="ga-ped ga-ped-otro" href="#/premios?ver=todos"><span class="ga-ped-est">${estatuilla("laurel")}</span><b>Más premios</b><small>Berlín, Venecia, Sundance, San Sebastián…</small></a>
  </section>
  <section class="ga-sec"><h2 class="ga-h2">La última gala</h2><p class="ga-sub">La ganadora más reciente del premio grande de cada ceremonia.</p>
    <div class="ga-ultimas">${ultimas.map(({ r, w }) => { const m = mia(w[2], w[1]);
      return `<div class="ga-ult ${m ? "vista" : ""}">${enlacePeli({ q: w[4], i: w[2], p: w[3], t: w[1] }, m, carteL({ p: w[3], i: w[2], t: w[1] }), "ga-ult-c")}<span class="ga-ult-p">${estatuilla(r.id)}${esc(PREMIOS_ORDEN.find(([k]) => k === r.id)[1])} ${w[0]}</span><b>${esc(w[1])}</b><span class="ga-ult-s">${esc(r.principal)}</span>${m ? notaChip(m.nota) : afHTML({ i: w[2], t: w[1] }, w[0])}</div>`; }).join("")}</div></section>
  <section class="ga-sec"><h2 class="ga-h2">Leyendas</h2><p class="ga-sub">Quien más veces ha subido a recoger cada premio.</p>
    <div class="ga-leyendas">${R.filter((r) => r.topPersona).map((r) => { const x = r.topPersona;
      return `<a class="ga-ley" href="#/persona?q=${x.q}">${fotoPersona(x)}<b>${esc(x.n)}</b><span><em>${x.g}</em> ${esc(PREMIOS_ORDEN.find(([k]) => k === r.id)[1])}</span><small>${x.c} candidaturas</small></a>`; }).join("")}</div></section>`;
  despuesPremios(v, null);
}

// ---- la gala de un año: el sobre de cada categoría
function galaEdicion(ctx) {
  const a = anioPP(ctx, ctx.anios), i = ctx.anios.indexOf(a), ant = ctx.anios[i + 1], sig = ctx.anios[i - 1];
  const cats = ctx.cats.filter((c) => ctx.candDe(a, c.id).length);
  const grandes = cats.slice(0, 6), resto = cats.slice(6);
  const sobre = (c) => { const L = ctx.candDe(a, c.id), G = L.filter((e) => e.g), N = L.filter((e) => !e.g).slice(0, 8);
    return `<section class="ga-sobre"><h3><a href="${ctx.enlace({ ver: "historia", c: c.id, a })}">${esc(corto(c.n))}</a></h3>
      ${G.length ? `<div class="ga-foco">${G.slice(0, 2).map((e) => `<div class="ga-gan ${ctx.vista(e) ? "vista" : ""}">${ctx.imagenE(e, "ga-marco")}<span class="ga-and">Y el premio es para</span><b>${ctx.nombreE(e)}</b>${ctx.obraE(e) ? `<span class="ga-obra">${ctx.obraE(e)}</span>` : ""}<span class="ga-tu">${ctx.tuyaE(e, a)}</span></div>`).join("")}</div>` : `<p class="ga-vacio">Sin ganador registrado</p>`}
      ${N.length ? `<ul class="ga-butacas">${N.map((e) => `<li class="${ctx.vista(e) ? "vista" : ""}">${ctx.imagenE(e, "ga-but-i")}<span>${ctx.nombreE(e)}</span></li>`).join("")}</ul>` : ""}</section>`; };
  return `<div class="ga-anio">
      ${ant ? `<a class="ga-flecha" href="${ctx.enlace({ ver: "edicion", a: ant })}" aria-label="Gala de ${ant}">${icon("chevleft")}<span>${ant}</span></a>` : "<span></span>"}
      <div class="ga-anio-c"><span class="ga-eyebrow">${ctx.anios.length - i}.ª gala</span><b>${a}</b>
        <select class="select ga-sel" data-ir aria-label="Elegir año">${ctx.anios.map((x) => `<option value="${ctx.enlace({ ver: "edicion", a: x })}" ${x === a ? "selected" : ""}>${x}</option>`).join("")}</select></div>
      ${sig ? `<a class="ga-flecha" href="${ctx.enlace({ ver: "edicion", a: sig })}" aria-label="Gala de ${sig}"><span>${sig}</span>${icon("chevright")}</a>` : "<span></span>"}</div>
    <div class="ga-sobres">${grandes.map(sobre).join("")}</div>
    ${resto.length ? `<section class="ga-sec"><h2 class="ga-h2">El resto de la noche</h2><div class="ga-otras">${resto.map((c) => { const L = ctx.candDe(a, c.id), G = L.filter((e) => e.g);
      return `<details class="ga-otra"><summary><span class="ga-otra-c">${esc(corto(c.n))}</span><span class="ga-otra-g">${G.map((e) => `${ctx.nombreE(e)}${ctx.obraE(e) ? ` <small>${ctx.obraE(e)}</small>` : ""}`).join(", ") || "—"}</span></summary>
        <ul>${L.filter((e) => !e.g).map((e) => `<li>${ctx.nombreE(e)}${ctx.obraE(e) ? ` <small>${ctx.obraE(e)}</small>` : ""}</li>`).join("")}</ul></details>`; }).join("")}</div></section>` : ""}`;
}

// ---- una categoría, año a año (una década cada vez)
function galaHistoria(ctx) {
  const c = ctx.cat, L = ctx.conCat(c.id), a0 = ctx.masCerca(L, ctx.irA);
  const decadas = [...new Set(L.map((a) => Math.floor(a / 10) * 10))];
  const dec = a0 ? Math.floor(a0 / 10) * 10 : decadas[0];
  const enDec = L.filter((a) => Math.floor(a / 10) * 10 === dec);
  return `<div class="ga-catsel"><select class="select ga-sel" data-ir aria-label="Categoría">${ctx.cats.map((x) => `<option value="${ctx.enlace({ ver: "historia", c: x.id, a: "" })}" ${x.id === c.id ? "selected" : ""}>${esc(corto(x.n))}</option>`).join("")}</select></div>
    <h2 class="ga-h2 ga-cat-t">${esc(corto(c.n))}</h2>
    <nav class="ga-decs">${decadas.map((d) => `<a href="${ctx.enlace({ ver: "historia", a: L.find((x) => Math.floor(x / 10) * 10 === d) })}" class="${d === dec ? "on" : ""}">${d}</a>`).join("")}</nav>
    <ol class="ga-pasillo">${enDec.map((a) => { const T = ctx.candDe(a, c.id), G = T.filter((e) => e.g), N = T.filter((e) => !e.g);
      return `<li class="${a === a0 && ctx.irA ? "ga-ir" : ""}"><span class="ga-ano">${a}</span>
        <div class="ga-pas-g">${G.map((e) => `<div class="ga-pg ${ctx.vista(e) ? "vista" : ""}">${ctx.imagenE(e, "ga-marco")}<div><b>${ctx.nombreE(e)}</b>${ctx.obraE(e) ? `<span class="ga-obra">${ctx.obraE(e)}</span>` : ""}<span class="ga-tu">${ctx.tuyaE(e, a)}</span></div></div>`).join("") || `<span class="ga-vacio">Sin ganador</span>`}</div>
        <div class="ga-pas-n">${N.map((e) => `<span class="${ctx.vista(e) ? "vista" : ""}">${ctx.nombreE(e)}</span>`).join("")}</div></li>`; }).join("")}</ol>`;
}

// ---- récords: podio, placas y listas grabadas
function alcanceDe(ctx, qs) { const rc = qs.get("rc") || ""; return ctx.cats.some((c) => c.id === rc) || oficiosPremio(ctx.D).some(([k]) => "of:" + k === rc) ? rc : ""; }
function galaRecords(ctx, R, qs) {
  const OF = oficiosPremio(ctx.D), alc = R.alcance;
  const podio = (L, val, foto, nombre, det) => { const T = L.slice(0, 3); if (!T.length) return "";
    const orden = [T[1], T[0], T[2]].filter(Boolean);
    return `<div class="ga-podio">${orden.map((x) => { const pos = T.indexOf(x) + 1;
      return `<div class="ga-esc ga-esc-${pos}"><div class="ga-esc-f">${foto(x)}</div><b>${nombre(x)}</b><span class="ga-esc-n">${val(x)}</span><small>${det(x)}</small><div class="ga-esc-p">${pos}</div></div>`; }).join("")}</div>`; };
  const placa = (n, l, s) => `<div class="ga-placa"><b>${n}</b><span>${l}</span><small>${s}</small></div>`;
  const lista = (t, L, val, det) => (L.length ? `<section class="ga-grab"><h3>${t}</h3><ol>${L.slice(0, 10).map((x) => `<li><span class="ga-grab-n">${val(x)}</span><span>${x.q && !x.t ? `<a href="#/persona?q=${x.q}">${esc(x.n)}</a>` : esc(x.t || x.n)}</span><small>${det(x)}</small></li>`).join("")}</ol></section>` : "");
  const nomP = (x) => `<a href="#/persona?q=${x.q}">${esc(x.n)}</a>`;
  const gan = R.personas.filter((x) => x.g).length, P1 = R.perfectos[0], UE = R.unaEdicion[0], RG = R.rachaG[0], LA = R.largas[0];
  return `<div class="ga-alc">${[["", "Todo"], ...OF.map(([k, l]) => ["of:" + k, l])].map(([k, l]) => `<a href="${ctx.enlace({ ver: "records", rc: k })}" class="${k === alc ? "on" : ""}">${esc(l)}</a>`).join("")}
      <select class="select ga-sel" data-ir aria-label="Una categoría"><option value="${ctx.enlace({ ver: "records", rc: "" })}">Una categoría…</option>${ctx.cats.map((c) => `<option value="${ctx.enlace({ ver: "records", rc: c.id })}" ${c.id === alc ? "selected" : ""}>${esc(corto(c.n))}</option>`).join("")}</select></div>
    ${R.masPremios.length ? `<h2 class="ga-h2">Los más premiados</h2>${podio(R.masPremios, (x) => x.g, (x) => fotoPersona(x), nomP, (x) => `${x.c} candidaturas · ${rangoAnios(x)}`)}` : ""}
    <div class="ga-placas">
      ${gan ? placa(`${Math.round((100 * R.aLaPrimera.length) / gan)} %`, "Ganaron a la primera", `${fmtInt(R.aLaPrimera.length)} de ${fmtInt(gan)}`) : ""}
      ${P1 ? placa(`${P1.c} de ${P1.c}`, "Nunca perdió", nomP(P1)) : ""}
      ${UE ? placa(UE.mejorEd[1], "En una sola noche", `${nomP(UE)} · ${UE.mejorEd[0]}`) : ""}
      ${RG ? placa(RG.rachaG.n, "Galas seguidas ganando", `${nomP(RG)} desde ${RG.rachaG.desde}`) : ""}
      ${LA && LA.ultima > LA.primera ? placa(`${LA.ultima - LA.primera} años`, "La carrera más larga", `${nomP(LA)} · ${LA.primera}–${LA.ultima}`) : ""}
      ${placa(fmtInt(R.candidaturas), "Candidaturas", `${fmtInt(R.premios)} premios entregados`)}
    </div>
    <div class="ga-grabs">
      ${lista("Más candidaturas", R.masCandidaturas, (x) => x.c, (x) => `${x.g} premios`)}
      ${lista("Nunca ganaron", R.sinGanar, (x) => x.c, (x) => rangoAnios(x))}
      ${lista("La espera más larga", R.masEspero, (x) => x.antes, (x) => `ganó en ${x.primeraG}`)}
    </div>
    ${R.pelisPremios.length ? `<h2 class="ga-h2">Las películas de la noche</h2>${podio(R.pelisPremios, (x) => x.g, (x) => carteL(x), (x) => enlacePeli(x, ctx.mia(x.i, x.t), esc(x.t)), (x) => `${x.anio} · ${x.n} candidaturas`)}
    <div class="ga-grabs">${lista("Más candidaturas", R.pelisCand, (x) => x.n, (x) => `${x.anio} · ${x.g} premios`)}${lista("Sin ningún premio", R.pelisSin, (x) => x.n, (x) => `${x.anio}`)}${lista("Lo ganaron todo", R.pelisTodo, (x) => `${x.n}/${x.n}`, (x) => `${x.anio}`)}</div>` : ""}
    ${R.personas.length ? `<h2 class="ga-h2">Edades</h2><div class="ga-edades" data-edades><div class="cargando"><span class="bobina"></span>Buscando fechas de nacimiento…</div></div>` : ""}`;
}

// ---- tu palco: tú frente al premio
function galaTu(ctx) {
  const T = tuPremio(ctx), pct = ctx.ganPrincipal.length ? Math.round((100 * ctx.ganVistas.length) / ctx.ganPrincipal.length) : 0;
  const fav = T.favorita[0];
  const nomE = (e) => esc((ctx.verPeli(e).f || {}).t || (ctx.verPeli(e).f || {}).n || e.n);
  return `<div class="ga-palco">
      <div class="ga-palco-pct"><b>${pct} %</b><span>de las ganadoras de «${esc(corto(ctx.principal.n).toLowerCase())}» vistas · ${ctx.ganVistas.length} de ${ctx.ganPrincipal.length}</span></div>
      ${fav ? `<div class="ga-palco-fav">${ctx.cartelE(fav.e, "ga-marco")}<div><span class="ga-eyebrow">Tu ganadora favorita</span><b>${nomE(fav.e)}</b><span>${fav.a} · tu nota ${notaChip(fav.n)}</span></div></div>` : ""}
      <div class="ga-palco-c">${T.juicios.length ? `<b>${T.coinciden} de ${T.juicios.length}</b><span>años coincides con el jurado (de los que viste al menos dos candidatas)</span>` : `<span>Cuando hayas visto al menos dos candidatas de un año, verás si coincides con el jurado.</span>`}</div>
    </div>
    ${T.mediaG != null || T.mediaN != null ? `<div class="ga-barras">${T.mediaG != null ? `<div><span>Ganadoras</span><i style="--w:${T.mediaG * 10}%"></i><b>${fmt1(T.mediaG)}</b></div>` : ""}${T.mediaN != null ? `<div><span>Candidatas</span><i class="n" style="--w:${T.mediaN * 10}%"></i><b>${fmt1(T.mediaN)}</b></div>` : ""}</div>` : ""}
    ${T.juicios.filter((x) => !x.coincide).length ? `<section class="ga-sec"><h2 class="ga-h2">Tú habrías abierto otro sobre</h2><ul class="ga-juicios">${T.juicios.filter((x) => !x.coincide).slice(0, 12).map((x) => `<li><span class="ga-ano">${x.a}</span><span>Ganó <b>${x.ganadora ? nomE(x.ganadora) : "—"}</b>; tú habrías premiado a <b>${nomE(x.top.e)}</b> ${notaChip(x.top.n)}</span></li>`).join("")}</ul></section>` : ""}
    ${T.faltan.length ? `<section class="ga-sec"><h2 class="ga-h2">Ganadoras que te faltan · ${T.faltan.length}</h2><p class="ga-sub">Ordenadas por lo que te pueden gustar.</p>
      <ul class="ga-faltan" data-orden-af>${T.faltan.slice(0, 60).map((x) => `<li>${ctx.cartelE(x.e, "ga-falt-c")}<span class="ga-ano">${x.a}</span><b>${enlacePeli(x.f, null, esc(x.f.t || x.f.n))}</b>${afHTML(x.f, x.a)}${btnPend(x.f)}</li>`).join("")}</ul></section>` : ""}`;
}
function galaEventos(v, ctx) {
  if (ctx.irA && ctx.ver === "historia") setTimeout(() => { const el = v.querySelector(".ga-ir"); if (el) el.scrollIntoView({ block: "center", behavior: "smooth" }); }, 80);
}
