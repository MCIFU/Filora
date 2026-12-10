// Filora · Inicio («Sala de cine»). Arriba, tus 5 películas para hoy (de lo que puedes ver hoy: tus plataformas, tus cines
// y tus pendientes disponibles), con dónde verlas; debajo, «Tu mes» con un acceso para apuntar lo que viste y filas de
// carteles. Las filas se eligen y ordenan en Personalizar (prefs().inicio2, SECCIONES_INICIO).
// Comparte el ámbito global con app.js; usa el catálogo de explorar.js (catalogo, deJW, conPct, pksActivos…).

const veredictoChip = (m) => { const n = m.nivel || nivelAfinidad(m.pct, m.critica); return `<span class="vchip nivel-${n.cls}">${n.txt} · ${m.pct} %</span>`; };
const etiquetaDia = (d) => (d === todayISO() ? "Hoy" : d === addDays(todayISO(), 1) ? "Mañana" : `${diaSemana(d)} ${+d.slice(8)}`);
const N_HOY = 5;

// número pseudoaleatorio estable a partir de un texto (la fecha): las de hoy no cambian al recargar, sí cada día
function semilla(txt) { let h = 2166136261; for (const c of txt) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }
function barajar(L, txt) { const azar = semilla(txt); for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } return L; }
// de las que más te encajan, 5 que cambian cada día (antes eran 3)
function tresParaHoy(recs, n = N_HOY) {
  return barajar(recs.filter((r) => !r.pend).slice(0, n * 3), todayISO()).slice(0, n).sort((a, b) => b.m.pct - a.m.pct);
}

function datosInicio() {
  const pr = profile();
  const pelis = S.db.peliculas;
  const hoy = todayISO(), ahora = hhmm();
  const recs = topRecs(30, { variedad: 1 });
  const dias = typeof diasCartelera === "function" ? diasCartelera() : [];
  const diaCine = dias[0] || null;
  const sesiones = (p) => p.cines.flatMap((c) => c.versiones.flatMap((v) => ((v.dias || {})[diaCine] || []).map((x) => ({ hora: x.hora, cine: c.nombre.replace("Premium ", ""), url: x.url }))))
    .filter((x) => diaCine !== hoy || x.hora >= ahora).sort((a, b) => a.hora.localeCompare(b.hora));
  // en tus cines: las que aún tienen sesión hoy, por tu %
  const enCines = diaCine ? enCartelera(diaCine).filter((p) => !p.info.vista && sesiones(p).length).sort((a, b) => b.info.m.pct - a.info.m.pct) : [];
  const ultimas = [...pelis].sort((a, b) => String(fechaDe(b) || "").localeCompare(String(fechaDe(a) || ""))).slice(0, 14);
  return { pr, pelis, recs, diaCine, enCines, sesiones, ultimas, hoy };
}

