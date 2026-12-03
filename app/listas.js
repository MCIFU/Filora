// ---------------------------------------------------------------- Listas (dic-2026)
// Listas de películas (app/data/listas.json, de tools/listas.py: IMDb + Wikidata + temas elegidos por Filora),
// dos que salen de tus datos («Estrenos más esperados» y «Hechas para ti») y TUS listas (preferencias.listas de tu
// perfil; sin cuenta, localStorage filora.listas). Dos propuestas para elegir: ?d=a «Estantería» y ?d=b «Ranking».
S.lis = Object.assign({ f: "", orden: "puesto", vista: "", q: "", d: "" }, S.lis || {});
let LISTAS = null;
async function cargarListas() {
  if (LISTAS) return LISTAS;
  try { const r = await fetch("data/listas.json"); if (r.ok) LISTAS = await r.json(); } catch (e) { /* sin listas */ }
  return LISTAS || { grupos: [], listas: [], pelis: {} };
}
const cartelImdb = (c) => (c ? `https://m.media-amazon.com/images/M/${c}._V1_SX342.jpg` : null);
// una película de las listas (por su id de IMDb) en el formato de Filora
function peliDeTT(tt, extra = {}) {
  const x = (LISTAS && LISTAS.pelis[tt]) || {};
  const pc = typeof cacheLeer === "function" ? cacheLeer("poster." + tt, 30) : null;
  const q = x.q || extra.q, fa = x.fa || extra.fa;
  return { titulo: x.t || extra.t || "", tituloOriginal: x.o || x.t || extra.t || "", anio: x.a || extra.a || null, director: x.d || "", generos: x.g || [], pais: x.p || "",
    duracion: x.m || null, imdbNota: x.r ? [x.r, x.v] : null, ids: { imdb: tt, ...(q ? { wikidata: q } : {}), ...(fa ? { filmaffinity: fa } : {}) }, fa: fa || null,
    poster: extra.poster || cartelImdb(x.c) || (pc && pc.poster) || null };
}
// un elemento de TUS listas → película
const peliDeItem = (it) => (it.tt ? peliDeTT(it.tt, it) : { titulo: it.t, tituloOriginal: it.t, anio: it.a || null, generos: [], ids: it.q ? { wikidata: it.q } : {}, fa: it.fa || null, poster: it.poster || null });
// y al revés: lo que se guarda de una película en tus listas
const itemDe = (p) => { const x = { t: p.titulo }; if (p.anio) x.a = +p.anio || undefined; const ids = p.ids || {};
  if (ids.imdb) x.tt = ids.imdb; if (ids.wikidata) x.q = ids.wikidata; const fa = ids.filmaffinity || p.fa; if (fa) x.fa = String(fa); if (p.poster) x.poster = p.poster; x.add = todayISO(); return x; };
const claveItem = (x) => x.tt || x.q || (x.fa ? "fa" + x.fa : norm(x.t) + "|" + (x.a || ""));

