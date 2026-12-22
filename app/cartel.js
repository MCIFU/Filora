// ---------------------------------------------------------------- Cartelera y Próximos estrenos («Entradas», dic-2026)
// Una entrada por película con la forma de siempre (cartel, perforado con muescas y horas en bloques),
// cabecera de una línea, días como talones, filtros de cine, versión, hora y vistas, y estrenos por semanas.
S.cart_ = Object.assign(S.cart_ || {}, { ver: prefs().cartVer || "", franja: prefs().cartFranja || "", sinVistas: false, orden: "pct", pasadas: false }); // versión y franja por defecto: Personalizar
S.est_ = Object.assign(S.est_ || {}, { gen: "" });
const aMin = (h) => { const [a, b] = h.split(":").map(Number); return (a < 5 ? a + 24 : a) * 60 + b; }; // la sesión de las 00:30 va al final del día
const deMin = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const cineCorto2 = (n) => n.replace("Premium ", "").replace("Yelmo Cines ", "Yelmo ");
const esVO = (v) => /\bVO/i.test(v);
const durDe = (p) => p.duracion || (p.info && p.info.estreno && p.info.estreno.duracion) || null;
const hrefCart = (p) => (p.info && p.info.vista ? `#/coleccion?ficha=${p.info.vista.id}` : p.fa ? `#/pelicula?fa=${p.fa}` : `#/buscar?q=${encodeURIComponent(p.titulo)}`);
// nota de las webs (media sobre 10 de FilmAffinity, IMDb, Letterboxd y SensaCine; al principio, la de FA que trae la cartelera)
const webTK = (p) => { const e = p.info && p.info.estreno;
  return `<span class="tk-web" title="Nota de las webs"><small>Webs</small>${notaWebsHTML({ fa: p.fa || (e && e.fa), titulo: p.titulo, original: p.original || (e && e.original), anio: p.anio || (p.fecha && +p.fecha.slice(0, 4)), faNota: p.faNota || (e && e.faNota) })}</span>`; };