// ---------------------------------------------------------------- lo que puedes ver hoy (tus plataformas, cines, pendientes)
// El catálogo de tus plataformas (JustWatch, /api/explorar; caché 6 h en el servidor) con tu %, para la portada y las filas.
const INI = { pool: null, pk: "", dia: "" };
async function poolPlataformas() {
  const pk = typeof pksActivos === "function" ? pksActivos().join(",") : "";
  if (INI.pool && INI.pk === pk && INI.dia === todayISO()) return INI.pool;
  if (typeof catalogo !== "function") return [];
  const base = { pk, tipo: "suscripcion", votos: 3000 };
  const [a, b] = await Promise.all([catalogo({ ...base, orden: "popular" }), catalogo({ ...base, orden: "imdb", votos: 20000 })]);
  const vistos = new Set(), L = [];
  for (const x of [...(a.items || []), ...(b.items || [])].map(deJW)) {
    const k = (x.ids || {}).imdb || norm(x.titulo);
    if (vistos.has(k) || vistaYa(x) || !coincide(x) || (x.duracion && x.duracion < 60)) continue;
    vistos.add(k); L.push(conPct(x));
  }
  INI.pool = L.sort((x, y) => ((y.m || {}).pct ?? 0) - ((x.m || {}).pct ?? 0)); INI.pk = pk; INI.dia = todayISO();
  return INI.pool;
}
// dónde verla, en una línea: «En Netflix» o «En Yelmo · 20:30»
function dondeHoy(it) {
  if (it.sesion) return `<span class="ia-donde">${icon("ticket")}En ${esc(it.sesion.cine)} · <b>${it.sesion.hora}</b></span>`;
  const V = typeof ofertasValidas === "function" ? ofertasValidas(it).filter((x) => PLAT[x.k]) : [];
  if (!V.length) return "";
  const k = V[0].k;
  return `<span class="ia-donde"><img src="${PLAT[k].i}" alt="">En ${esc(nombrePlat(k))}${V.length > 1 ? ` <small>y ${V.length - 1} más</small>` : ""}</span>`;
}
// tus 5 de hoy: de lo que puedes ver hoy, las 15 que más te encajan, barajadas con la fecha (cambian cada día)
async function cincoParaHoy(D) {
  const pool = await poolPlataformas().catch(() => []);
  const cines = D.enCines.slice(0, 8).map((p) => conPct({ titulo: p.titulo, anio: p.anio, poster: p.poster, generos: p.info.generos || p.generos || [], director: p.director, pais: p.pais, fa: p.fa, ids: { filmaffinity: p.fa }, faNota: p.faNota, faCrit: p.faCrit, premios: p.premios, sesion: D.sesiones(p)[0], fuente: "cine" }));
  const vistos = new Set(), L = [];
  for (const x of [...cines, ...pool]) { const k = norm(x.titulo); if (!vistos.has(k) && x.m && !x.m.vetada) { vistos.add(k); L.push(x); } }
  L.sort((a, b) => b.m.pct - a.m.pct);
  let cinco = barajar(L.slice(0, 15), todayISO()).slice(0, N_HOY);
  if (cinco.length < N_HOY) cinco = [...cinco, ...tresParaHoy(D.recs, N_HOY).filter((r) => !vistos.has(norm(r.titulo)))].slice(0, N_HOY); // sin catálogo (web sin API): las de siempre
  return cinco.sort((a, b) => b.m.pct - a.m.pct);
}