// ---------------------------------------------------------------- tus listas
function misListas() {
  const p = S.db && S.db.preferencias;
  let local = [];
  try { local = JSON.parse(localStorage.getItem("filora.listas") || "[]"); } catch (e) { /* nada */ }
  if (ro()) return local;
  if (p && Array.isArray(p.listas)) return p.listas;
  if (local.length) { guardarListas(local); return local; } // las que hiciste sin cuenta pasan a tu perfil
  return [];
}
function guardarListas(L) {
  if (ro()) { try { localStorage.setItem("filora.listas", JSON.stringify(L)); } catch (e) { /* lleno */ } return; }
  S.db.preferencias = { ...(S.db.preferencias || {}), listas: L };
  clearTimeout(guardarListas.t);
  guardarListas.t = setTimeout(() => enFondo(api("preferencias", { method: "PUT", body: { listas: L } }).then((p) => {
    if (p && p.mod) S.db.preferencias = { ...S.db.preferencias, mod: p.mod };
    try { localStorage.removeItem("filora.listas"); } catch (e) { /* nada */ }
  }), "No se han guardado tus listas"), 400);
}
function nuevaLista(nombre, desc = "") {
  const L = misListas().slice();
  const l = { id: "u" + Date.now().toString(36), nombre: nombre.trim().slice(0, 80), desc: desc.slice(0, 300), items: [], creada: todayISO(), mod: new Date().toISOString().slice(0, 19) };
  L.unshift(l); guardarListas(L);
  return l;
}
function cambiarLista(id, fn) {
  const L = misListas().map((l) => (l.id === id ? { ...l, items: l.items.slice() } : l));
  const l = L.find((x) => x.id === id);
  if (!l) return null;
  fn(l); l.mod = new Date().toISOString().slice(0, 19);
  guardarListas(L);
  return l;
}
// «Añadir a una lista» (en las fichas y en las listas): marca o desmarca en cada una de tus listas
function abrirAListas(p) {
  const it = itemDe(p), k = claveItem(it), vuelve = $("#modal").hidden ? null : $("#modal").dataset.film; // desde la ficha rápida, «Listo» vuelve a ella
  const pinta = () => {
    const L = misListas();
    $("#alL").innerHTML = L.length ? L.map((l) => { const dentro = l.items.some((x) => claveItem(x) === k);
      return `<button class="al-f ${dentro ? "on" : ""}" data-al="${l.id}"><span class="al-chk">${dentro ? icon("check") : ""}</span><b>${esc(l.nombre)}</b><small>${l.items.length} ${l.items.length === 1 ? "película" : "películas"}</small></button>`; }).join("")
      : `<p class="muted">Aún no tienes listas. Crea la primera:</p>`;
  };
  modal(`<div class="sheet-body al"><div class="h2">Añadir a una lista</div><p class="muted al-peli">${esc(p.titulo)}${p.anio ? ` (${p.anio})` : ""}</p>
    <div id="alL" class="al-lista"></div>
    <form id="alNueva" class="al-nueva"><input class="input" id="alNombre" maxlength="80" placeholder="Nueva lista: «Para ver en Navidad», «Mis favoritas de terror»…"><button class="btn btn-primary">${icon("plus")}Crear y añadir</button></form>
    <button class="btn al-listo" id="alListo">${vuelve ? "Volver a la ficha" : "Listo"}</button></div>`, "sheet-sm");
  pinta();
  $("#alListo").onclick = () => { closeModal(); if (vuelve && typeof openFilm === "function") openFilm(vuelve); };
  $("#alL").onclick = (ev) => {
    const b = ev.target.closest("[data-al]"); if (!b) return;
    let dentro = false;
    const l = cambiarLista(b.dataset.al, (l) => { dentro = l.items.some((x) => claveItem(x) === k); l.items = dentro ? l.items.filter((x) => claveItem(x) !== k) : [...l.items, it]; });
    toast(dentro ? `Quitada de «${l.nombre}»` : `Añadida a «${l.nombre}»`, dentro ? "x" : "check");
    pinta(); refrescarListas();
  };
  $("#alNueva").onsubmit = (ev) => {
    ev.preventDefault();
    const n = $("#alNombre").value.trim(); if (!n) return $("#alNombre").focus();
    const l = nuevaLista(n); cambiarLista(l.id, (x) => x.items.push(it));
    toast(`Añadida a «${n}»`, "check"); $("#alNombre").value = ""; pinta(); refrescarListas();
  };
}
const refrescarListas = () => { if (route().name === "listas") { render._keep = true; render(); } };
const botonAListas = (p) => (`<button class="icon-btn" data-alista="${esc(JSON.stringify(itemDe(p)))}" title="Añadir a una lista">${icon("listadd")}</button>`);
document.addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-alista]");
  if (!b) return;
  ev.preventDefault(); ev.stopPropagation();
  try { const x = JSON.parse(b.dataset.alista); abrirAListas(peliDeItem(x)); } catch (e) { /* nada */ }
}, true);

