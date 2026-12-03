// ---------------------------------------------------------------- Cartelera y estrenos: dos propuestas («entradas» y «parrilla»)
// De momento se ven con #/cartelera?d=a | ?d=b (y ?t=estrenos&d=a | b); sin «d», la página de siempre.
const TK = {
  dis() {
    const q = new URLSearchParams(location.hash.split("?")[1] || "");
    const d = q.get("d");
    try { if (d) sessionStorage.setItem("filora.cartd", d); return d || sessionStorage.getItem("filora.cartd") || ""; } catch (e) { return d || ""; }
  },
};
S.cart_ = Object.assign(S.cart_ || {}, { ver: S.cart_?.ver || "", franja: S.cart_?.franja || "", sinVistas: !!S.cart_?.sinVistas, orden: S.cart_?.orden || "pct", pasadas: false });
const aMin = (h) => { const [a, b] = h.split(":").map(Number); return (a < 5 ? a + 24 : a) * 60 + b; }; // la sesión de las 00:30 va al final del día
const deMin = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const cineCorto2 = (n) => n.replace("Premium ", "").replace("Yelmo Cines ", "Yelmo ").replace("Ocine Los Fresnos", "Ocine Los Fresnos");
const esVO = (v) => /\bVO/i.test(v);
const durDe = (p) => p.duracion || (p.info && p.info.estreno && p.info.estreno.duracion) || null;
const hrefCart = (p) => (p.info && p.info.vista ? `#/coleccion?ficha=${p.info.vista.id}` : p.fa ? `#/pelicula?fa=${p.fa}` : `#/buscar?q=${encodeURIComponent(p.titulo)}`);
const faTxt = (p) => { const n = p.faNota || (p.info && p.info.estreno && p.info.estreno.faNota); return n && n[0] ? `<span class="tk-fa" title="FilmAffinity · ${n[1] || 0} votos">FA <b>${fmt1(n[0])}</b></span>` : ""; };
const durCorta = (m) => (m ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}` : "");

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
  let L = [];
  for (const p0 of carteleraIdx().values()) {
    const p = { ...p0, info: infoCartelera(p0) };
    p.ses = sesionesTK(p, diasSel, st);
    if (p.ses.length && !(st.sinVistas && p.info.vista)) L.push(p);
  }
  const crit = (p) => (p.faNota || [0])[0];
  L.sort((a, b) => (a.info.vista ? 1 : 0) - (b.info.vista ? 1 : 0) || (st.orden === "hora" ? a.ses[0].m - b.ses[0].m : st.orden === "critica" ? crit(b) - crit(a) : st.orden === "titulo" ? a.titulo.localeCompare(b.titulo, "es") : b.info.m.pct - a.info.m.pct));
  const lim = addDays(hoy, 8);
  const preventa = [...carteleraIdx().values()]
    .map((p) => ({ ...p, first: p.cines.flatMap((c) => c.versiones.flatMap((x) => Object.keys(x.dias))).sort()[0] }))
    .filter((x) => x.first > lim).sort((a, b) => a.first.localeCompare(b.first)).map((p) => ({ ...p, info: infoCartelera(p) }));
  const cines = ((S.cart && S.cart.cines) || []).filter((c) => (c.peliculas || []).length);
  return { st, dias, finde, diasSel, L, preventa, cines, hoy };
}
// cabecera compacta, días como talones de entrada y filtros (las dos propuestas la comparten)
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
  return `<div class="tk-cab">
    <div class="tk-cab-t"><h1 class="tk-h">Cartelera</h1><span class="tk-donde">${icon("pin")}${esc(ciudades.join(" · "))} · ${esc(mis.map((c) => cineCorto2(c.nombre)).join(", "))}</span></div>
    <div class="tk-cab-a">${actTxt ? `<span class="tk-act ${viejo ? "viejo" : ""}" title="Fuente: FilmAffinity">${viejo ? "⚠ " : ""}Horarios de ${actTxt}</span>` : ""}
      <button class="icon-btn" data-cines title="Cambiar cines">${icon("pin")}</button>${!STATIC ? `<button class="icon-btn" id="cartUpd" title="Actualizar ahora">${icon("refresh")}</button>` : ""}</div></div>
  ${pendientes.length ? `<div class="card aviso-cines">${icon("clock")}<span>Las sesiones de <b>${esc(pendientes.map((c) => c.nombre).join(", "))}</b> llegarán en la próxima actualización.</span></div>` : ""}
  <div class="tk-dias">${dias.map(talon).join("")}${finde.length ? `<button class="tk-dia finde ${st.dia === "finde" ? "on" : ""}" data-cday="finde"><small>Fin de</small><b>${new Date(finde[0] + "T12:00").getDate()}${finde[1] ? `–${new Date(finde[1] + "T12:00").getDate()}` : ""}</b><small>semana</small></button>` : ""}</div>
  <div class="tk-filtros">
    ${cines.length > 1 ? `<div class="tk-seg">${[["", "Todos los cines"], ...cines.map((c) => [c.id, cineCorto2(c.nombre)])].map(([v, l]) => `<button class="${(st.cine || "") === v ? "on" : ""}" data-ccine="${v}">${esc(l)}</button>`).join("")}</div>` : ""}
    ${seg("ver", [["", "Todas"], ["cast", "Castellano"], ["vo", "VOSE"]])}
    ${seg("franja", [["", "Todo el día"], ["tarde", "Tarde"], ["noche", "Noche"]])}
    <button class="tk-chk ${st.sinVistas ? "on" : ""}" data-tkf="sinVistas:${st.sinVistas ? "" : "1"}">${icon("check")}Sin las que he visto</button>
    <label class="tk-orden">Orden <select id="tkOrden">${[["pct", "Para ti"], ["hora", "Próxima sesión"], ["critica", "Nota en FilmAffinity"], ["titulo", "Título"]].map(([v, l]) => `<option value="${v}" ${st.orden === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
  </div>
  <div class="tk-res"><b>${L.length}</b> películas · <b>${nSes}</b> sesiones ${st.dia === "finde" ? "este fin de semana" : st.dia === hoy ? "desde ahora" : `el ${diaSemana(st.dia)} ${+st.dia.slice(8)}`}${st.dia === hoy ? ` · <button class="tk-link" data-tkf="pasadas:1">ver también las pasadas</button>` : ""}</div>`;
}
function enlazarCart(v, rehacer) {
  $$("[data-tkf]", v).forEach((b) => (b.onclick = () => { const [k, val] = b.dataset.tkf.split(":"); S.cart_[k] = k === "sinVistas" || k === "pasadas" ? !!val : val; rehacer(); }));
  const o = $("#tkOrden", v); if (o) o.onchange = () => { S.cart_.orden = o.value; rehacer(); };
  const up = $("#cartUpd", v);
  if (up) up.onclick = async () => {
    up.disabled = true; up.classList.add("girando");
    try { await api("estrenos/actualizar", { method: "POST" }); await loadAll(); toast("Cartelera y estrenos actualizados"); rehacer(); }
    catch (err) { toast(err.message, "x"); up.disabled = false; }
  };
}
const sinCines = (v) => { v.innerHTML = `<div class="tk-cab"><div class="tk-cab-t"><h1 class="tk-h">Cartelera</h1></div></div>${elegirCinesHTML("Elige tus cines")}`; };
// «Empiezan pronto»: las sesiones de las próximas dos horas
function prontoTK(D) {
  if (D.st.dia !== D.hoy) return "";
  const ahora = aMin(hhmm());
  const S2 = D.L.filter((p) => !p.info.vista).flatMap((p) => p.ses.filter((s) => s.d === D.hoy && s.m >= ahora && s.m <= ahora + 120).map((s) => ({ ...s, p }))).sort((a, b) => a.m - b.m).slice(0, 8);
  if (!S2.length) return "";
  return `<div class="tk-pronto"><span class="tk-pronto-l">${icon("clock")}Empiezan pronto</span>${S2.map((s) => `<a class="tk-pr" href="${esc(s.url)}" target="_blank" rel="noopener" title="Comprar entrada"><b>${s.hora}</b><span>${esc(s.p.titulo)}</span><i>${esc(s.cineN)}${s.vo ? " · VOSE" : ""}</i></a>`).join("")}</div>`;
}
function preventaTK(D) {
  if (!D.preventa.length) return "";
  return `<section class="tk-sec"><div class="tk-sec-h"><h2>Preventa</h2><span>entradas ya a la venta</span></div>
    <div class="tk-preventa">${D.preventa.map((p) => { const s = sesionesTK(p, [p.first], { ...D.st, cine: "", ver: "", franja: "", pasadas: true })[0];
      return `<a class="tk-pv" href="${hrefCart(p)}"><span class="tk-pv-c">${posterHTML({ titulo: p.titulo, anio: p.anio, poster: p.poster, generos: p.info.generos })}</span>
        <span class="tk-pv-t">${esc(p.titulo)}</span><span class="tk-pv-f">${diaSemana(p.first).slice(0, 3)} ${+p.first.slice(8)} ${MESES[+p.first.slice(5, 7) - 1].slice(0, 3)}${s ? ` · ${s.hora}` : ""}</span>${matchTag(p.info.m.pct, p.info.m.critica)}</a>`; }).join("")}</div></section>`;
}

// ---------------------------------------------------------------- Propuesta A: «Entradas» (una entrada por película)
function sesionesA(p, st) {
  const porCine = new Map();
  for (const s of p.ses) { const k = s.cine + (st.dia === "finde" ? "|" + s.d : ""); if (!porCine.has(k)) porCine.set(k, { n: s.cineN, d: s.d, L: [] }); porCine.get(k).L.push(s); }
  const orden = ((S.cart && S.cart.cines) || []).map((c) => c.id);
  return [...porCine.values()].sort((a, b) => orden.indexOf(a.L[0].cine) - orden.indexOf(b.L[0].cine) || a.d.localeCompare(b.d)).map((g) => `<div class="tka-cine"><span class="tka-cn">${esc(g.n)}${st.dia === "finde" ? ` · ${diaSemana(g.d).slice(0, 3)}` : ""}</span>
    <div class="tka-horas">${g.L.map((s) => `<a class="tka-h ${s.pasada ? "pasada" : ""}" href="${esc(s.url)}" target="_blank" rel="noopener" title="Comprar entrada${s.fin ? ` · sale hacia las ${s.fin}` : ""}${s.sala ? ` · ${esc(s.sala)}` : ""}"><b>${s.hora}</b>${s.vo ? `<i>VOSE</i>` : ""}${s.fin ? `<small>hasta ${s.fin}</small>` : ""}</a>`).join("")}</div></div>`).join("");
}
function entradaA(p, st) {
  const i = p.info, dur = durDe(p);
  const g = i.generos.length ? i.generos : ["Drama"];
  return `<article class="tka ${i.vista ? "vista" : ""}">
    <a class="tka-cartel" href="${hrefCart(p)}">${posterHTML({ titulo: p.titulo, anio: p.anio, poster: p.poster, generos: g })}</a>
    <div class="tka-info">
      <a class="tka-t" href="${hrefCart(p)}">${esc(p.titulo)}</a>
      <div class="tka-m">${esc([p.director, p.pais, durCorta(dur)].filter(Boolean).join(" · "))}</div>
      <div class="tka-g">${esc(i.generos.slice(0, 3).join(" · "))}</div>
      ${p.sinopsis ? `<p class="tka-sin">${esc(p.sinopsis)}</p>` : ""}
    </div>
    <div class="tka-ses">${sesionesA(p, st)}</div>
    <div class="tka-talon">${i.vista ? `<span class="tka-vista">${icon("check")}Vista · ${fmt1(i.vista.nota)}</span>` : `${matchTag(i.m.pct, i.m.critica)}<small>${esc(i.m.nivel ? i.m.nivel.txt : "")}</small>`}${faTxt(p)}</div>
  </article>`;
}
function cartA(v) {
  if (!misCines().length) return sinCines(v);
  const D = datosCart();
  v.innerHTML = `<div class="tk tk-a">${cabeceraCart(D)}${prontoTK(D)}
    ${D.L.length ? `<div class="tka-lista">${D.L.map((p) => entradaA(p, D.st)).join("")}</div>` : `<div class="empty"><div class="h2">Sin sesiones con esos filtros</div></div>`}
    ${preventaTK(D)}</div>`;
  enlazarCart(v, () => { render._keep = true; render(); });
}

// ---------------------------------------------------------------- Propuesta B: «Parrilla» (las sesiones sobre una línea de horas)
function cartB(v) {
  if (!misCines().length) return sinCines(v);
  const D = datosCart();
  const unDia = D.st.dia !== "finde";
  const ses = D.L.flatMap((p) => p.ses);
  const ini = ses.length ? Math.floor(Math.min(...ses.map((s) => s.m)) / 60) * 60 : 16 * 60;
  const fin = ses.length ? Math.ceil(Math.max(...D.L.flatMap((p) => p.ses.map((s) => s.m + (durDe(p) || 110) + 10))) / 60) * 60 : 24 * 60;
  const span = Math.max(fin - ini, 240);
  const pos = (m) => (100 * (m - ini) / span).toFixed(2);
  const idCine = D.cines.map((c) => c.id);
  const colorCine = (id) => ["c1", "c2", "c3", "c4"][Math.max(0, idCine.indexOf(id)) % 4];
  const horas = []; for (let m = ini; m <= ini + span; m += 60) horas.push(m);
  const ahora = aMin(hhmm());
  const top = D.L.filter((p) => !p.info.vista && p.ses.length).slice(0, 3);
  const fila = (p) => {
    const dur = durDe(p) || 110;
    // carriles: si dos sesiones se pisan, la segunda baja
    const carriles = [];
    for (const s of p.ses) { let k = carriles.findIndex((fin2) => fin2 <= s.m); if (k < 0) { k = carriles.length; carriles.push(0); } carriles[k] = s.m + dur + 4; s.k = k; }
    return `<div class="tkb-fila ${p.info.vista ? "vista" : ""}" style="--carriles:${carriles.length}">
      <a class="tkb-peli" href="${hrefCart(p)}"><span class="tkb-mini">${posterHTML({ titulo: p.titulo, anio: p.anio, poster: p.poster, generos: p.info.generos })}</span>
        <span class="tkb-pt"><b>${esc(p.titulo)}</b><small>${esc([durCorta(durDe(p)), p.info.generos[0]].filter(Boolean).join(" · "))}</small>
        <span class="tkb-pn">${p.info.vista ? `<span class="tka-vista">${icon("check")}${fmt1(p.info.vista.nota)}</span>` : matchTag(p.info.m.pct, p.info.m.critica)}${faTxt(p)}</span></span></a>
      <div class="tkb-pista">${p.ses.map((s) => `<a class="tkb-s ${colorCine(s.cine)} ${s.pasada ? "pasada" : ""}" style="left:${pos(s.m)}%;width:${(100 * dur / span).toFixed(2)}%;--k:${s.k}" href="${esc(s.url)}" target="_blank" rel="noopener" title="${esc(s.cineN)} · ${s.hora}${s.fin ? `–${s.fin}` : ""} · ${esc(s.ver)} · comprar entrada"><b>${s.hora}</b><span>${esc(s.cineN.split(" ")[0])}${s.vo ? " · VOSE" : ""}${!unDia ? ` · ${diaSemana(s.d).slice(0, 3)}` : ""}</span></a>`).join("")}</div></div>`;
  };
  v.innerHTML = `<div class="tk tk-b">${cabeceraCart(D)}
    ${top.length ? `<div class="tkb-top">${top.map((p, n) => { const s = p.ses.find((x) => !x.pasada) || p.ses[0];
      return `<div class="tkb-tt"><a class="tkb-tt-c" href="${hrefCart(p)}">${posterHTML({ titulo: p.titulo, anio: p.anio, poster: p.poster, generos: p.info.generos })}</a>
        <div class="tkb-tt-i"><span class="tkb-tt-n">${n === 0 ? "La que más te encaja" : `${n + 1}.ª para ti`}</span><a class="tkb-tt-t" href="${hrefCart(p)}">${esc(p.titulo)}</a>
          <span class="tkb-tt-m">${esc([p.director, durCorta(durDe(p))].filter(Boolean).join(" · "))}</span>
          <span class="tka-n">${matchTag(p.info.m.pct, p.info.m.critica)}${faTxt(p)}</span></div>
        <a class="tkb-tt-s" href="${esc(s.url)}" target="_blank" rel="noopener" title="Comprar entrada"><small>${s.d === D.hoy ? "Próxima" : diaSemana(s.d).slice(0, 3)}</small><b>${s.hora}</b><small>${esc(s.cineN)}${s.vo ? " · VOSE" : ""}</small></a></div>`; }).join("")}</div>` : ""}
    ${D.L.length ? `<div class="tkb-leyenda">${D.cines.filter((c) => !D.st.cine || D.st.cine === c.id).map((c) => `<span class="${colorCine(c.id)}"><i></i>${esc(cineCorto2(c.nombre))}</span>`).join("")}<span class="dim">Cada bloque dura lo que la película (+15 min de anuncios). Toca uno para comprar la entrada.</span></div>
    <div class="tkb-parrilla"><div class="tkb-in">
      <div class="tkb-eje"><span></span><div class="tkb-eje-h">${horas.map((m) => `<i style="left:${pos(m)}%">${deMin(m).slice(0, 2)}h</i>`).join("")}</div></div>
      <div class="tkb-filas" style="--lineas:${horas.length}">${D.st.dia === D.hoy && ahora > ini && ahora < ini + span ? `<div class="tkb-ahora" style="--x:${pos(ahora)}"><span>${hhmm()}</span></div>` : ""}
        ${horas.map((m) => `<i class="tkb-linea" style="--x:${pos(m)}"></i>`).join("")}${D.L.map(fila).join("")}</div>
    </div></div>` : `<div class="empty"><div class="h2">Sin sesiones con esos filtros</div></div>`}
    ${preventaTK(D)}</div>`;
  enlazarCart(v, () => { render._keep = true; render(); });
}

// ---------------------------------------------------------------- Estrenos (las dos propuestas)
S.est_ = Object.assign(S.est_ || {}, { gen: S.est_?.gen || "" });
function datosEst() {
  const st = S.est_;
  const hoy = todayISO();
  const idx = carteleraIdx(), anioAct = +hoy.slice(0, 4);
  const anioDe = (e) => e.anio || (idx.get(e.fa) || idx.get(String(e.fa)) || {}).anio || null;
  const all = upcoming().map((e) => ({ ...e, anioPeli: anioDe(e), m: predict(e), pend: S.db.pendientes.some((w) => norm(w.titulo) === norm(e.titulo)),
    vista: isSeen({ titulo: e.titulo, anio: +e.fecha.slice(0, 4), original: e.original, fecha: e.fecha }, seenSet()) }));
  const gens = [...new Set(all.flatMap((e) => (e.generos || []).slice(0, 2)))].sort((a, b) => a.localeCompare(b, "es"));
  let L = st.filter === "parami" ? all.filter((e) => e.m.pct >= 62) : st.filter === "destacados" ? all.filter((e) => e.destacado) : st.filter === "espana" ? all.filter((e) => /España/.test(e.pais || "")) : all;
  if (st.gen) L = L.filter((e) => (e.generos || []).includes(st.gen));
  // semanas de estreno (de viernes a jueves; en España se estrena en viernes)
  const viernes = (f) => { const d = new Date(f + "T12:00"); const back = (d.getDay() + 2) % 7; d.setDate(d.getDate() - back); return d.toISOString().slice(0, 10); };
  const semanas = [];
  for (const e of L) { const k = viernes(e.fecha); let s = semanas.find((x) => x.k === k); if (!s) semanas.push((s = { k, L: [] })); s.L.push(e); }
  semanas.sort((a, b) => a.k.localeCompare(b.k));
  for (const s of semanas) s.L.sort((a, b) => a.fecha.localeCompare(b.fecha) || (b.destacado ? 1 : 0) - (a.destacado ? 1 : 0) || b.m.pct - a.m.pct);
  for (const e of all) e.reestreno = e.anioPeli && e.anioPeli < anioAct - 1 ? e.anioPeli : null;
  const esperas = all.filter((e) => e.fecha > hoy && !e.vista && (e.pend || (e.m.pct >= 70 && !e.reestreno))).sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(0, 8);
  return { st, hoy, all, L, gens, semanas, esperas };
}
const diasHasta = (f) => Math.round((new Date(f + "T12:00") - new Date(todayISO() + "T12:00")) / 864e5);
const nombreSemana = (k, hoy) => { const d = diasHasta(k);
  return d <= 0 ? "En cines esta semana" : d <= 7 ? "Este viernes" : d <= 14 ? "El siguiente" : `En ${Math.round(d / 7)} semanas`; };
function cabeceraEst(D) {
  const st = D.st;
  const upd = S.est.actualizado ? new Date(S.est.actualizado + "T12:00").toLocaleDateString("es-ES", { day: "numeric", month: "long" }) : "";
  return `<div class="tk-cab"><div class="tk-cab-t"><h1 class="tk-h">Próximos estrenos</h1><span class="tk-donde">${icon("calendar")}En cines de España${upd ? ` · actualizado el ${upd}` : ""}</span></div>
    <div class="tk-cab-a"><div class="tk-seg" id="estMode"><button data-m="lista" class="on">Lista</button><button data-m="cal">Calendario</button></div></div></div>
    ${D.esperas.length ? `<div class="tk-esperas"><div class="tk-esp-l">Las que esperas</div>${D.esperas.map((e) => { const n = diasHasta(e.fecha);
      return `<a class="tk-esp" href="${e.fa ? `#/pelicula?fa=${e.fa}` : "#"}" ${e.fa ? "" : `data-rel="${esc(e.fecha + "|" + e.titulo)}"`}><span class="tk-esp-n"><b>${n}</b><small>${n === 1 ? "día" : "días"}</small></span>
        <span class="tk-esp-i"><b>${esc(e.titulo)}</b><small>${diaSemana(e.fecha).slice(0, 3)} ${+e.fecha.slice(8)} ${MESES[+e.fecha.slice(5, 7) - 1].slice(0, 3)} · ${e.pend ? "en tus pendientes" : `${e.m.pct} % para ti`}</small></span></a>`; }).join("")}</div>` : ""}
    <div class="tk-filtros">
      <div class="tk-seg" id="estF">${[["todos", "Todos"], ["parami", "Encajan contigo"], ["destacados", "Los grandes"], ["espana", "Españolas"]].map(([k, l]) => `<button data-f="${k}" class="${st.filter === k ? "on" : ""}">${l}</button>`).join("")}</div>
      <label class="tk-orden">Género <select id="estGen"><option value="">Todos</option>${D.gens.map((g) => `<option ${st.gen === g ? "selected" : ""}>${esc(g)}</option>`).join("")}</select></label>
      <span class="tk-res" style="margin:0"><b>${D.L.length}</b> estrenos</span></div>`;
}
function enlazarEst(v, rehacer) {
  const st = S.est_;
  $$("#estF button", v).forEach((b) => (b.onclick = () => { st.filter = b.dataset.f; rehacer(); }));
  const g = $("#estGen", v); if (g) g.onchange = () => { st.gen = g.value; rehacer(); };
  $$("#estMode button", v).forEach((b) => (b.onclick = () => { st.mode = b.dataset.m; rehacer(); }));
  const mas = $("#estMas", v); if (mas) mas.onclick = () => { st.todo = true; rehacer(); };
}
const avisarBtn = (e) => (e.vista || ro() ? "" : e.pend ? `<span class="tk-avisa on" title="Está en tus pendientes: te aviso cuando llegue a tus cines">${icon("bookmark")}Te aviso</span>`
  : `<button class="tk-avisa" data-relwant="${esc(e.fecha + "|" + e.titulo)}" title="Guardar en pendientes y avisarme cuando llegue a mis cines">${icon("bookmark")}Avisarme</button>`);
const hrefEst = (e) => (e.fa ? `#/pelicula?fa=${e.fa}` : "");
function semanasVisibles(D) {
  const lim = addDays(D.hoy, 35);
  const cerca = D.semanas.filter((s) => s.k <= lim);
  const ver = D.st.todo || !cerca.length ? D.semanas : cerca;
  const resto = D.semanas.filter((s) => !ver.includes(s)).reduce((t, s) => t + s.L.length, 0);
  return { ver, resto, mas: resto ? `<div class="more"><button class="btn" id="estMas">Ver más adelante · ${resto} ${resto === 1 ? "estreno" : "estrenos"}</button></div>` : "" };
}
const talonSemana = (s, hoy) => { const f = new Date(s.k + "T12:00");
  return `<div class="tk-sem-talon"><small>${nombreSemana(s.k, hoy)}</small><b>${f.getDate()}</b><small>${MESES[f.getMonth()].slice(0, 3)} · viernes</small><span>${s.L.length} ${s.L.length === 1 ? "estreno" : "estrenos"}</span></div>`; };

// A: cada semana es un bloque de entradas pequeñas en dos columnas
function estA(v) {
  const D = datosEst();
  if (D.st.mode === "cal") return SUB_EST0(v);
  const { ver, mas } = semanasVisibles(D);
  v.innerHTML = `<div class="tk tk-a">${cabeceraEst(D)}
    ${ver.map((s) => `<section class="tka-sem">${talonSemana(s, D.hoy)}<div class="tka-sem-l">${s.L.map((e) => `<article class="tka-e ${e.vista ? "vista" : ""}" ${hrefEst(e) ? `data-href="${hrefEst(e)}"` : `data-rel="${esc(e.fecha + "|" + e.titulo)}"`}>
        <span class="tka-e-c">${posterHTML({ ...e, anio: e.fecha.slice(0, 4) })}</span>
        <div class="tka-e-i"><span class="tka-e-f">${diaSemana(e.fecha).slice(0, 3)} ${+e.fecha.slice(8)}${e.reestreno ? ` · <em>reestreno de ${e.reestreno}</em>` : e.destacado ? ` · <em>gran estreno</em>` : ""}</span><b class="tka-e-t">${esc(e.titulo)}</b>
          <span class="tka-m">${esc([e.director, e.pais, durCorta(e.duracion)].filter(Boolean).join(" · "))}</span>
          ${e.sinopsis ? `<p class="tka-e-s">${esc(e.sinopsis)}</p>` : ""}</div>
        <div class="tka-e-d">${e.vista ? `<span class="tka-vista">${icon("check")}Vista</span>` : matchTag(e.m.pct, e.m.critica)}${faTxt(e)}${avisarBtn(e)}</div></article>`).join("")}</div></section>`).join("") || `<div class="empty"><div class="h2">Sin estrenos con ese filtro</div></div>`}
    ${mas}</div>`;
  $$(".tka-e[data-href]", v).forEach((a) => (a.onclick = (ev) => { if (!ev.target.closest("[data-relwant]")) location.hash = a.dataset.href; }));
  enlazarEst(v, () => { render._keep = true; render(); });
}
// B: cada semana es una tira de carteles con su talón (nota, % y avisarme)
function estB(v) {
  const D = datosEst();
  if (D.st.mode === "cal") return SUB_EST0(v);
  const { ver, mas } = semanasVisibles(D);
  v.innerHTML = `<div class="tk tk-b">${cabeceraEst(D)}
    ${ver.map((s) => `<section class="tkb-sem">${talonSemana(s, D.hoy)}<div class="tkb-sem-l">${s.L.map((e) => `<div class="tkb-e ${e.vista ? "vista" : ""}">
        <a class="tkb-e-c" ${hrefEst(e) ? `href="${hrefEst(e)}"` : `data-rel="${esc(e.fecha + "|" + e.titulo)}"`}>${posterHTML({ ...e, anio: e.fecha.slice(0, 4) })}${e.reestreno ? `<span class="tkb-dest re">Reestreno · ${e.reestreno}</span>` : e.destacado ? `<span class="tkb-dest">Gran estreno</span>` : ""}</a>
        <div class="tkb-e-talon"><span>${e.vista ? `<span class="tka-vista">${icon("check")}Vista</span>` : matchTag(e.m.pct, e.m.critica)}</span>${faTxt(e)}${e.vista || ro() ? "" : e.pend ? `<span class="tkb-bm on" title="En tus pendientes: te aviso">${icon("bookmark")}</span>` : `<button class="tkb-bm" data-relwant="${esc(e.fecha + "|" + e.titulo)}" title="Avisarme cuando llegue a mis cines">${icon("bookmark")}</button>`}</div>
        <b class="tkb-e-t">${esc(e.titulo)}</b><span class="tkb-e-m">${diaSemana(e.fecha).slice(0, 3)} ${+e.fecha.slice(8)} · ${esc([splitDir(e.director || "")[0], durCorta(e.duracion)].filter(Boolean).join(" · "))}</span></div>`).join("")}</div></section>`).join("") || `<div class="empty"><div class="h2">Sin estrenos con ese filtro</div></div>`}
    ${mas}</div>`;
  enlazarEst(v, () => { render._keep = true; render(); });
}

// ---------------------------------------------------------------- enganche: sin «d», las páginas de siempre
const SUB_CART0 = SUB.cartelera, SUB_EST0 = SUB.estrenos;
SUB.cartelera = (v, qs) => { const d = TK.dis(); return d === "a" ? cartA(v) : d === "b" ? cartB(v) : SUB_CART0(v, qs); };
SUB.estrenos = (v, qs) => { const d = TK.dis(); return d === "a" ? estA(v) : d === "b" ? estB(v) : SUB_EST0(v, qs); };