const durCorta = (m) => (m ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}` : "");
const diaCorto = (d) => `${diaSemana(d).slice(0, 3)} ${+d.slice(8)}`;

// ---------------------------------------------------------------- Cartelera
// todas las sesiones de una película con los filtros puestos
function sesionesTK(p, dias, st) {
  const hoy = todayISO(), ahora = hhmm(), dur = durDe(p);
  const out = [];
  for (const c of p.cines || []) {
    if (st.cine && c.id !== st.cine) continue;
    for (const v of c.versiones) {
      const ver = versionCorta(v.nombre);
      if (st.ver === "vo" && !esVO(ver)) continue;
      if (st.ver === "cast" && esVO(ver)) continue;
      for (const d of dias) for (const x of v.dias[d] || []) {
        const m = aMin(x.hora);
        if (st.franja === "tarde" && m >= 20 * 60) continue;
        if (st.franja === "noche" && m < 20 * 60) continue;
        const pasada = d === hoy && x.hora.padStart(5, "0") < ahora && m < 24 * 60;
        if (pasada && !st.pasadas) continue;
        out.push({ cine: c.id, cineN: cineCorto2(c.nombre), ver, vo: esVO(ver), d, hora: x.hora, m, url: x.url, sala: x.sala, pasada, fin: dur ? deMin(m + dur + 15) : null });
      }
    }
  }
  return out.sort((a, b) => a.d.localeCompare(b.d) || a.m - b.m);
}
function datosCart() {
  const st = S.cart_;
  const dias = diasCartelera(), hoy = todayISO();
  const finde = (() => { const sab = dias.find((d) => new Date(d + "T12:00").getDay() === 6); const dom = sab ? addDays(sab, 1) : dias.find((d) => new Date(d + "T12:00").getDay() === 0); return [sab, dom].filter((d) => d && dias.includes(d)); })();
  if (!st.dia || (st.dia !== "finde" && !dias.includes(st.dia)) || (st.dia === "finde" && !finde.length)) st.dia = dias[0];
  const diasSel = st.dia === "finde" ? finde : st.dia ? [st.dia] : [];
  const L = [];
  for (const p0 of carteleraIdx().values()) {
    const p = { ...p0, info: infoCartelera(p0) };
    p.ses = sesionesTK(p, diasSel, st);
    if (p.ses.length && !(st.sinVistas && p.info.vista)) L.push(p);
  }
  const crit = (p) => (p.faNota || [0])[0];
  L.sort((a, b) => (a.info.vista ? 1 : 0) - (b.info.vista ? 1 : 0) || (st.orden === "hora" ? a.ses[0].m - b.ses[0].m : st.orden === "critica" ? crit(b) - crit(a) : st.orden === "titulo" ? porEs(a.titulo, b.titulo) : b.info.m.pct - a.info.m.pct));
  const lim = addDays(hoy, 8);
  const preventa = [...carteleraIdx().values()]
    .map((p) => ({ ...p, first: p.cines.flatMap((c) => c.versiones.flatMap((x) => Object.keys(x.dias))).sort()[0] }))
    .filter((x) => x.first > lim).sort((a, b) => a.first.localeCompare(b.first)).map((p) => ({ ...p, info: infoCartelera(p) }));
  const cines = ((S.cart && S.cart.cines) || []).filter((c) => (c.peliculas || []).length);
  return { st, dias, finde, diasSel, L, preventa, cines, hoy };
}
// cabecera de una línea, días como talones de entrada y filtros
function cabeceraCart(D) {
  const { st, dias, finde, cines, hoy, L } = D;
  const mis = misCines();
  const act = S.cart && S.cart.actualizado ? new Date(S.cart.actualizado) : null;
  const viejo = act && Date.now() - act.getTime() > 2.5 * 864e5;
  const actTxt = act ? `${act.toISOString().slice(0, 10) === hoy ? "hoy" : act.toLocaleDateString("es-ES", { day: "numeric", month: "short" })} a las ${act.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}` : "";
  const ciudades = [...new Set(mis.map((c) => c.ciudad).filter(Boolean))];
  const nSes = L.reduce((t, p) => t + p.ses.length, 0);
  const talon = (d) => { const f = new Date(d + "T12:00"); const top = d === hoy ? "Hoy" : d === addDays(hoy, 1) ? "Mañana" : diaSemana(d).slice(0, 3);
    return `<button class="tk-dia ${d === st.dia ? "on" : ""}" data-cday="${d}"><small>${top}</small><b>${f.getDate()}</b><small>${MESES[f.getMonth()].slice(0, 3)}</small></button>`; };
  const seg = (k, ops) => `<div class="tk-seg">${ops.map(([v, l]) => `<button class="${(st[k] || "") === v ? "on" : ""}" data-tkf="${k}:${v}">${l}</button>`).join("")}</div>`;
  const pendientes = cinesSinSesiones();
  const cuando = !st.dia ? "" : st.dia === "finde" ? "este fin de semana" : st.dia === hoy ? (st.pasadas ? "hoy" : "desde ahora") : `el ${diaSemana(st.dia)} ${+st.dia.slice(8)}`;
  return `<div class="tk-cab">
    <div class="tk-cab-t"><h1 class="tk-h">Cartelera</h1><span class="tk-donde">${icon("pin")}${esc([ciudades.join(" · "), mis.map((c) => cineCorto2(c.nombre)).join(", ")].filter(Boolean).join(" · "))}</span></div>
    <div class="tk-cab-a">${actTxt ? `<span class="tk-act ${viejo ? "viejo" : ""}" title="Fuente: FilmAffinity">${viejo ? "⚠ " : ""}Horarios de ${actTxt}</span>` : ""}
      <button class="icon-btn" data-cines title="Cambiar cines">${icon("pin")}</button>${!STATIC ? `<button class="icon-btn" id="cartUpd" title="Actualizar ahora">${icon("refresh")}</button>` : ""}</div></div>
  ${pendientes.length ? `<div class="card aviso-cines">${icon("clock")}<span>${S.descargandoHasta > Date.now()
    ? `Descargando las sesiones de <b>${esc(pendientes.map((c) => c.nombre).join(", "))}</b>. Suelen tardar unos minutos; esta página se actualizará sola.`
    : `Las sesiones de <b>${esc(pendientes.map((c) => c.nombre).join(", "))}</b> llegarán en la próxima actualización (cada 3 horas, de 7:00 a 22:00).`}</span></div>` : ""}
  ${dias.length ? `<div class="tk-dias">${dias.map(talon).join("")}${finde.length ? `<button class="tk-dia finde ${st.dia === "finde" ? "on" : ""}" data-cday="finde"><small>Fin de</small><b>${new Date(finde[0] + "T12:00").getDate()}${finde[1] ? `–${new Date(finde[1] + "T12:00").getDate()}` : ""}</b><small>semana</small></button>` : ""}</div>
  <div class="tk-filtros">
    ${cines.length > 1 ? `<div class="tk-seg">${[["", "Todos los cines"], ...cines.map((c) => [c.id, cineCorto2(c.nombre)])].map(([v, l]) => `<button class="${(st.cine || "") === v ? "on" : ""}" data-ccine="${v}">${esc(l)}</button>`).join("")}</div>` : ""}
    ${seg("ver", [["", "Todas"], ["cast", "Castellano"], ["vo", "VOSE"]])}
    ${seg("franja", [["", "Todo el día"], ["tarde", "Tarde"], ["noche", "Noche"]])}
    <button class="tk-chk ${st.sinVistas ? "on" : ""}" data-tkf="sinVistas:${st.sinVistas ? "" : "1"}">${icon("check")}Sin las que he visto</button>
    <label class="tk-orden">Orden <select id="tkOrden">${[["pct", "Para ti"], ["hora", "Próxima sesión"], ["critica", "Nota en FilmAffinity"], ["titulo", "Título"]].map(([v, l]) => `<option value="${v}" ${st.orden === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
  </div>
  <div class="tk-res"><b>${L.length}</b> ${L.length === 1 ? "película" : "películas"} · <b>${nSes}</b> sesiones ${cuando}${st.dia === hoy ? ` · <button class="tk-link" data-tkf="pasadas:${st.pasadas ? "" : "1"}">${st.pasadas ? "ocultar las que ya han empezado" : "ver también las que ya han empezado"}</button>` : ""}</div>` : ""}`;
}
function enlazarCart(v, rehacer) {
  $$("[data-tkf]", v).forEach((b) => (b.onclick = () => { const [k, val] = b.dataset.tkf.split(":"); S.cart_[k] = k === "sinVistas" || k === "pasadas" ? !!val : val; rehacer(); }));
  const o = $("#tkOrden", v); if (o) o.onchange = () => { S.cart_.orden = o.value; rehacer(); };
  const up = $("#cartUpd", v);
  if (up) up.onclick = async () => {
    up.disabled = true; up.classList.add("girando");
    try { await api("estrenos/actualizar", { method: "POST" }); await loadAll(); toast("Cartelera y estrenos actualizados"); rehacer(); }
    catch (err) { toast(err.message, "x"); up.disabled = false; up.classList.remove("girando"); }
  };
}
// «Empiezan pronto»: las sesiones de las próximas dos horas
function prontoTK(D) {
  if (D.st.dia !== D.hoy) return "";
  const ahora = aMin(hhmm());
  const L = D.L.filter((p) => !p.info.vista).flatMap((p) => p.ses.filter((s) => s.d === D.hoy && s.m >= ahora && s.m <= ahora + 120).map((s) => ({ ...s, p }))).sort((a, b) => a.m - b.m).slice(0, 8);
  if (!L.length) return "";
  return `<div class="tk-pronto"><span class="tk-pronto-l">${icon("clock")}Empiezan pronto</span>${L.map((s) => `<a class="tk-pr" href="${esc(s.url)}" target="_blank" rel="noopener" title="Comprar entrada"><b>${s.hora}</b><span>${esc(s.p.titulo)}</span><i>${esc(s.cineN)}${s.vo ? " · VOSE" : ""}</i></a>`).join("")}</div>`;
}
function preventaTK(D) {
  if (!D.preventa.length) return "";
  return `<section class="tk-sec"><div class="tk-sec-h"><h2>Preventa</h2><span>entradas ya a la venta</span></div>
    <div class="tk-preventa">${D.preventa.map((p) => { const s = sesionesTK(p, [p.first], { cine: "", ver: "", franja: "", pasadas: true })[0];
      return `<a class="tk-pv" href="${hrefCart(p)}"><span class="tk-pv-c">${posterHTML({ titulo: p.titulo, anio: p.anio, poster: p.poster, generos: p.info.generos })}</span>
        <span class="tk-pv-t">${esc(tit(p))}</span><span class="tk-pv-f">${diaCorto(p.first)} ${MESES[+p.first.slice(5, 7) - 1].slice(0, 3)}${s ? ` · ${s.hora}` : ""}</span>${matchTag(p.info.m.pct, p.info.m.critica)}</a>`; }).join("")}</div></section>`;
}
// horas de una película, por cine (y día si es el fin de semana), siempre en el mismo orden de cines
function horasTK(p, st) {
  const orden = ((S.cart && S.cart.cines) || []).map((c) => c.id);
  const grupos = new Map();
  for (const s of p.ses) { const k = s.cine + (st.dia === "finde" ? "|" + s.d : ""); if (!grupos.has(k)) grupos.set(k, { n: s.cineN, d: s.d, L: [] }); grupos.get(k).L.push(s); }
  return [...grupos.values()].sort((a, b) => orden.indexOf(a.L[0].cine) - orden.indexOf(b.L[0].cine) || a.d.localeCompare(b.d)).map((g) => `<div class="tke-cine">
    <div class="tke-cn">${icon("pin")}${esc(g.n)}${st.dia === "finde" ? ` <span>· ${diaSemana(g.d).slice(0, 3)}</span>` : ""}</div>
    <div class="tke-horas">${g.L.map((s) => `<a class="tke-h ${s.pasada ? "pasada" : ""}" href="${esc(s.url)}" target="_blank" rel="noopener" title="Comprar entrada${s.fin ? ` · sale hacia las ${s.fin}` : ""}${s.sala ? ` · ${esc(s.sala)}` : ""}"><b>${s.hora}</b>${s.vo || s.fin ? `<small>${s.vo ? `<i>VOSE</i>` : ""}${s.fin ? `hasta ${s.fin}` : ""}</small>` : ""}</a>`).join("")}</div></div>`).join("");
}
function entradaTK(p, st) {
  const i = p.info, g = i.generos.length ? i.generos : ["Drama"];
  return `<article class="tke ${i.vista ? "vista" : ""}">
    <a class="tke-c" href="${hrefCart(p)}">${posterHTML({ titulo: p.titulo, anio: p.anio, poster: p.poster, generos: g })}</a>
    <div class="tke-b">
      <div class="tke-cab"><div class="tke-tt"><a class="tke-t" href="${hrefCart(p)}">${esc(tit(p))}</a>
        <div class="tke-m">${esc([p.director, p.pais, durCorta(durDe(p))].filter(Boolean).join(" · ") || "—")}</div></div>
        <div class="tke-n">${i.vista ? `<span class="tka-vista">${icon("check")}Vista · ${fmt1(i.vista.nota)}</span>` : matchTag(i.m.pct, i.m.critica)}${i.vista ? "" : webTK(p)}</div></div>
      ${i.generos.length ? `<div class="tke-g">${esc(i.generos.slice(0, 3).join(" · "))}</div>` : ""}
      ${p.sinopsis ? `<p class="tke-sin">${esc(p.sinopsis)}</p>` : ""}
      <div class="tke-ses">${horasTK(p, st)}</div>
    </div></article>`;
}
SUB.cartelera = (v) => {
  if (!misCines().length) {
    v.innerHTML = `<div class="tk"><div class="tk-cab"><div class="tk-cab-t"><h1 class="tk-h">Cartelera</h1><span class="tk-donde">Sesiones reales de los cines que elijas, con enlace para comprar la entrada</span></div></div>${elegirCinesHTML("Elige tus cines")}</div>`;
    return;
  }
  const D = datosCart();
  const todosPendientes = cinesSinSesiones().length === misCines().length;
  v.innerHTML = `<div class="tk">${cabeceraCart(D)}${prontoTK(D)}
    ${D.dias.length ? (D.L.length ? `<div class="tke-lista">${D.L.map((p) => entradaTK(p, D.st)).join("")}</div>` : `<div class="empty"><div class="h2">Sin sesiones con esos filtros</div></div>`)
      : todosPendientes ? "" : `<div class="empty"><div class="h2">Sin sesiones cargadas</div>${STATIC ? "Vuelve a intentarlo más tarde." : "Pulsa el botón de actualizar para descargarlas."}</div>`}
    ${preventaTK(D)}</div>`;
  enlazarCart(v, () => { render._keep = true; render(); });
  pedirNotasWeb(v);
};

// ---------------------------------------------------------------- Próximos estrenos
function datosEst() {
  const st = S.est_;
  const hoy = todayISO(), anioAct = +hoy.slice(0, 4);
  const idx = carteleraIdx();
  const anioDe = (e) => e.anio || (idx.get(e.fa) || idx.get(String(e.fa)) || {}).anio || null;
  const vistas = seenSet(), pend = new Set(S.db.pendientes.map((w) => norm(w.titulo)));
  const all = upcoming().map((e) => {
    const anioPeli = anioDe(e);
    return { ...e, reestreno: anioPeli && anioPeli < anioAct - 1 ? anioPeli : null, m: predict(e), pend: pend.has(norm(e.titulo)),
      vista: isSeen({ titulo: e.titulo, anio: +e.fecha.slice(0, 4), original: e.original, fecha: e.fecha }, vistas) };
  });
  const gens = [...new Set(all.flatMap((e) => (e.generos || []).slice(0, 2)))].sort((a, b) => porEs(a, b));
  const filt = (L) => { let R = st.filter === "parami" ? L.filter((e) => e.m.pct >= 62) : st.filter === "destacados" ? L.filter((e) => e.destacado) : st.filter === "espana" ? L.filter((e) => /España/.test(e.pais || "")) : L;
    if (st.gen) R = R.filter((e) => (e.generos || []).includes(st.gen)); return R; };
  const L = filt(all);
  // semanas de estreno (de viernes a jueves: en España se estrena en viernes)
  const viernes = (f) => { const d = new Date(f + "T12:00"); d.setDate(d.getDate() - ((d.getDay() + 2) % 7)); return d.toISOString().slice(0, 10); };
  const semanas = [];
  for (const e of L) { const k = viernes(e.fecha); let s = semanas.find((x) => x.k === k); if (!s) semanas.push((s = { k, L: [] })); s.L.push(e); }
  semanas.sort((a, b) => a.k.localeCompare(b.k));
  for (const s of semanas) s.L.sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.reestreno ? 1 : 0) - (b.reestreno ? 1 : 0) || (b.destacado ? 1 : 0) - (a.destacado ? 1 : 0) || b.m.pct - a.m.pct);
  const esperas = all.filter((e) => e.fecha > hoy && !e.vista && (e.pend || (e.m.pct >= umbralEncantar() && !e.reestreno))).sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(0, 8);
  return { st, hoy, all, L, gens, semanas, esperas, filt };
}
const diasHasta = (f) => Math.round((new Date(f + "T12:00") - new Date(todayISO() + "T12:00")) / 864e5);
const nombreSemana = (k) => { const d = diasHasta(k);
  return d <= 0 ? "En cines esta semana" : d <= 7 ? "Este viernes" : d <= 14 ? "El siguiente" : `En ${Math.round(d / 7)} semanas`; };