// ---------------------------------------------------------------- todas las listas (las de Filora, las de tus datos y las tuyas)
function listasDinamicas() {
  const hoy = todayISO(), pend = new Set(S.db.pendientes.map((w) => norm(w.titulo)));
  const est = ((S.est && S.est.estrenos) || []).filter((e) => e.fecha > hoy).map((e) => conPct({ titulo: e.titulo, tituloOriginal: e.original || e.titulo, anio: +e.fecha.slice(0, 4),
    director: e.director || "", generos: e.generos || [], pais: e.pais || "", duracion: e.duracion || null, poster: e.poster || null, fa: e.fa || null, faNota: e.faNota || null,
    estreno: e.fecha, destacado: !!e.destacado, ids: e.fa ? { filmaffinity: String(e.fa) } : {}, pend: pend.has(norm(e.titulo)) }));
  const ganas = (x) => (x.m ? x.m.pct : 50) + (x.destacado ? 25 : 0) + (x.pend ? 30 : 0) + (x.faNota && x.faNota[1] > 300 ? 5 : 0);
  const out = [];
  if (est.length) out.push({ id: "esperados", nombre: "Estrenos más esperados", desc: "Los próximos estrenos en cines de España que más ganas dan: los grandes estrenos, tus pendientes y los que más te encajan.", grupo: "parati",
    fuente: "Cartelera de FilmAffinity y tu %", pelis: est.sort((a, b) => ganas(b) - ganas(a)).slice(0, 40), sinRanking: false });
  try {
    const R = typeof topRecs === "function" && S.cat && S.cat.length ? topRecs(40) : [];
    if (R.length >= 8) out.push({ id: "parati", nombre: "Hechas para ti", desc: "Las que más te van a gustar según tus notas, tu test de gustos y la crítica.", grupo: "parati", fuente: "Tu % para ti", pelis: R });
  } catch (e) { /* sin catálogo */ }
  return out;
}
function todasListas(D) {
  const tuyas = misListas().map((l) => ({ id: "u:" + l.id, nombre: l.nombre, desc: l.desc || "", grupo: "tuyas", fuente: `Tu lista · creada el ${l.creada ? fechaCorta(l.creada) : "—"}`, tuya: l, pelis: l.items.map(peliDeItem) }));
  const fil = (D.listas || []).map((l) => ({ ...l, pelis: null }));
  return [...tuyas, ...listasDinamicas(), ...fil];
}
const fechaCorta = (d) => new Date(d + "T12:00").toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" });
const pelisDe = (L) => (L.pelis = L.pelis || L.items.map((tt) => peliDeTT(tt)));
const GRUPOS_LIS = (D) => [["tuyas", "Tus listas"], ["parati", "Para ti"], ...(D.grupos || []).map((g) => [g.id, g.nombre])];
// estado de cada película: vista (tu nota), pendiente y tu %
function conEstado(p) {
  if (p._e) return p;
  p._e = true;
  p.mia = typeof vistaYa === "function" ? vistaYa(p) : null;
  if (!p.mia) { conPct(p); p.pend = p.pend || S.db.pendientes.some((w) => norm(w.titulo) === norm(p.titulo)); }
  return p;
}
function resumenLista(L) {
  const P = pelisDe(L).map(conEstado);
  return { n: P.length, vistas: P.filter((p) => p.mia).length, encajan: P.filter((p) => !p.mia && p.m && p.m.pct >= 70).length };
}
const hrefPeli = (p) => (p.mia ? null : p.ids && p.ids.wikidata ? `#/pelicula?q=${p.ids.wikidata}` : p.ids && p.ids.imdb ? `#/pelicula?imdb=${p.ids.imdb}` : p.fa ? `#/pelicula?fa=${p.fa}` : `#/buscar?q=${encodeURIComponent(p.titulo)}`);
const notaPeli = (p) => (p.mia ? `<span class="ls-tuya" title="Tu nota">${scoreBadge(p.mia.nota)}</span>` : `<span class="ex-ins">${p.m ? `<span class="ex-pct nivel-${p.m.nivel.cls}" title="${esc(p.m.nivel.txt)} · ${p.m.pct} % de que te guste">${p.m.pct}%</span>` : ""}${notaWebsHTML(p)}</span>`);
const metaPeli = (p) => [p.anio, p.director, p.pais, p.duracion ? durTxt(p.duracion) : ""].filter(Boolean).join(" · ");

// orden y filtro de una lista
function filtrarLista(L) {
  const st = S.lis;
  let P = pelisDe(L).map(conEstado).map((p, i) => Object.assign(p, { _i: i }));
  if (st.f === "vistas") P = P.filter((p) => p.mia);
  if (st.f === "faltan") P = P.filter((p) => !p.mia);
  const web = (p) => { const k = (p.ids || {}).imdb || (p.fa ? "fa:" + p.fa : ""), n = k && typeof leerNW === "function" ? leerNW(k) : null, m = n ? mediaWebs(n) : null; return m ? m.v : p.imdbNota ? p.imdbNota[0] : 0; };
  const o = st.orden;
  if (o === "parati") P.sort((a, b) => (b.mia ? -1 : b.m ? b.m.pct : 0) - (a.mia ? -1 : a.m ? a.m.pct : 0));
  else if (o === "webs") P.sort((a, b) => web(b) - web(a));
  else if (o === "anio") P.sort((a, b) => (a.anio || 0) - (b.anio || 0));
  else if (o === "titulo") P.sort((a, b) => a.titulo.localeCompare(b.titulo, "es"));
  return P;
}

