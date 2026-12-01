// Filora · Tres propuestas de Inicio para elegir (#/inicio?v=a | b | c). Comparte el ámbito global con app.js.
// A · Sala de cine (película para hoy a lo grande y filas de carteles)  B · Panel (cifras y tablero)  C · Revista (portada editorial)

// ---- datos comunes de las tres
function datosInicio() {
  const pr = profile();
  const pelis = S.db.peliculas;
  const hoy = todayISO(), ahora = hhmm();
  const recs = topRecs(30, { variedad: 1 });
  const paraHoy = recs.filter((r) => !r.pend);
  const dias = typeof diasCartelera === "function" ? diasCartelera() : [];
  const diaCine = dias[0] || null;
  const enCines = diaCine ? enCartelera(diaCine).filter((p) => !p.info.vista) : [];
  const sesiones = (p) => p.cines.flatMap((c) => c.versiones.flatMap((v) => ((v.dias || {})[diaCine] || []).map((x) => ({ hora: x.hora, url: x.url, cine: c.nombre.replace(/^(Yelmo Cines|Ocine Premium|Cinesa) /, "") }))))
    .filter((x) => diaCine !== hoy || x.hora >= ahora).sort((a, b) => a.hora.localeCompare(b.hora));
  const avisos = S.avisos ? [...S.avisos].map(([id, a]) => [S.db.pendientes.find((w) => w.id === id), a.filter((x) => x.tipo !== "estreno")]).filter(([w, a]) => w && a.length) : [];
  const olimpo = [...pr.P].sort((a, b) => b.nota - a.nota || (a.anio || 0) - (b.anio || 0)).slice(0, 10);
  const ultimas = [...pelis].sort((a, b) => String(fechaDe(b) || "").localeCompare(String(fechaDe(a) || ""))).slice(0, 12);
  const prox = upcoming().filter((e) => e.fecha > hoy).map((e) => ({ ...e, m: predict(e) })).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const mesAct = hoy.slice(0, 7);
  const esteMes = pelis.filter((p) => String(fechaDe(p) || "").startsWith(mesAct));
  const meses = Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 11 + i); const k = d.toISOString().slice(0, 7); return { k, n: pelis.filter((p) => String(fechaDe(p) || "").startsWith(k)).length, l: MESES[d.getMonth()].slice(0, 3) }; });
  return { pr, pelis, hoy, recs, paraHoy, diaCine, enCines, sesiones, avisos, olimpo, ultimas, prox, esteMes, meses };
}
const veredictoChip = (m) => { const n = m.nivel || nivelAfinidad(m.pct, m.critica); return `<span class="vchip nivel-${n.cls}">${n.txt} · ${m.pct} %</span>`; };
const etiquetaDia = (d) => (d === todayISO() ? "Hoy" : d === addDays(todayISO(), 1) ? "Mañana" : `${diaSemana(d)} ${+d.slice(8)}`);
const saludo = () => { const h = new Date().getHours(); return h < 6 ? "Buenas noches" : h < 14 ? "Buenos días" : h < 21 ? "Buenas tardes" : "Buenas noches"; };
function selectorInicio(v) {
  return `<nav class="ini-elige" aria-label="Elegir diseño de Inicio"><span>Diseño de Inicio:</span>${[["a", "A · Sala de cine"], ["b", "B · Panel"], ["c", "C · Revista"], ["", "Actual"]].map(([k, l]) => `<a class="chip ${k === v ? "on" : ""}" href="#/inicio?v=${k}">${l}</a>`).join("")}</nav>`;
}
function otraParaHoy(D, i) { return D.paraHoy[i % Math.max(1, D.paraHoy.length)]; }
function accionesPeli(r) {
  return `<a class="btn btn-primary" href="${fichaDe(r)}">Ver ficha</a>${!ro() && !r.pend && r._i != null ? `<button class="btn" data-want="${r._i}">${icon("bookmark")}A pendientes</button>` : ""}`;
}

