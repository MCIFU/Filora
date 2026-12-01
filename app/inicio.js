// Filora · Inicio («Sala de cine»): tus 3 películas para hoy a lo grande, con flechas, y filas de carteles debajo.
// Comparte el ámbito global con app.js. Las filas se eligen y ordenan en Personalizar (prefs().inicio2, SECCIONES_INICIO).

const veredictoChip = (m) => { const n = m.nivel || nivelAfinidad(m.pct, m.critica); return `<span class="vchip nivel-${n.cls}">${n.txt} · ${m.pct} %</span>`; };
const etiquetaDia = (d) => (d === todayISO() ? "Hoy" : d === addDays(todayISO(), 1) ? "Mañana" : `${diaSemana(d)} ${+d.slice(8)}`);

// número pseudoaleatorio estable a partir de un texto (la fecha): las 3 de hoy no cambian al recargar, sí cada día
function semilla(txt) { let h = 2166136261; for (const c of txt) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }

// tus 3 películas para hoy: de las 9 que más te encajan (sin las que ya están en pendientes), 3 que cambian cada día
function tresParaHoy(recs) {
  const L = recs.filter((r) => !r.pend).slice(0, 9);
  const azar = semilla(todayISO());
  for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; }
  return L.slice(0, 3).sort((a, b) => b.m.pct - a.m.pct);
}

function datosInicio() {
  const pr = profile();
  const pelis = S.db.peliculas;
  const hoy = todayISO(), ahora = hhmm();
  const recs = topRecs(30, { variedad: 1 });
  const tres = ro() ? [] : tresParaHoy(recs);
  const dias = typeof diasCartelera === "function" ? diasCartelera() : [];
  const diaCine = dias[0] || null;
  const enCines = diaCine ? enCartelera(diaCine).filter((p) => !p.info.vista) : [];
  const sesiones = (p) => p.cines.flatMap((c) => c.versiones.flatMap((v) => ((v.dias || {})[diaCine] || []).map((x) => ({ hora: x.hora, cine: c.nombre }))))
    .filter((x) => diaCine !== hoy || x.hora >= ahora).sort((a, b) => a.hora.localeCompare(b.hora));
  const ultimas = [...pelis].sort((a, b) => String(fechaDe(b) || "").localeCompare(String(fechaDe(a) || ""))).slice(0, 14);
  const prox = upcoming().filter((e) => e.fecha > hoy && e.fecha <= addDays(hoy, 45)).map((e) => ({ ...e, m: predict(e) })).sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(0, 14);
  return { pr, pelis, recs, tres, diaCine, enCines, sesiones, ultimas, prox };
}