// ---------------------------------------------------------------- piezas comunes
function cabeceraLista(L, R, volver) {
  const st = S.lis, tuya = L.tuya;
  const pct = R.n ? Math.round((R.vistas / R.n) * 100) : 0;
  const seg = (k, ops) => `<div class="seg ls-seg">${ops.map(([v, l]) => `<button type="button" class="${st[k] === v ? "on" : ""}" data-ls="${k}:${v}">${l}</button>`).join("")}</div>`;
  return `<header class="ls-cab">
    ${volver}
    <div class="ls-cab-t"><h1 class="ls-h">${esc(L.nombre)}</h1>${L.desc ? `<p class="ls-desc">${esc(L.desc)}</p>` : ""}<div class="ls-fuente">${esc(L.fuente || "")}</div></div>
    <div class="ls-cifras"><div><b>${R.n}</b><small>películas</small></div><div><b>${R.vistas}</b><small>has visto</small></div><div><b>${R.encajan}</b><small>te encajan ≥ 70 %</small></div>
      <div class="ls-prog" title="Has visto el ${pct} %"><span style="width:${pct}%"></span></div></div>
    <div class="ls-acc">${tuya ? `<button class="btn btn-sm" id="lsAnadir">${icon("plus")}Añadir películas</button><button class="icon-btn" id="lsEditar" title="Cambiar nombre o descripción">${icon("edit")}</button><button class="icon-btn btn-danger" id="lsBorrar" title="Borrar la lista">${icon("trash")}</button>` : ""}
      <button class="icon-btn" id="lsCopiar" title="Copiar la lista como texto">${icon("download")}</button></div>
  </header>
  ${tuya ? `<div id="lsBusca" class="ls-busca" hidden><input class="input" id="lsBq" placeholder="Busca una película para añadirla (de tu colección o de IMDb)…" autocomplete="off"><div id="lsBr" class="ls-br"></div></div>` : ""}
  <div class="ls-barra">${seg("f", [["", "Todas"], ["faltan", "Te faltan"], ["vistas", "Vistas"]])}
    <label class="ls-orden">Orden <select class="select" id="lsOrden">${[["puesto", tuya ? "Como la hiciste" : "Puesto"], ["parati", "Para ti"], ["webs", "Nota de las webs"], ["anio", "Año"], ["titulo", "Título"]].map(([v, l]) => `<option value="${v}" ${st.orden === v ? "selected" : ""}>${l}</option>`).join("")}</select></label></div>`;
}
function enlazarLista(v, L, P) {
  const st = S.lis, otra = () => { render._keep = true; render(); };
  $$("[data-ls]", v).forEach((b) => (b.onclick = () => { const [k, val] = b.dataset.ls.split(":"); st[k] = val; otra(); }));
  const o = $("#lsOrden", v); if (o) o.onchange = () => { st.orden = o.value; otra(); };
  const c = $("#lsCopiar", v);
  if (c) c.onclick = async () => {
    const txt = `${L.nombre}\n\n${pelisDe(L).map((p, i) => `${i + 1}. ${p.titulo}${p.anio ? ` (${p.anio})` : ""}${p.director ? ` · ${p.director}` : ""}`).join("\n")}\n\n— Filora`;
    try { await navigator.clipboard.writeText(txt); toast("Lista copiada: pégala donde quieras", "check"); } catch (e) { toast("No se ha podido copiar", "x"); }
  };
  v.onclick = async (ev) => { // onclick y no addEventListener: #view es el mismo en cada repintado y se acumularían
    const q = ev.target.closest("[data-lsquita]");
    if (q) { ev.preventDefault(); const k = q.dataset.lsquita; cambiarLista(L.tuya.id, (l) => (l.items = l.items.filter((x) => claveItem(x) !== k))); toast("Quitada de la lista", "x"); otra(); return; }
    const p = ev.target.closest("[data-lspend]");
    if (p) { ev.preventDefault(); const it = P.find((x) => String(x._i) === p.dataset.lspend); if (it) { p.disabled = true; await addPending({ titulo: it.titulo, tituloOriginal: it.tituloOriginal, anio: it.anio, poster: it.poster, ids: it.ids, director: it.director, generos: it.generos, imdbNota: it.imdbNota, fecha: it.estreno }, `Desde la lista «${L.nombre}»`); p.classList.add("on"); } }
  };
  if (!L.tuya) return;
  $("#lsBorrar", v).onclick = () => { if (!confirm(`¿Borrar la lista «${L.nombre}»? Las películas no se tocan.`)) return; guardarListas(misListas().filter((l) => l.id !== L.tuya.id)); toast("Lista borrada", "trash"); location.hash = "#/listas"; };
  $("#lsEditar", v).onclick = () => {
    modal(`<form class="sheet-body" id="lsEd"><div class="h2">Tu lista</div><label class="field"><span>Nombre</span><input class="input" id="lsEdN" maxlength="80" value="${esc(L.tuya.nombre)}"></label>
      <label class="field"><span>Descripción (opcional)</span><textarea class="input" id="lsEdD" maxlength="300" rows="3">${esc(L.tuya.desc || "")}</textarea></label><button class="btn btn-primary">Guardar</button></form>`, "sheet-sm");
    $("#lsEd").onsubmit = (ev) => { ev.preventDefault(); const n = $("#lsEdN").value.trim(); if (!n) return; cambiarLista(L.tuya.id, (l) => { l.nombre = n; l.desc = $("#lsEdD").value.trim(); }); closeModal(); otra(); };
  };
  // añadir películas: primero las de tu colección y luego IMDb
  const caja = $("#lsBusca", v), inp = $("#lsBq", v), res = $("#lsBr", v);
  $("#lsAnadir", v).onclick = () => { caja.hidden = !caja.hidden; if (!caja.hidden) inp.focus(); };
  let t, cand = [];
  const pintaRes = () => {
    const dentro = new Set(L.tuya.items.map(claveItem));
    res.innerHTML = cand.length ? cand.slice(0, 10).map((p, i) => { const k = claveItem(itemDe(p)), ya = dentro.has(k);
      return `<button class="ls-res ${ya ? "ya" : ""}" data-lsadd="${i}" ${ya ? "disabled" : ""}><span class="ls-res-c">${posterHTML(p)}</span><span><b>${esc(p.titulo)}</b><small>${esc([p.anio, p.director || p.reparto, p.mia ? "la has visto" : ""].filter(Boolean).join(" · "))}</small></span>${ya ? icon("check") : icon("plus")}</button>`; }).join("")
      : inp.value.trim().length > 1 ? `<div class="dim">Buscando…</div>` : "";
  };
  inp.oninput = () => {
    clearTimeout(t);
    const q = inp.value.trim();
    if (q.length < 2) { cand = []; return pintaRes(); }
    const nq = norm(q);
    cand = S.db.peliculas.filter((p) => norm(p.titulo).includes(nq) || norm(p.tituloOriginal || "").includes(nq)).slice(0, 5).map((p) => ({ ...p, mia: p }));
    pintaRes();
    t = setTimeout(async () => {
      const r = await buscarWeb(q).catch(() => null);
      if (inp.value.trim() !== q) return;
      const ya = new Set(cand.map((p) => (p.ids || {}).imdb).filter(Boolean));
      cand = [...cand, ...((r && r.pelis) || []).filter((x) => !ya.has(x.imdb)).map((x) => ({ titulo: x.titulo, anio: x.anio, reparto: x.reparto, poster: x.poster, ids: { imdb: x.imdb } }))];
      pintaRes();
    }, 300);
  };
  res.onclick = (ev) => {
    const b = ev.target.closest("[data-lsadd]"); if (!b) return;
    const p = cand[+b.dataset.lsadd]; if (!p) return;
    cambiarLista(L.tuya.id, (l) => l.items.push(itemDe(p)));
    toast(`«${p.titulo}» añadida`, "check");
    inp.value = ""; cand = []; S.lis.abierta = true; otra();
  };
  if (S.lis.abierta) { S.lis.abierta = false; caja.hidden = false; inp.focus(); }
}
// carteles que faltan: el de IMDb al verse
let OBS_LS = null;
function cartelesListas(raiz) {
  OBS_LS = OBS_LS || new IntersectionObserver((E) => E.forEach((en) => {
    if (!en.isIntersecting) return;
    OBS_LS.unobserve(en.target);
    const el = en.target, tt = el.dataset.lstt;
    posterWeb({ ids: { imdb: tt } }).then((r) => { if (r && r.poster) { const ph = el.querySelector(".ph"); if (ph) ph.outerHTML = `<img src="${esc(r.poster)}" alt="" loading="lazy" referrerpolicy="no-referrer">`; } });
  }), { rootMargin: "300px" });
  raiz.querySelectorAll("[data-lstt]").forEach((el) => { if (el.dataset.lstt && el.querySelector(".ph")) OBS_LS.observe(el); });
}
// collage de una lista: 4 carteles en abanico
// (en la portada, cada lista abre con un cartel distinto: si no, «Origen» encabezaría media página)
const CARTEL_USADO = new Set();
function collage(L) {
  const con = pelisDe(L).filter((p) => p.poster);
  const i = Math.max(0, con.findIndex((p) => !CARTEL_USADO.has(p.poster)));
  const P = con.length ? [con[i], ...con.filter((_, j) => j !== i)].slice(0, 4) : [];
  if (P[0]) CARTEL_USADO.add(P[0].poster);
  const Q = P.length >= 3 ? P : pelisDe(L).slice(0, 4);
  return `<span class="ls-col n${Q.length}">${Q.map((p) => `<span class="ls-col-i" ${!p.poster && (p.ids || {}).imdb ? `data-lstt="${p.ids.imdb}"` : ""}>${posterHTML(p)}</span>`).join("") || `<span class="ls-col-vacia">${icon("list")}</span>`}</span>`;
}