function cabeceraEst(D) {
  const st = D.st;
  const upd = S.est.actualizado ? new Date(S.est.actualizado + "T12:00").toLocaleDateString("es-ES", { day: "numeric", month: "long" }) : "";
  return `<div class="tk-cab"><div class="tk-cab-t"><h1 class="tk-h">Próximos estrenos</h1><span class="tk-donde">${icon("calendar")}En cines de España${upd ? ` · actualizado el ${upd}` : ""}</span></div>
    <div class="tk-cab-a"><div class="tk-seg" id="estMode"><button data-m="lista" class="${st.mode !== "cal" ? "on" : ""}">Lista</button><button data-m="cal" class="${st.mode === "cal" ? "on" : ""}">Calendario</button></div></div></div>
    ${D.esperas.length ? `<div class="tk-esperas"><div class="tk-esp-l">Las que esperas</div>${D.esperas.map((e) => { const n = diasHasta(e.fecha);
      return `<a class="tk-esp" ${e.fa ? `href="#/pelicula?fa=${e.fa}"` : `href="#" data-rel="${esc(e.fecha + "|" + e.titulo)}"`}><span class="tk-esp-n"><b>${n}</b><small>${n === 1 ? "día" : "días"}</small></span>
        <span class="tk-esp-i"><b>${esc(tit(e))}</b><small>${diaCorto(e.fecha)} ${MESES[+e.fecha.slice(5, 7) - 1].slice(0, 3)} · ${e.pend ? "en tus pendientes" : `${e.m.pct} % para ti`}</small></span></a>`; }).join("")}</div>` : ""}
    <div class="tk-filtros">
      <div class="tk-seg" id="estF">${[["todos", "Todos"], ["parami", "Encajan contigo"], ["destacados", "Los grandes"], ["espana", "Españolas"]].map(([k, l]) => `<button data-f="${k}" class="${st.filter === k ? "on" : ""}">${l}</button>`).join("")}</div>
      <label class="tk-orden">Género <select id="estGen"><option value="">Todos</option>${D.gens.map((g) => `<option ${st.gen === g ? "selected" : ""}>${esc(g)}</option>`).join("")}</select></label>
      <span class="tk-res" style="margin:0"><b>${D.L.length}</b> estrenos</span></div>`;
}
const avisarBtn = (e) => (e.vista || ro() ? "" : e.pend ? `<span class="tk-avisa on" title="Está en tus pendientes: te aviso cuando llegue a tus cines">${icon("bookmark")}Te aviso</span>`
  : `<button class="tk-avisa" data-relwant="${esc(e.fecha + "|" + e.titulo)}" title="Guardar en pendientes y avisarme cuando llegue a mis cines">${icon("bookmark")}Avisarme</button>`);