// ================================================================ A · Sala de cine
function inicioA(v, D) {
  let i = S.iniOtra || 0;
  const h = otraParaHoy(D, i);
  const fila = (titulo, enlace, txt, items) => items ? `<section class="ia-fila">${sectionHead(titulo, enlace, txt)}<div class="ia-tira">${items}</div></section>` : "";
  v.innerHTML = selectorInicio("a") + `
  ${h ? `<section class="ia-hero">
    ${h.poster ? `<div class="ia-fondo" style="background-image:url('${esc(h.poster)}')"></div>` : ""}
    <div class="ia-hero-in">
      <a class="ia-cartel" href="${fichaDe(h)}">${posterHTML(h)}</a>
      <div class="ia-texto">
        <div class="eyebrow">Tu película para hoy</div>
        <h1 class="ia-t">${esc(h.titulo)}</h1>
        <div class="ia-meta">${esc([h.anio, h.director, h.pais].filter(Boolean).join(" · "))}</div>
        <div class="ia-ver">${veredictoChip(h.m)}<span class="ia-pred">Te daría un <b>${fmt1(h.m.nota)}</b></span></div>
        ${h.m.why.length ? `<ul class="ia-why">${h.m.why.slice(0, 3).map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}
        <div class="ia-acc">${accionesPeli(h)}<button class="btn btn-ghost" id="iaOtra">${icon("refresh")}Otra</button></div>
      </div>
    </div></section>` : ""}
  ${fila(D.diaCine ? `${etiquetaDia(D.diaCine)} en tus cines` : "Tus cines", "#/cartelera", "Toda la cartelera", D.enCines.slice(0, 12).map((p) => { const s = D.sesiones(p);
    return `<a class="ia-c" href="${p.fa ? `#/pelicula?fa=${p.fa}` : "#/cartelera"}"><span class="ia-c-cartel">${posterHTML({ titulo: p.titulo, anio: p.anio, poster: p.poster, generos: p.info.generos })}${matchTag(p.info.m.pct, p.info.m.critica)}</span>
      <span class="ia-c-t">${esc(p.titulo)}</span><span class="ia-horas">${s.slice(0, 3).map((x) => `<i>${x.hora}</i>`).join("") || `<em>Sin más sesiones hoy</em>`}</span></a>`; }).join(""))}
  ${fila("Ya puedes ver", "#/pendientes", "Pendientes", D.avisos.slice(0, 10).map(([w, a]) => `<a class="ia-c" href="#/pendientes"><span class="ia-c-cartel">${posterHTML(w)}<span class="pd3-aviso aviso-${a[0].tipo}">${esc(a[0].txt)}</span></span><span class="ia-c-t">${esc(w.titulo)}</span></a>`).join(""))}
  ${fila("Te van a encantar", "#/recomendaciones", "Para ti", D.paraHoy.filter((r) => r !== h && r.m.pct >= 50).slice(0, 12).map((r) => `<a class="ia-c" href="${fichaDe(r)}"><span class="ia-c-cartel">${posterHTML(r)}${matchTag(r.m.pct, r.m.critica)}</span><span class="ia-c-t">${esc(r.titulo)}</span><span class="ia-c-s">${esc([r.anio, splitDir(r.director)[0]].filter(Boolean).join(" · "))}</span></a>`).join(""))}
  ${fila("Tu Olimpo", "#/coleccion?min=9", "Tus mejores", D.olimpo.map((p, k) => `<div class="ia-c" data-open="${p.id}"><span class="ia-c-cartel">${posterHTML(p)}<b class="ia-rank">${k + 1}</b>${scoreBadge(p.nota)}</span><span class="ia-c-t">${esc(p.titulo)}</span></div>`).join(""))}
  ${fila("Lo último que has visto", "#/coleccion", "Toda la colección", D.ultimas.map((p) => `<div class="ia-c" data-open="${p.id}"><span class="ia-c-cartel">${posterHTML(p)}${scoreBadge(p.nota)}</span><span class="ia-c-t">${esc(p.titulo)}</span><span class="ia-c-s">${fechaDe(p) ? fechaLarga(fechaDe(p)) : ""}</span></div>`).join(""))}
  <p class="ia-pie"><b>${fmtInt(D.pelis.length)}</b> películas · <b>${fmtInt(D.pelis.reduce((a, p) => a + (p.duracion || 0), 0) / 60)}</b> horas · media <b>${fmt2(D.pr.mu)}</b> · <a href="#/estadisticas">tus números</a></p>`;
  const o = $("#iaOtra");
  if (o) o.onclick = () => { S.iniOtra = i + 1; inicioA(v, D); };
}

// ================================================================ B · Panel
function inicioB(v, D) {
  const h = otraParaHoy(D, S.iniOtra || 0);
  const ult = D.ultimas[0];
  const horasMes = D.esteMes.reduce((a, p) => a + (p.duracion || 0), 0) / 60;
  const maxMes = Math.max(1, ...D.meses.map((m) => m.n));
  const kpi = (n, l, s = "") => `<div class="ib-kpi"><b>${n}</b><span>${l}</span>${s ? `<small>${s}</small>` : ""}</div>`;
  v.innerHTML = selectorInicio("b") + `
  <header class="ib-cab"><div><div class="eyebrow">${diaSemana(D.hoy)} ${fechaLarga(D.hoy)}</div><h1 class="ib-hola">${saludo()}</h1></div>
    <div class="ib-acc"><a class="btn btn-primary" href="#/anadir">${icon("plus")}Añadir película</a><a class="btn" href="#/buscar">${icon("search")}Buscar</a></div></header>
  <div class="ib-kpis">
    ${kpi(fmtInt(D.pelis.length), "películas en tu colección")}
    ${kpi(D.esteMes.length, `este mes (${MESES[new Date().getMonth()]})`, horasMes ? `${fmt1(horasMes)} horas` : "")}
    ${kpi(fmt2(D.pr.mu), "tu nota media", `${D.pr.P.filter((p) => p.nota >= 9).length} con un 9 o más`)}
    ${ult ? `<div class="ib-kpi ib-ult" data-open="${ult.id}"><span class="ib-ult-c">${posterHTML(ult)}</span><div><span>Lo último que viste</span><b>${esc(ult.titulo)}</b><small>${ult.nota != null ? `le diste un ${fmt1(ult.nota)}` : ""}</small></div></div>` : ""}
  </div>
  <div class="ib-grid">
    <div class="ib-col">
      ${h ? `<section class="ib-panel ib-hoy"><div class="ib-h">Tu película para hoy</div>
        <div class="ib-hoy-in"><a class="ib-hoy-c" href="${fichaDe(h)}">${posterHTML(h)}</a><div>
          <a class="ib-hoy-t" href="${fichaDe(h)}">${esc(h.titulo)}</a><div class="dim">${esc([h.anio, h.director, h.pais].filter(Boolean).join(" · "))}</div>
          <div class="ia-ver">${veredictoChip(h.m)}</div>${h.m.why[0] ? `<p class="ib-why">${esc(h.m.why[0])}</p>` : ""}
          <div class="ia-acc">${accionesPeli(h)}</div></div></div></section>` : ""}
      <section class="ib-panel"><div class="ib-h">${D.diaCine ? `${etiquetaDia(D.diaCine)} en tus cines` : "Tus cines"}<a href="#/cartelera">Cartelera</a></div>
        ${D.enCines.length ? `<ul class="ib-lista">${D.enCines.slice(0, 8).map((p) => { const s = D.sesiones(p);
          return `<li><a class="ib-li" href="${p.fa ? `#/pelicula?fa=${p.fa}` : "#/cartelera"}"><span class="ib-mini">${posterHTML({ titulo: p.titulo, poster: p.poster, generos: p.info.generos })}</span>
            <span class="ib-li-t"><b>${esc(p.titulo)}</b><small>${s.slice(0, 4).map((x) => x.hora).join(" · ") || "sin más sesiones hoy"}${s[0] ? ` · ${esc(s[0].cine)}` : ""}</small></span>${matchTag(p.info.m.pct, p.info.m.critica)}</a></li>`; }).join("")}</ul>`
          : `<p class="dim">${misCines().length ? "Hoy no hay sesiones cargadas." : `<a href="#/cartelera">Elige tus cines</a> para ver aquí sus sesiones.`}</p>`}</section>
    </div>
    <div class="ib-col">
      ${D.avisos.length ? `<section class="ib-panel"><div class="ib-h">Ya puedes ver<a href="#/pendientes">Pendientes</a></div><ul class="ib-lista">${D.avisos.slice(0, 5).map(([w, a]) => `<li><a class="ib-li" href="#/pendientes"><span class="ib-mini">${posterHTML(w)}</span><span class="ib-li-t"><b>${esc(w.titulo)}</b><small>${esc(a[0].txt)}</small></span></a></li>`).join("")}</ul></section>` : ""}
      <section class="ib-panel"><div class="ib-h">Próximos estrenos<a href="#/cartelera?t=estrenos">Calendario</a></div><ul class="ib-lista">${D.prox.filter((e) => e.m.pct >= 40 || e.destacado).slice(0, 6).map((e) => `<li><a class="ib-li" href="${e.fa ? `#/pelicula?fa=${e.fa}` : "#/cartelera?t=estrenos"}"><span class="ib-fecha"><b>${+e.fecha.slice(8)}</b>${MESES[+e.fecha.slice(5, 7) - 1].slice(0, 3)}</span><span class="ib-li-t"><b>${esc(e.titulo)}</b><small>${esc(e.director || "")}</small></span>${matchTag(e.m.pct, e.m.critica)}</a></li>`).join("") || `<li class="dim">Sin estrenos a la vista</li>`}</ul></section>
      <section class="ib-panel"><div class="ib-h">Tu último año<a href="#/estadisticas?t=anio">Tu año</a></div>
        <div class="ib-meses">${D.meses.map((m) => `<div title="${m.l}: ${m.n}"><i style="height:${Math.round(100 * m.n / maxMes)}%"></i><span>${m.l}</span></div>`).join("")}</div></section>
    </div>
  </div>
  <section class="section">${sectionHead("Tu Olimpo", "#/coleccion?min=9", "Tus mejores")}<ol class="olimpo2">${D.olimpo.map((p) => `<li data-open="${p.id}"><div class="ol-cartel">${posterHTML(p)}${scoreBadge(p.nota)}</div><div class="ol-t">${esc(p.titulo)}</div></li>`).join("")}</ol></section>`;
}

// ================================================================ C · Revista
function inicioC(v, D) {
  const h = otraParaHoy(D, S.iniOtra || 0);
  const semana = D.enCines.slice(0, 8);
  const ins = insights().slice(0, 1)[0];
  v.innerHTML = selectorInicio("c") + `
  <header class="ic-cab"><span class="ic-marca">Filora</span><span>${diaSemana(D.hoy)}, ${fechaLarga(D.hoy)} de ${D.hoy.slice(0, 4)}</span><span>${fmtInt(D.pelis.length)} películas · media ${fmt2(D.pr.mu)}</span></header>
  ${h ? `<section class="ic-portada">
    <div class="ic-texto">
      <div class="eyebrow">Esta noche</div>
      <h1 class="ic-t"><a href="${fichaDe(h)}">${esc(h.titulo)}</a></h1>
      <div class="ic-meta">${esc([h.anio, h.director, h.pais].filter(Boolean).join(" · "))}</div>
      <p class="ic-entradilla">${h.m.why.length ? esc(h.m.why.join(". ")) + "." : "Una película elegida por lo que de verdad te gusta."}</p>
      <div class="ia-ver">${veredictoChip(h.m)}<span class="ia-pred">Te daría un <b>${fmt1(h.m.nota)}</b></span></div>
      <div class="ia-acc">${accionesPeli(h)}</div>
    </div>
    <a class="ic-cartel" href="${fichaDe(h)}">${posterHTML(h)}</a>
  </section>` : ""}
  ${semana.length ? `<section class="ic-sec"><div class="ic-sec-h"><h2>${etiquetaDia(D.diaCine)} en tus cines</h2><a href="#/cartelera">Toda la cartelera</a></div>
    <div class="ic-rejilla">${semana.map((p) => { const s = D.sesiones(p), m = p.info.m, n = nivelAfinidad(m.pct, m.critica);
      return `<a class="ic-peli" href="${p.fa ? `#/pelicula?fa=${p.fa}` : "#/cartelera"}"><span class="ic-peli-c">${posterHTML({ titulo: p.titulo, anio: p.anio, poster: p.poster, generos: p.info.generos })}</span>
        <span class="ic-nivel nivel-txt nivel-${n.cls}">${n.txt} · ${m.pct} %</span><b>${esc(p.titulo)}</b><small>${s.slice(0, 3).map((x) => x.hora).join(" · ") || "sin más sesiones hoy"}</small></a>`; }).join("")}</div></section>` : ""}
  <div class="ic-dos">
    <section class="ic-sec"><div class="ic-sec-h"><h2>Tu diario</h2><a href="#/estadisticas?t=anio">Tu año</a></div>
      <ol class="ic-diario">${D.ultimas.slice(0, 7).map((p) => `<li data-open="${p.id}"><span class="ic-d-f">${fechaDe(p) ? `${+fechaDe(p).slice(8)} ${MESES[+fechaDe(p).slice(5, 7) - 1].slice(0, 3)}` : ""}</span><span class="ic-d-t"><b>${esc(p.titulo)}</b><small>${esc([p.anio, splitDir(p.director)[0], p.lugar].filter(Boolean).join(" · "))}</small></span>${scoreBadge(p.nota)}</li>`).join("")}</ol></section>
    <section class="ic-sec"><div class="ic-sec-h"><h2>Lo que viene</h2><a href="#/cartelera?t=estrenos">Estrenos</a></div>
      <ol class="ic-diario">${[...D.avisos.slice(0, 3).map(([w, a]) => `<li><a href="#/pendientes" class="ic-d-l"><span class="ic-d-f ic-ya">Ya</span><span class="ic-d-t"><b>${esc(w.titulo)}</b><small>${esc(a[0].txt)}</small></span></a></li>`),
        ...D.prox.filter((e) => e.m.pct >= 40 || e.destacado).slice(0, 6).map((e) => `<li><a href="${e.fa ? `#/pelicula?fa=${e.fa}` : "#/cartelera?t=estrenos"}" class="ic-d-l"><span class="ic-d-f">${+e.fecha.slice(8)} ${MESES[+e.fecha.slice(5, 7) - 1].slice(0, 3)}</span><span class="ic-d-t"><b>${esc(e.titulo)}</b><small>${esc(e.director || "")}</small></span>${matchTag(e.m.pct, e.m.critica)}</a></li>`)].join("")}</ol></section>
  </div>
  ${ins ? `<section class="ic-cita"><b>${esc(String(ins.big))}</b><div><h3>${esc(ins.ttl)}</h3><p>${esc(ins.txt)}</p></div></section>` : ""}`;
}