// ---------------------------------------------------------------- propuesta A «Estantería»: portada con listas como estantes y lista en carátulas
function tarjetaLista(L) {
  const R = resumenLista(L), pct = R.n ? Math.round((R.vistas / R.n) * 100) : 0;
  return `<a class="lsa-l" href="#/listas?l=${encodeURIComponent(L.id)}">${collage(L)}
    <span class="lsa-t">${esc(L.nombre)}</span>
    <span class="lsa-s">${R.n} ${R.n === 1 ? "película" : "películas"}${R.vistas ? ` · has visto ${R.vistas}` : ""}${R.encajan ? ` · <em>${R.encajan} te encajan</em>` : ""}</span>
    <span class="ls-prog"><span style="width:${pct}%"></span></span></a>`;
}
function cartaPeli(p, i, L) {
  const href = hrefPeli(p), tag = href ? "a" : "div";
  return `<div class="lsa-c ${p.mia ? "vista" : ""}" ${p.mia ? `data-open="${p.mia.id}"` : ""}>
    <${tag} class="lsa-cc" ${href ? `href="${href}"` : ""} ${!p.poster && (p.ids || {}).imdb ? `data-lstt="${p.ids.imdb}"` : ""}>${posterHTML(p)}${notaPeli(p)}
      ${!L.tuya && S.lis.orden === "puesto" ? `<span class="lsa-n">${p._i + 1}</span>` : ""}${p.mia ? `<span class="ex-tag vista">Vista</span>` : p.estreno ? `<span class="ex-tag prox"><b>${+p.estreno.slice(8)}</b>${MESES[+p.estreno.slice(5, 7) - 1].slice(0, 3)}</span>` : p.pend ? `<span class="ex-tag pend">Pendiente</span>` : ""}</${tag}>
    <span class="lsa-bt">${L.tuya ? `<button class="icon-btn" data-lsquita="${esc(claveItem(itemDe(p)))}" title="Quitar de la lista">${icon("x")}</button>` : botonAListas(p)}${!p.mia && !p.pend && !ro() ? `<button class="icon-btn" data-lspend="${p._i}" title="Guardar en pendientes">${icon("bookmark")}</button>` : ""}</span>
    <div class="lsa-ti">${esc(p.titulo)}</div><div class="lsa-me">${esc([p.anio, p.director].filter(Boolean).join(" · "))}</div></div>`;
}
function portadaA(v, D, T) {
  CARTEL_USADO.clear();
  const q = norm(S.lis.q || "");
  const vis = T.filter((L) => !q || norm(L.nombre + " " + (L.desc || "")).includes(q));
  const grupos = GRUPOS_LIS(D).map(([g, n]) => [g, n, vis.filter((L) => L.grupo === g)]).filter(([g, , L]) => L.length || (g === "tuyas" && !q));
  v.innerHTML = `<div class="lsa">
    <header class="ls-portada"><div><h1 class="h1">Listas</h1><p class="muted">${T.length - misListas().length} listas de las mejores películas por temas, géneros, épocas y países, y las tuyas.</p></div>
      <label class="ls-q">${icon("search")}<input class="input" id="lsQ" placeholder="Busca una lista: terror, giros, coreano…" value="${esc(S.lis.q || "")}"></label></header>
    ${grupos.map(([g, n, L]) => `<section class="lsa-g"><div class="lsa-gh"><h2>${esc(n)}</h2><span>${g === "tuyas" ? (L.length ? `${L.length}` : "crea la primera") : `${L.length} listas`}</span></div>
      <div class="lsa-rej">${g === "tuyas" ? `<button class="lsa-l lsa-nueva" id="lsNueva"><span class="ls-col">${icon("plus")}</span><span class="lsa-t">Nueva lista</span><span class="lsa-s">Junta las películas que quieras</span></button>` : ""}${L.map(tarjetaLista).join("")}</div></section>`).join("")}
  </div>`;
}
function listaA(v, L) {
  const R = resumenLista(L), P = filtrarLista(L);
  const g = GRUPOS_LIS(LISTAS || {}).find(([k]) => k === L.grupo);
  v.innerHTML = `<div class="lsa">${cabeceraLista(L, R, `<a class="ls-volver" href="#/listas">${icon("chevleft")}Listas${g ? ` · ${esc(g[1])}` : ""}</a>`)}
    ${P.length ? `<div class="lsa-pelis">${P.map((p, i) => cartaPeli(p, i, L)).join("")}</div>` : `<div class="empty"><div class="h2">${L.tuya && !pelisDe(L).length ? "Tu lista está vacía" : "Nada con ese filtro"}</div>${L.tuya && !pelisDe(L).length ? "Pulsa «Añadir películas» o usa el botón de lista en la ficha de cualquier película." : ""}</div>`}</div>`;
  enlazarLista(v, L, P);
}