// ---- fondo de la portada (Personalizar › Detalles): el cartel de la película que enseña (por defecto), el de tu favorita,
// el de la última que viste o ninguno
function fondoInicio(h) {
  const modo = prefs().fondoInicio, P = (S.db && S.db.peliculas || []).filter((p) => p.poster);
  if (modo === "no") return null;
  if (modo === "favorita") {
    const L = P.filter((p) => p.favorita), base = L.length ? L : P;
    const m = base.reduce((a, p) => (a && (a.nota ?? -1) >= (p.nota ?? -1) ? a : p), null);
    return m ? m.poster : h.poster;
  }
  if (modo === "ultima") {
    const m = P.reduce((a, p) => (a && (a.fechaVisto || a.añadido || "") >= (p.fechaVisto || p.añadido || "") ? a : p), null);
    return m ? m.poster : h.poster;
  }
  return h.poster;
}
// ---- portada: una de las 5, con flechas a los lados
function portadaHoy(L, i) {
  const n = L.length, h = L[i];
  const flecha = (d, ic, txt) => (n > 1 ? `<button class="ia-flecha ia-${d}" data-hoy="${d}" aria-label="${txt}" title="${txt}">${icon(ic)}</button>` : "");
  const enlace = h.fuente === "cine" && h.fa ? `#/pelicula?fa=${h.fa}` : fichaDe(h);
  const fondo = fondoInicio(h);
  return `${fondo ? `<div class="ia-fondo" style="background-image:url('${esc(fondo)}')"></div>` : ""}
    ${flecha("ant", "chevleft", "Anterior")}
    <div class="ia-hero-in">
      <a class="ia-cartel" href="${enlace}">${posterHTML(h)}</a>
      <div class="ia-texto">
        <div class="eyebrow">Tus películas para hoy${n > 1 ? ` · <b>${i + 1}</b> de ${n}` : ""}</div>
        <h1 class="ia-t">${esc(tit(h))}</h1>
        <div class="ia-meta">${esc([h.anio, h.director, h.pais].filter(Boolean).join(" · "))}</div>
        <div class="ia-ver">${veredictoChip(h.m)}<span class="ia-pred">Te daría un <b>${fmt1(h.m.nota)}</b></span>${dondeHoy(h)}</div>
        ${h.m.why.length ? `<ul class="ia-why">${h.m.why.slice(0, 3).map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}
        <div class="ia-acc"><a class="btn btn-primary" href="${enlace}">Ver ficha</a>${ro() ? "" : `<button class="btn" data-hoyvista="${i}">${icon("check")}La he visto</button>${!h.pend ? `<button class="btn" data-hoypend="${i}">${icon("bookmark")}A pendientes</button>` : ""}`}</div>
        ${n > 1 ? `<div class="ia-puntos">${L.map((_, k) => `<button class="${k === i ? "on" : ""}" data-hoyn="${k}" aria-label="Película ${k + 1} de ${n}"></button>`).join("")}</div>` : ""}
      </div>
    </div>
    ${flecha("sig", "chevright", "Siguiente")}`;
}

// ---------------------------------------------------------------- «Tu mes» y apuntar lo que viste
function tuMesHTML(pelis) {
  const hoy = todayISO(), mes = hoy.slice(0, 7), d = new Date(hoy + "T12:00");
  const mesAnt = new Date(d.getFullYear(), d.getMonth() - 1, 15).toISOString().slice(0, 7);
  const de = (m) => pelis.filter((p) => String(fechaDe(p) || "").startsWith(m));
  const E = de(mes), A = de(mesAnt).filter((p) => { const dd = +String(fechaDe(p)).slice(8, 10); return !dd || dd <= d.getDate(); }); // el mes pasado, hasta el mismo día
  const notas = E.map((p) => p.nota).filter((n) => n != null);
  // racha: semanas seguidas (hasta esta o la anterior) con al menos una película
  const semana = (iso) => { const x = new Date(iso + "T12:00"); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
  const conPeli = new Set(pelis.map(fechaDe).filter((f) => f && String(f).length >= 10).map((f) => semana(String(f).slice(0, 10))));
  let racha = 0, s = semana(hoy);
  if (!conPeli.has(s)) s = addDays(s, -7);
  while (conPeli.has(s)) { racha++; s = addDays(s, -7); }
  const dif = E.length - A.length;
  const nombreMes = MESES[d.getMonth()];
  return `<section class="ia-mes">
    <div class="ia-mes-c"><div class="ia-mes-t">Tu ${nombreMes}</div>
      <div><b>${E.length}</b><span>${E.length === 1 ? "película" : "películas"}${A.length || E.length ? ` · <em class="${dif >= 0 ? "sube" : "baja"}">${dif >= 0 ? "+" : "−"}${Math.abs(dif)} que en ${MESES[(d.getMonth() + 11) % 12]}</em>` : ""}</span></div>
      <div><b>${fmtInt(E.reduce((t, p) => t + (p.duracion || 0), 0) / 60)}</b><span>horas</span></div>
      <div><b>${notas.length ? fmt1(mean(notas)) : "–"}</b><span>tu media</span></div>
      <div><b>${racha}</b><span>${racha === 1 ? "semana seguida" : "semanas seguidas"} viendo cine</span></div></div>
    ${ro() ? "" : `<form class="ia-apunta" id="iaApunta"><label>¿Viste algo ayer?</label><input class="input" id="iaApuntaQ" placeholder="Escribe el título…" autocomplete="off"><button class="btn btn-primary">Apuntar</button></form>`}
  </section>`;
}

// ---------------------------------------------------------------- filas de carteles
const filaInicio = (titulo, enlace, txt, items, id = "") => (items || id ? `<section class="ia-fila" ${id ? `id="${id}"` : ""}>${items ? `${sectionHead(titulo, enlace, txt)}<div class="ia-tira">${items}</div>` : ""}</section>` : "");
const tarjetaIni = (it, sub = "", extra = "") => `<a class="ia-c" href="${it.fuente === "cine" && it.fa ? `#/pelicula?fa=${it.fa}` : fichaDe(it)}"><span class="ia-c-cartel">${posterHTML(it)}${it.m ? matchTag(it.m.pct, it.m.critica) : ""}${extra}${it.pl ? `<span class="ia-c-pl">${typeof logosDe === "function" ? logosDe(it) : ""}</span>` : ""}</span>
  <span class="ia-c-t">${esc(tit(it))}</span><span class="ia-c-s">${sub}</span></a>`;
// «Ya puedes ver»: tus pendientes que ya están (cine o tus plataformas) y lo que acaba de llegar a tus plataformas
function avisosInicioHTML() {
  const L = S.avisos ? [...S.avisos].map(([id, a]) => [S.db.pendientes.find((w) => w.id === id), a.filter((x) => x.tipo !== "estreno")]).filter(([w, a]) => w && a.length) : [];
  const pend = L.slice(0, 10).map(([w, a]) => `<a class="ia-c" href="#/pendientes"><span class="ia-c-cartel">${posterHTML(w)}<span class="ia-tag pend">Pendiente</span></span><span class="ia-c-t">${esc(tit(w))}</span><span class="ia-c-s">${esc(a[0].txt)}</span></a>`);
  const ya = new Set(L.map(([w]) => norm(w.titulo)));
  const nov = (INI.nov || []).filter((x) => !ya.has(norm(x.titulo))).slice(0, 14).map((x) => tarjetaIni(x, esc([x.anio, x.imdbNota ? `IMDb ${fmt1(x.imdbNota[0])}` : ""].filter(Boolean).join(" · ")), `<span class="ia-tag nueva">Nueva</span>`));
  const items = [...pend, ...nov];
  return items.length ? `${sectionHead("Ya puedes ver", "#/coleccion?ver=porver", "Por ver")}<p class="ia-sub">Tus pendientes que ya están disponibles y lo que acaba de llegar a tus plataformas</p><div class="ia-tira">${items.join("")}</div>` : "";
}
async function cargarNovedadesInicio() {
  if (INI.nov && INI.novDia === todayISO()) return;
  const pk = typeof pksActivos === "function" ? pksActivos().join(",") : "";
  const nov = await fetch(`${API_WEB}/api/novedades?pk=${pk}&dias=7`, { signal: AbortSignal.timeout(25000) }).then((r) => (r.ok ? r.json() : [])).catch(() => []);
  INI.nov = (nov || []).map(deJW).filter((x) => !vistaYa(x) && coincide(x)).map(conPct).sort((a, b) => ((b.m || {}).pct ?? 0) - ((a.m || {}).pct ?? 0));
  INI.novDia = todayISO();
}
// «Tal día como hoy»: lo que viste estos días de otros años
function talDiaHTML(pelis, hoy) {
  const md = (f) => String(f).slice(5, 10), cerca = new Set([-2, -1, 0, 1, 2].map((d) => md(addDays(hoy, d))));
  const L = pelis.filter((p) => { const f = fechaDe(p); return f && String(f).slice(0, 4) < hoy.slice(0, 4) && cerca.has(md(f)); })
    .sort((a, b) => String(fechaDe(b)).localeCompare(String(fechaDe(a)))).slice(0, 12);
  return L.map((p) => { const anos = +hoy.slice(0, 4) - +String(fechaDe(p)).slice(0, 4);
    return `<div class="ia-c" data-open="${p.id}"><span class="ia-c-cartel">${posterHTML(p)}${scoreBadge(p.nota)}</span><span class="ia-c-t">${esc(tit(p))}</span><span class="ia-c-s">Hace ${anos === 1 ? "un año" : `${anos} años`} · ${fechaLarga(fechaDe(p))}</span></div>`; }).join("");
}
// «Se estrenan pronto y te interesan»: próximos 2 meses, de tus directores o con buen %, con cuenta atrás
function prontoHTML(pr, hoy) {
  const dirs = new Set([...pr.directors.values()].filter((d) => d.adj > 0.2).map((d) => d.key));
  // los estrenos no traen año: el de su ficha en la cartelera (así se ven los reestrenos, como «Dune» de 2021)
  const idx = typeof carteleraIdx === "function" && S.cart ? carteleraIdx() : new Map();
  const anioDe = (e) => e.anio || (idx.get(e.fa) || idx.get(+e.fa) || idx.get(String(e.fa)) || {}).anio || null;
  return upcoming().filter((e) => e.fecha > hoy && e.fecha <= addDays(hoy, 60)).map((e) => ({ ...e, anio: anioDe(e), m: predict(e), tuyo: splitDir(e.director).some((d) => dirs.has(d)) }))
    .filter((e) => (e.tuyo || e.m.pct >= 60) && !vistaYa(e) && !(e.anio && e.anio < +hoy.slice(0, 4) - 1)).sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(0, 14)
    .map((e) => `<a class="ia-c" href="${e.fa ? `#/pelicula?fa=${e.fa}` : "#/cartelera?t=estrenos"}"><span class="ia-c-cartel">${posterHTML(e)}${matchTag(e.m.pct, e.m.critica)}<span class="ia-tag prox"><b>${+e.fecha.slice(8)}</b>${MESES[+e.fecha.slice(5, 7) - 1].slice(0, 3)}</span></span>
      <span class="ia-c-t">${esc(tit(e))}</span><span class="ia-c-s">${esc(faltaPara(e.fecha))}${e.tuyo ? ` · de ${esc(splitDir(e.director)[0])}` : ""}</span></a>`).join("");
}
// «Sigue con…»: de cada director que te gusta, la que más te encaja de las que te faltan
async function sigueConHTML() {
  if (typeof filmografiasDirectores !== "function") return "";
  const F = (await filmografiasDirectores().catch(() => [])).filter((f) => f.faltan.length && f.vistas >= 2).slice(0, 8);
  const L = F.map((f) => ({ f, x: f.faltan.map((y) => ({ ...y, m: predict(y) })).sort((a, b) => b.m.pct - a.m.pct)[0] })).filter((o) => o.x);
  const cart = typeof cartelesWiki === "function" ? await cartelesWiki(L.map((o) => o.x.w).filter(Boolean)).catch(() => ({})) : {};
  return L.map(({ f, x }) => tarjetaIni({ ...x, poster: cart[x.w] || null }, `De ${esc(f.director)} te faltan <b>${f.faltan.length}</b> · has visto ${f.vistas} de ${f.total}`)).join("");
}
// «Temporada de premios» (diciembre a marzo): las candidatas de la última edición de los Goya y los Óscar que te faltan
async function premiosTemporadaHTML() {
  const mes = new Date().getMonth() + 1;
  if (!(mes === 12 || mes <= 3) || typeof pelisDePremio !== "function") return "";
  const out = [];
  for (const id of ["goya", "oscar"]) {
    try {
      const D = await cargarPremio(id);
      const cat = (D.categorias.find((c) => !c.persona) || {}).id;
      const L = await pelisDePremio(id, cat, false);
      const ult = Math.max(...L.map((x) => x.edicion));
      // la ganadora primero
      for (const x of L.filter((y) => y.edicion === ult && !vistaYa(y)).sort((u, v) => (v.gano ? 1 : 0) - (u.gano ? 1 : 0))) out.push({ ...conPct(x), premio: id, nombre: `${PREMIOS_ORDEN.find(([k]) => k === id)[1]} ${ult}` });
    } catch (e) { /* sin datos de ese premio */ }
  }
  return out.slice(0, 14).map((x) => tarjetaIni(x, esc(x.nombre), `<span class="ia-tag premio ${x.gano ? "gana" : ""}"><i>${estatuilla(x.premio)}</i>${x.gano ? "Ganadora" : "Candidata"}</span>${x.gano ? `<span class="ia-marco"></span>` : ""}`)).join("");
}

function inicioSala(v) {
  const D = datosInicio();
  const hoy = D.hoy;
  const enHoy = new Set();
  const encantarTit = () => (typeof misPlataformas === "function" && misPlataformas().length ? "Te van a encantar · en tus plataformas" : "Te van a encantar · en plataformas");
  const FILAS = {
    mes: () => tuMesHTML(D.pelis),
    cines: () => filaInicio(D.diaCine ? `${etiquetaDia(D.diaCine)} en tus cines` : "Tus cines", "#/cartelera", "Toda la cartelera", D.enCines.slice(0, 14).map((p) => { const s = D.sesiones(p);
      return `<a class="ia-c" href="${p.fa ? `#/pelicula?fa=${p.fa}` : "#/cartelera"}"><span class="ia-c-cartel">${posterHTML({ titulo: p.titulo, anio: p.anio, poster: p.poster, generos: p.info.generos })}${matchTag(p.info.m.pct, p.info.m.critica)}</span>
        <span class="ia-c-t">${esc(tit(p))}</span>${s[0] ? `<span class="ia-prox"><b>${s[0].hora}</b>${esc(s[0].cine)}</span>` : ""}<span class="ia-horas">${s.slice(1, 4).map((x) => `<i title="${esc(x.cine)}">${x.hora}</i>`).join("")}</span></a>`; }).join("")),
    avisos: () => `<section class="ia-fila" id="avisosInicio">${avisosInicioHTML()}</section>`,
    encantar: () => `<section class="ia-fila" id="iaEncantar">${sectionHead(encantarTit(), "#/coleccion?ver=porver", "Por ver")}<div class="ia-tira"><div class="cargando"><span class="bobina"></span></div></div></section>`,
    sigue: () => `<section class="ia-fila" id="iaSigue" hidden></section>`,
    pronto: () => filaInicio("Se estrenan pronto y te interesan", "#/cartelera?t=estrenos", "Calendario", prontoHTML(D.pr, hoy)),
    ultimas: () => filaInicio("Lo último que has visto", "#/coleccion", "Toda la colección", D.ultimas.map((p) =>
      `<div class="ia-c" data-open="${p.id}"><span class="ia-c-cartel">${posterHTML(p)}${scoreBadge(p.nota)}</span><span class="ia-c-t">${esc(tit(p))}</span><span class="ia-c-s">${fechaDe(p) ? (String(fechaDe(p)).length >= 10 ? fechaLarga(fechaDe(p)) : fechaVistaTxt(fechaDe(p))) : ""}</span></div>`).join("")),
    taldia: () => filaInicio("Tal día como hoy", "#/anio", "Tu año en cine", talDiaHTML(D.pelis, hoy)),
    premios: () => `<section class="ia-fila" id="iaPremios" hidden></section>`,
    amigos: () => `<section class="ia-fila" id="iaAmigos" hidden></section>`,
    estrenos: () => filaInicio("Próximos estrenos", "#/cartelera?t=estrenos", "Calendario", upcoming().filter((e) => e.fecha > hoy && e.fecha <= addDays(hoy, 45)).map((e) => ({ ...e, m: predict(e) })).sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(0, 14).map((e) =>
      `<a class="ia-c" href="${e.fa ? `#/pelicula?fa=${e.fa}` : "#/cartelera?t=estrenos"}"><span class="ia-c-cartel">${posterHTML(e)}${matchTag(e.m.pct, e.m.critica)}</span><span class="ia-c-t">${esc(tit(e))}</span><span class="ia-c-s">${esc(faltaPara(e.fecha))}</span></a>`).join("")),
  };
  const P = prefs();
  const conHoy = P.inicio2.includes("hoy") && !ro();
  v.innerHTML = `<div class="ini-sala">
    ${conHoy ? `<section class="ia-hero" id="iaHoy"><div class="ia-hero-in ia-cargando"><div class="cargando"><span class="bobina"></span>Eligiendo tus 5 películas para hoy…</div></div></section>` : ""}
    ${P.inicio2.filter((k) => FILAS[k]).map((k) => FILAS[k]()).join("")}
    <p class="ia-pie"><b>${fmtInt(D.pelis.length)}</b> películas · <b>${fmtInt(D.pelis.reduce((a, p) => a + (p.duracion || 0), 0) / 60)}</b> horas · media <b>${fmt2(D.pr.mu)}</b> · <a href="#/estadisticas">tus números</a> · <a href="#/personalizar">personalizar Inicio</a></p></div>`;
  const yo = location.hash;
  const vivo = () => location.hash === yo && document.body.contains(v.firstElementChild);
  if ($("#iaAmigos") && typeof pintarAmigosInicio === "function") pintarAmigosInicio($("#iaAmigos"), vivo);
  // apuntar lo que viste ayer: el formulario de siempre con el título y la fecha
  const ap = $("#iaApunta");
  if (ap) ap.onsubmit = (e) => { e.preventDefault(); openForm(null, { titulo: $("#iaApuntaQ").value.trim(), fechaVisto: addDays(todayISO(), -1) }); };
  // portada (5) y «Te van a encantar» en tus plataformas
  cincoParaHoy(D).then((L) => {
    if (!vivo()) return;
    L.forEach((x) => enHoy.add(norm(x.titulo)));
    const hero = $("#iaHoy");
    if (hero) {
      if (!L.length) hero.remove();
      else {
        const ir = (k) => { S.iniHoy = (k + L.length) % L.length; hero.innerHTML = portadaHoy(L, S.iniHoy); };
        ir(S.iniHoy || 0);
        hero.addEventListener("click", async (e) => {
          const b = e.target.closest("[data-hoy],[data-hoyn],[data-hoyvista],[data-hoypend]");
          if (!b) return;
          const i = S.iniHoy || 0, h = L[i];
          if (b.dataset.hoyvista != null) return openForm(null, { titulo: h.titulo, tituloOriginal: h.tituloOriginal || "", anio: h.anio || "", director: h.director || "", pais: h.pais || "", generos: h.generos || [], duracion: h.duracion || "", poster: h.poster || null, ids: h.ids || {} });
          if (b.dataset.hoypend != null) { b.disabled = true; await addPending({ titulo: h.titulo, tituloOriginal: h.tituloOriginal, anio: h.anio, poster: h.poster, ids: h.ids, director: h.director, generos: h.generos, imdbNota: h.imdbNota }, "Desde Inicio"); b.innerHTML = `${icon("check")}En pendientes`; return; }
          ir(b.dataset.hoyn != null ? +b.dataset.hoyn : b.dataset.hoy === "sig" ? i + 1 : i - 1);
        });
        // en el móvil, deslizar el dedo también cambia de película
        let x0 = null;
        hero.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true });
        hero.addEventListener("touchend", (e) => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 50) ir((S.iniHoy || 0) + (dx < 0 ? 1 : -1)); });
      }
    }
    const enc = $("#iaEncantar");
    if (enc) poolPlataformas().catch(() => []).then((pool) => {
      if (!vivo()) return;
      let L2 = pool.filter((x) => !enHoy.has(norm(x.titulo)) && x.m.pct >= 55).slice(0, 14);
      if (!L2.length) L2 = D.recs.filter((r) => !enHoy.has(norm(r.titulo)) && !r.pend && r.m.pct >= 50).slice(0, 14); // sin catálogo: las de siempre
      const tira = $(".ia-tira", enc);
      if (!L2.length) { enc.remove(); return; }
      tira.innerHTML = L2.map((x) => tarjetaIni(x, esc([x.anio, splitDir(x.director)[0]].filter(Boolean).join(" · ")))).join("");
      if (typeof pedirNotasWeb === "function") pedirNotasWeb(tira);
    });
  });
  // novedades de tus plataformas (junto a tus pendientes disponibles)
  if (P.inicio2.includes("avisos")) cargarNovedadesInicio().then(() => { const b = $("#avisosInicio"); if (b && vivo()) b.innerHTML = avisosInicioHTML(); });
  // filas que piden datos: sigue con…, temporada de premios
  const sig = $("#iaSigue");
  if (sig) sigueConHTML().then((h) => { if (h && vivo()) { sig.innerHTML = `${sectionHead("Sigue con…", "#/recomendaciones", "Para ti")}<div class="ia-tira">${h}</div>`; sig.hidden = false; } });
  const pre = $("#iaPremios");
  if (pre) premiosTemporadaHTML().then((h) => { if (h && vivo()) { pre.innerHTML = `${sectionHead("Temporada de premios", "#/premios", "Premios")}<p class="ia-sub">Las candidatas de los últimos Goya y Óscar que te faltan</p><div class="ia-tira">${h}</div>`; pre.hidden = false; } });
}