// ---- portada: una de las 3, con flechas a los lados
function portadaHoy(D, i) {
  const n = D.tres.length, h = D.tres[i];
  const flecha = (d, ic, txt) => (n > 1 ? `<button class="ia-flecha ia-${d}" data-hoy="${d}" aria-label="${txt}" title="${txt}">${icon(ic)}</button>` : "");
  return `${h.poster ? `<div class="ia-fondo" style="background-image:url('${esc(h.poster)}')"></div>` : ""}
    ${flecha("ant", "chevleft", "Anterior")}
    <div class="ia-hero-in">
      <a class="ia-cartel" href="${fichaDe(h)}">${posterHTML(h)}</a>
      <div class="ia-texto">
        <div class="eyebrow">Tus películas para hoy${n > 1 ? ` · <b>${i + 1}</b> de ${n}` : ""}</div>
        <h1 class="ia-t">${esc(h.titulo)}</h1>
        <div class="ia-meta">${esc([h.anio, h.director, h.pais].filter(Boolean).join(" · "))}</div>
        <div class="ia-ver">${veredictoChip(h.m)}<span class="ia-pred">Te daría un <b>${fmt1(h.m.nota)}</b></span></div>
        ${h.m.why.length ? `<ul class="ia-why">${h.m.why.slice(0, 3).map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}
        <div class="ia-acc"><a class="btn btn-primary" href="${fichaDe(h)}">Ver ficha</a>${!h.pend && h._i != null ? `<button class="btn" data-want="${h._i}">${icon("bookmark")}A pendientes</button>` : ""}</div>
        ${n > 1 ? `<div class="ia-puntos">${D.tres.map((_, k) => `<button class="${k === i ? "on" : ""}" data-hoyn="${k}" aria-label="Película ${k + 1} de ${n}"></button>`).join("")}</div>` : ""}
      </div>
    </div>
    ${flecha("sig", "chevright", "Siguiente")}`;
}

// ---- filas de carteles
const filaInicio = (titulo, enlace, txt, items, id = "") => (items || id ? `<section class="ia-fila" ${id ? `id="${id}"` : ""}>${items ? `${sectionHead(titulo, enlace, txt)}<div class="ia-tira">${items}</div>` : ""}</section>` : "");
// pendientes que ya puedes ver (cine o plataforma); se repinta cuando llegan los avisos (pintarAvisos)
function avisosInicioHTML() {
  const L = S.avisos ? [...S.avisos].map(([id, a]) => [S.db.pendientes.find((w) => w.id === id), a.filter((x) => x.tipo !== "estreno")]).filter(([w, a]) => w && a.length) : [];
  return L.length ? `${sectionHead("Ya puedes ver", "#/pendientes", "Pendientes")}<div class="ia-tira">${L.slice(0, 12).map(([w, a]) => `<a class="ia-c" href="#/pendientes"><span class="ia-c-cartel">${posterHTML(w)}</span><span class="ia-c-t">${esc(w.titulo)}</span><span class="ia-c-s">${esc(a[0].txt)}</span></a>`).join("")}</div>` : "";
}

function inicioSala(v) {
  const D = datosInicio();
  const enHoy = new Set(D.tres);
  const FILAS = {
    cines: () => filaInicio(D.diaCine ? `${etiquetaDia(D.diaCine)} en tus cines` : "Tus cines", "#/cartelera", "Toda la cartelera", D.enCines.slice(0, 14).map((p) => { const s = D.sesiones(p);
      return `<a class="ia-c" href="${p.fa ? `#/pelicula?fa=${p.fa}` : "#/cartelera"}"><span class="ia-c-cartel">${posterHTML({ titulo: p.titulo, anio: p.anio, poster: p.poster, generos: p.info.generos })}${matchTag(p.info.m.pct, p.info.m.critica)}</span>
        <span class="ia-c-t">${esc(p.titulo)}</span><span class="ia-horas">${s.slice(0, 3).map((x) => `<i title="${esc(x.cine)}">${x.hora}</i>`).join("") || `<em>Sin más sesiones hoy</em>`}</span></a>`; }).join("")),
    avisos: () => `<section class="ia-fila" id="avisosInicio">${avisosInicioHTML()}</section>`,
    encantar: () => filaInicio("Te van a encantar", "#/recomendaciones", "Para ti", D.recs.filter((r) => !enHoy.has(r) && !r.pend && r.m.pct >= 50).slice(0, 14).map((r) =>
      `<a class="ia-c" href="${fichaDe(r)}"><span class="ia-c-cartel">${posterHTML(r)}${matchTag(r.m.pct, r.m.critica)}</span><span class="ia-c-t">${esc(r.titulo)}</span><span class="ia-c-s">${esc([r.anio, splitDir(r.director)[0]].filter(Boolean).join(" · "))}</span></a>`).join("")),
    ultimas: () => filaInicio("Lo último que has visto", "#/coleccion", "Toda la colección", D.ultimas.map((p) =>
      `<div class="ia-c" data-open="${p.id}"><span class="ia-c-cartel">${posterHTML(p)}${scoreBadge(p.nota)}</span><span class="ia-c-t">${esc(p.titulo)}</span><span class="ia-c-s">${fechaDe(p) ? fechaLarga(fechaDe(p)) : ""}</span></div>`).join("")),
    estrenos: () => filaInicio("Próximos estrenos", "#/cartelera?t=estrenos", "Calendario", D.prox.map((e) =>
      `<a class="ia-c" href="${e.fa ? `#/pelicula?fa=${e.fa}` : "#/cartelera?t=estrenos"}"><span class="ia-c-cartel">${posterHTML(e)}${matchTag(e.m.pct, e.m.critica)}</span><span class="ia-c-t">${esc(e.titulo)}</span><span class="ia-c-s">${esc(etiquetaDia(e.fecha) === `${diaSemana(e.fecha)} ${+e.fecha.slice(8)}` ? fechaLarga(e.fecha) : etiquetaDia(e.fecha))}</span></a>`).join("")),
  };
  const P = prefs();
  v.innerHTML = `<div class="ini-sala">
    ${P.inicio2.includes("hoy") && D.tres.length ? `<section class="ia-hero" id="iaHoy">${portadaHoy(D, S.iniHoy % D.tres.length || 0)}</section>` : ""}
    ${P.inicio2.filter((k) => FILAS[k]).map((k) => FILAS[k]()).join("")}
    <p class="ia-pie"><b>${fmtInt(D.pelis.length)}</b> películas · <b>${fmtInt(D.pelis.reduce((a, p) => a + (p.duracion || 0), 0) / 60)}</b> horas · media <b>${fmt2(D.pr.mu)}</b> · <a href="#/estadisticas">tus números</a> · <a href="#/personalizar">personalizar Inicio</a></p></div>`;
  const hero = $("#iaHoy");
  if (!hero) return;
  const ir = (k) => { S.iniHoy = (k + D.tres.length) % D.tres.length; hero.innerHTML = portadaHoy(D, S.iniHoy); };
  hero.addEventListener("click", (e) => {
    const b = e.target.closest("[data-hoy],[data-hoyn]");
    if (!b) return;
    const i = S.iniHoy || 0;
    ir(b.dataset.hoyn != null ? +b.dataset.hoyn : b.dataset.hoy === "sig" ? i + 1 : i - 1);
  });
  // en el móvil, deslizar el dedo también cambia de película
  let x0 = null;
  hero.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  hero.addEventListener("touchend", (e) => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 50) ir((S.iniHoy || 0) + (dx < 0 ? 1 : -1)); });
}