// ---------------------------------------------------------------- propuesta B «Ranking»: índice a la izquierda y la lista como clasificación
function indiceB(D, T, actual) {
  return `<aside class="lsb-idx"><div class="lsb-idx-h"><h1 class="h1">Listas</h1><label class="ls-q">${icon("search")}<input class="input" id="lsQ" placeholder="Buscar lista…" value="${esc(S.lis.q || "")}"></label></div>
    ${GRUPOS_LIS(D).map(([g, n]) => { const q = norm(S.lis.q || ""), L = T.filter((x) => x.grupo === g && (!q || norm(x.nombre).includes(q)));
      if (!L.length && g !== "tuyas") return "";
      return `<div class="lsb-g"><h3>${esc(n)}</h3>${L.map((x) => { const R = resumenLista(x);
        return `<a class="lsb-i ${x.id === actual ? "on" : ""}" href="#/listas?l=${encodeURIComponent(x.id)}"><span>${esc(x.nombre)}</span><small>${R.vistas ? `${R.vistas}/` : ""}${R.n}</small></a>`; }).join("")}
        ${g === "tuyas" ? `<button class="lsb-i lsb-nueva" id="lsNueva">${icon("plus")}Nueva lista</button>` : ""}</div>`; }).join("")}</aside>`;
}
function filaB(p, L) {
  const href = hrefPeli(p), tag = href ? "a" : "div";
  return `<article class="lsb-f ${p.mia ? "vista" : ""}" ${p.mia ? `data-open="${p.mia.id}"` : ""}>
    <span class="lsb-n">${!L.tuya && S.lis.orden === "puesto" ? p._i + 1 : ""}</span>
    <${tag} class="lsb-c" ${href ? `href="${href}"` : ""} ${!p.poster && (p.ids || {}).imdb ? `data-lstt="${p.ids.imdb}"` : ""}>${posterHTML(p)}</${tag}>
    <div class="lsb-b"><${tag} class="lsb-t" ${href ? `href="${href}"` : ""}>${esc(p.titulo)}</${tag}>${p.tituloOriginal && norm(p.tituloOriginal) !== norm(p.titulo) ? `<div class="lsb-o">${esc(p.tituloOriginal)}</div>` : ""}
      <div class="lsb-m">${esc(metaPeli(p))}</div>${p.generos && p.generos.length ? `<div class="lsb-g2">${esc(p.generos.join(" · "))}</div>` : ""}
      ${p.estreno ? `<div class="lsb-est">${icon("calendar")}Se estrena el ${fechaLarga(p.estreno)}</div>` : ""}</div>
    <div class="lsb-nota">${p.mia ? `<span class="lsb-vista">${icon("check")}Vista</span>${scoreBadge(p.mia.nota)}` : `${p.m ? matchTag(p.m.pct, p.m.critica) : ""}<span class="tk-web lsb-web"><small>Webs</small>${notaWebsHTML(p)}</span>`}</div>
    <div class="lsb-acc">${L.tuya ? `<button class="icon-btn" data-lsquita="${esc(claveItem(itemDe(p)))}" title="Quitar de la lista">${icon("x")}</button>` : botonAListas(p)}${!p.mia && !p.pend && !ro() ? `<button class="icon-btn" data-lspend="${p._i}" title="Guardar en pendientes">${icon("bookmark")}</button>` : p.pend ? `<span class="icon-btn on" title="En tus pendientes">${icon("bookmark", true)}</span>` : ""}</div>
  </article>`;
}
function vistaB(v, D, T, L) {
  const R = resumenLista(L), P = filtrarLista(L);
  v.innerHTML = `<div class="lsb">${indiceB(D, T, L.id)}<div class="lsb-main">${cabeceraLista(L, R, "")}
    ${P.length ? `<div class="lsb-lista">${P.map((p) => filaB(p, L)).join("")}</div>` : `<div class="empty"><div class="h2">${L.tuya && !pelisDe(L).length ? "Tu lista está vacía" : "Nada con ese filtro"}</div>${L.tuya && !pelisDe(L).length ? "Pulsa «Añadir películas» o usa el botón de lista en la ficha de cualquier película." : ""}</div>`}</div></div>`;
  enlazarLista(v, L, P);
}