function estrenoTK(e) {
  const href = e.fa ? `#/pelicula?fa=${e.fa}` : "";
  return `<article class="tke tke-e ${e.vista ? "vista" : ""}" ${href ? `data-href="${href}"` : `data-rel="${esc(e.fecha + "|" + e.titulo)}"`}>
    <span class="tke-c">${posterHTML({ ...e, anio: e.fecha.slice(0, 4) })}</span>
    <div class="tke-b">
      <div class="tke-cab"><div class="tke-tt"><span class="tke-dia">${diaCorto(e.fecha)}${e.reestreno ? `<em>Reestreno · ${e.reestreno}</em>` : e.destacado ? `<em>Gran estreno</em>` : ""}</span>
        <b class="tke-t">${esc(tit(e))}</b><div class="tke-m">${esc([e.director, e.pais, durCorta(e.duracion)].filter(Boolean).join(" · ") || "—")}</div></div>
        <div class="tke-n">${e.vista ? `<span class="tka-vista">${icon("check")}Vista</span>` : matchTag(e.m.pct, e.m.critica)}${e.vista ? "" : webTK(e)}</div></div>
      ${e.sinopsis ? `<p class="tke-sin">${esc(e.sinopsis)}</p>` : ""}
      <div class="tke-pie"><span class="tke-g">${esc((e.generos || []).slice(0, 3).join(" · "))}</span>${avisarBtn(e)}</div>
    </div></article>`;
}
function calendarioEst(body, D, rehacer) {
  const st = D.st;
  const [yy, mm] = st.month.split("-").map(Number);
  const first = new Date(yy, mm - 1, 1);
  const start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
  const days = [];
  for (let i = 0; i < 42; i++) { const d = new Date(start); d.setDate(start.getDate() + i); days.push(d); }
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const byDay = {};
  D.filt((S.est.estrenos || []).map((e) => ({ ...e, m: predict(e) }))).forEach((e) => (byDay[e.fecha] = byDay[e.fecha] || []).push(e));
  const shift = (n) => { const d = new Date(yy, mm - 1 + n, 1); st.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; rehacer(); };
  body.innerHTML = `<div class="section-head" style="margin-top:6px"><div class="cal-nav"><button class="icon-btn" id="cPrev">${icon("left")}</button><h2 class="h2">${MESES[mm - 1]} ${yy}</h2><button class="icon-btn" id="cNext">${icon("right")}</button></div>
    <div class="legend"><span><i style="background:var(--gold)"></i>Destacado</span><span><i style="background:var(--green)"></i>Encaja contigo</span></div></div>
    <div class="cal">${["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((d) => `<div class="dow">${d}</div>`).join("")}
    ${days.map((d) => { const k = iso(d); const es = (byDay[k] || []).sort((a, b) => b.m.pct - a.m.pct); return `<div class="day ${d.getMonth() !== mm - 1 ? "out" : ""} ${k === todayISO() ? "today" : ""}"><span class="d">${d.getDate()}</span>${es.map((e) => `<div class="pill ${e.destacado ? "hot" : e.m.pct >= 62 ? "hi" : ""}" data-rel="${esc(e.fecha + "|" + e.titulo)}" data-tip="${esc(e.titulo)} · ${e.m.pct}%">${esc(tit(e))}</div>`).join("")}</div>`; }).join("")}</div>`;
  $("#cPrev").onclick = () => shift(-1);
  $("#cNext").onclick = () => shift(1);
}
SUB.estrenos = (v) => {
  const D = datosEst(), st = D.st;
  if (!st.month) st.month = todayISO().slice(0, 7);
  const rehacer = () => { render._keep = true; render(); };
  let cuerpo = "";
  if (st.mode !== "cal") {
    const lim = addDays(D.hoy, 35);
    const cerca = D.semanas.filter((s) => s.k <= lim);
    const ver = st.todo || !cerca.length ? D.semanas : cerca;
    const resto = D.semanas.filter((s) => !ver.includes(s)).reduce((t, s) => t + s.L.length, 0);
    cuerpo = ver.map((s) => { const f = new Date(s.k + "T12:00");
      return `<section class="tk-sem"><div class="tk-sem-talon"><small>${nombreSemana(s.k)}</small><b>${f.getDate()}</b><small>${MESES[f.getMonth()].slice(0, 3)} · viernes</small><span>${s.L.length} ${s.L.length === 1 ? "estreno" : "estrenos"}</span></div>
        <div class="tke-lista">${s.L.map(estrenoTK).join("")}</div></section>`; }).join("") || `<div class="empty"><div class="h2">Sin estrenos con ese filtro</div></div>`;
    if (resto) cuerpo += `<div class="more"><button class="btn" id="estMas">Ver más adelante · ${resto} ${resto === 1 ? "estreno" : "estrenos"}</button></div>`;
  }
  v.innerHTML = `<div class="tk">${cabeceraEst(D)}<div id="estBody">${cuerpo}</div></div>`;
  pedirNotasWeb(v);
  if (st.mode === "cal") calendarioEst($("#estBody", v), D, rehacer);
  $$(".tke-e[data-href]", v).forEach((a) => (a.onclick = (ev) => { if (!ev.target.closest("[data-relwant]")) location.hash = a.dataset.href; }));
  $$("#estF button", v).forEach((b) => (b.onclick = () => { st.filter = b.dataset.f; rehacer(); }));
  const g = $("#estGen", v); if (g) g.onchange = () => { st.gen = g.value; rehacer(); };
  $$("#estMode button", v).forEach((b) => (b.onclick = () => { st.mode = b.dataset.m; rehacer(); }));
  const mas = $("#estMas", v); if (mas) mas.onclick = () => { st.todo = true; rehacer(); };
};