// ---------------------------------------------------------------- la página
VIEWS.listas = async (v, qs) => {
  if (qs.get("d")) S.lis.d = qs.get("d") === "b" ? "b" : "a";
  const d = S.lis.d || "a", yo = location.hash;
  if (!LISTAS) v.innerHTML = `<div class="empty"><div class="spinner"></div></div>`;
  const D = await cargarListas();
  if (location.hash !== yo) return;
  if (qs.get("l") !== S.lis.ultima) { S.lis.ultima = qs.get("l"); S.lis.f = ""; S.lis.orden = "puesto"; }
  const T = todasListas(D);
  let L = qs.get("l") ? T.find((x) => x.id === qs.get("l")) : null;
  if (qs.get("l") && !L) { v.innerHTML = `<div class="empty"><div class="h2">Esa lista ya no existe</div><a class="btn" href="#/listas">Ver todas las listas</a></div>`; return; }
  if (d === "b" && !L) L = T.find((x) => x.grupo === "parati") || T.find((x) => x.grupo !== "tuyas") || T[0];
  if (!L) portadaA(v, D, T);
  else if (d === "b") vistaB(v, D, T, L);
  else listaA(v, L);
  // propuesta (mientras eliges)
  v.insertAdjacentHTML("afterbegin", `<div class="ls-prop"><span>Propuesta:</span><a class="${d === "a" ? "on" : ""}" href="#/listas?d=a${L ? `&l=${encodeURIComponent(L.id)}` : ""}">A · Estantería</a><a class="${d === "b" ? "on" : ""}" href="#/listas?d=b${L ? `&l=${encodeURIComponent(L.id)}` : ""}">B · Ranking</a></div>`);
  const q = $("#lsQ", v);
  if (q) q.oninput = () => { clearTimeout(q.t); q.t = setTimeout(() => { S.lis.q = q.value; render._keep = true; render(); setTimeout(() => { const n = $("#lsQ"); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }); }, 250); };
  const nueva = $("#lsNueva", v);
  if (nueva) nueva.onclick = () => {
    modal(`<form class="sheet-body" id="lsNv"><div class="h2">Nueva lista</div><label class="field"><span>Nombre</span><input class="input" id="lsNvN" maxlength="80" placeholder="Para ver en Navidad, Mis favoritas de terror…"></label>
      <label class="field"><span>Descripción (opcional)</span><textarea class="input" id="lsNvD" maxlength="300" rows="3"></textarea></label><button class="btn btn-primary">${icon("plus")}Crear lista</button></form>`, "sheet-sm");
    $("#lsNvN").focus();
    $("#lsNv").onsubmit = (ev) => { ev.preventDefault(); const n = $("#lsNvN").value.trim(); if (!n) return $("#lsNvN").focus(); const l = nuevaLista(n, $("#lsNvD").value.trim()); closeModal(); S.lis.abierta = true; location.hash = `#/listas?l=u:${l.id}`; };
  };
  pedirNotasWeb(v); cartelesListas(v);
};
