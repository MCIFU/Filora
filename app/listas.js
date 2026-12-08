// ---------------------------------------------------------------- Listas (dic-2026)
// Listas de películas (app/data/listas.json, de tools/listas.py: IMDb + Wikidata + temas elegidos por Filora),
// dos que salen de tus datos («Estrenos más esperados» y «Hechas para ti») y TUS listas (preferencias.listas de tu
// perfil; sin cuenta, localStorage filora.listas). Diseño «Estantería» (dic-2026, elegido por el usuario entre 2).
S.lis = Object.assign({ f: "", orden: "puesto", q: "", abiertos: {} }, S.lis || {});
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
// mover un elemento a la posición de otro (arrastrar y soltar)
function moverA(arr, i, j) { if (i < 0 || j < 0 || i === j) return arr; const [x] = arr.splice(i, 1); arr.splice(j, 0, x); return arr; }
function ordenarMisListas(id, a) { // a: id de la lista en cuyo sitio se suelta, o ±1 para subir/bajar un puesto
  const L = misListas().slice(), i = L.findIndex((l) => l.id === id), j = typeof a === "number" ? i + a : L.findIndex((l) => l.id === a);
  if (i < 0 || j < 0 || j >= L.length) return false;
  guardarListas(moverA(L, i, j)); return true;
}
// arrastrar y soltar con el ratón dentro de #view (propiedades, no addEventListener: render las limpia)
function arrastre(v, attr, fin) {
  let de = null;
  const sel = `[data-${attr}]`, val = (el) => el.getAttribute(`data-${attr}`), limpia = () => $$(".arr, .arr-sobre", v).forEach((x) => x.classList.remove("arr", "arr-sobre"));
  v.ondragstart = (e) => { const el = e.target.closest && e.target.closest(sel); if (!el) return; de = val(el); el.classList.add("arr"); e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", de); } catch (x) { /* nada */ } };
  v.ondragover = (e) => { if (de == null) return; const el = e.target.closest && e.target.closest(sel); if (!el) return; e.preventDefault(); e.dataTransfer.dropEffect = "move";
    $$(".arr-sobre", v).forEach((x) => x !== el && x.classList.remove("arr-sobre")); if (val(el) !== de) el.classList.add("arr-sobre"); };
  v.ondrop = (e) => { if (de == null) return; const el = e.target.closest && e.target.closest(sel), a = de; e.preventDefault(); de = null; limpia(); if (el && val(el) !== a) fin(a, val(el)); };
  v.ondragend = () => { de = null; limpia(); };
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
  modal(`<div class="sheet-body al"><div class="h2">Añadir a una lista</div><p class="muted al-peli">${esc(tit(p))}${p.anio ? ` (${p.anio})` : ""}</p>
    <div id="alL" class="al-lista"></div><div id="alC" class="al-lista"></div>
    <form id="alNueva" class="al-nueva"><input class="input" id="alNombre" maxlength="80" placeholder="Nueva lista: «Para ver en Navidad», «Mis favoritas de terror»…"><button class="btn btn-primary">${icon("plus")}Crear y añadir</button></form>
    <button class="btn al-listo" id="alListo">${vuelve ? "Volver a la ficha" : "Listo"}</button></div>`, "sheet-sm");
  pinta();
  // las listas de tus amigos que te han compartido
  if (typeof listasCompartidas === "function") listasCompartidas().then((C) => {
    const box = $("#alC");
    if (!box || !C.length) return;
    const pintaC = () => (box.innerHTML = `<small class="al-sub">Compartidas contigo</small>${C.map((l, i) => { const dentro = l.items.some((x) => claveItem(x) === k);
      return `<button class="al-f ${dentro ? "on" : ""}" data-alc="${i}"><span class="al-chk">${dentro ? icon("check") : ""}</span><b>${esc(l.nombre)}</b><small>de ${esc(l.de)} · ${l.items.length}</small></button>`; }).join("")}`);
    pintaC();
    box.onclick = async (ev) => {
      const b = ev.target.closest("[data-alc]"); if (!b) return;
      const l = C[+b.dataset.alc], dentro = l.items.some((x) => claveItem(x) === k);
      b.disabled = true;
      try { await cambiarListaCompartida(l, it, dentro); toast(dentro ? `Quitada de «${l.nombre}»` : `Añadida a «${l.nombre}» de ${l.de}`, dentro ? "x" : "check"); pintaC(); }
      catch (e) { toast(e.message, "x"); b.disabled = false; }
    };
  });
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
  return { n: P.length, vistas: P.filter((p) => p.mia).length, encajan: P.filter((p) => !p.mia && p.m && p.m.pct >= umbralEncantar()).length };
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

// ---------------------------------------------------------------- cabecera de una lista
// fondo: sus carteles difuminados detrás del título
const fondoLista = (L) => { const P = pelisDe(L).filter((p) => p.poster).slice(0, 8);
  return P.length >= 3 ? `<div class="ls-fondo" aria-hidden="true">${P.map((p) => `<img src="${esc(p.poster)}" alt="" loading="lazy" referrerpolicy="no-referrer">`).join("")}</div>` : ""; };
// lo que te falta: cuántas y, si se sabe la duración de casi todas, cuántas horas
function faltan(L) {
  const F = pelisDe(L).filter((p) => !p.mia), D = F.filter((p) => p.duracion > 0);
  const h = F.length && D.length >= F.length * 0.6 ? Math.round((D.reduce((s, p) => s + p.duracion, 0) / D.length) * F.length / 60) : null;
  return { n: F.length, h };
}
function cabeceraLista(L, R, volver) {
  const st = S.lis, tuya = L.tuya, pct = R.n ? Math.round((R.vistas / R.n) * 100) : 0, f = faltan(L);
  const seg = (k, ops) => `<div class="seg ls-seg">${ops.map(([v, l]) => `<button type="button" class="${st[k] === v ? "on" : ""}" data-ls="${k}:${v}">${l}</button>`).join("")}</div>`;
  return `<div class="ls-cab-w">${fondoLista(L)}<header class="ls-cab">
    ${volver}
    <div class="ls-cab-t"><h1 class="ls-h">${esc(L.nombre)}</h1>${L.desc ? `<p class="ls-desc">${esc(L.desc)}</p>` : ""}<div class="ls-fuente">${esc(L.fuente || "")}</div>
      <div class="ls-acc">${tuya ? `<button class="btn btn-sm btn-primary" id="lsAnadir">${icon("plus")}Añadir películas</button><button class="btn btn-sm" id="lsEditar">${icon("edit")}Editar</button><button class="btn btn-sm" id="lsCompartir" title="Tus amigos podrán añadir y quitar películas">${icon("users")}${(tuya.colab || []).length ? `Compartida con ${tuya.colab.length}` : "Compartir con amigos"}</button>` : ""}
        <button class="btn btn-sm" id="lsCopiar" title="Copiar la lista como texto para pegarla donde quieras">${icon("download")}Copiar la lista</button>${tuya ? `<button class="icon-btn btn-danger" id="lsBorrar" title="Borrar la lista">${icon("trash")}</button>` : ""}</div></div>
    <div class="ls-cifras"><div><b>${R.n}</b><small>películas</small></div><div><b>${R.vistas}</b><small>has visto</small></div>
      <div><b>${f.n}</b><small>te faltan${f.h ? ` · ≈ ${f.h} h` : ""}</small></div><div><b>${R.encajan}</b><small>te encajan ≥ ${umbralEncantar()} %</small></div>
      <div class="ls-prog" title="Has visto el ${pct} %"><span style="width:${pct}%"></span></div>
      <div class="ls-pct">${R.n && R.vistas === R.n ? `${icon("check")}¡Lista completada!` : `Has visto el ${pct} %`}</div></div>
  </header></div>
  ${tuya ? `<div id="lsBusca" class="ls-busca" hidden><input class="input" id="lsBq" placeholder="Busca una película para añadirla (de tu colección o de IMDb)…" autocomplete="off"><div id="lsBr" class="ls-br"></div></div>` : ""}
  <div class="ls-barra">${seg("f", [["", "Todas"], ["faltan", `Te faltan <small>${f.n}</small>`], ["vistas", `Vistas <small>${R.vistas}</small>`]])}
    <label class="ls-orden">Orden <select class="select" id="lsOrden">${[["puesto", tuya ? "Como la hiciste" : "Puesto"], ["parati", "Para ti"], ["webs", "Nota de las webs"], ["anio", "Año"], ["titulo", "Título"]].map(([v, l]) => `<option value="${v}" ${st.orden === v ? "selected" : ""}>${l}</option>`).join("")}</select></label></div>`;
}
// «Empieza por esta»: la que más te encaja de las que te faltan
function empiezaPor(L) {
  const orden = pelisDe(L).filter((p) => !p.mia && p.m).sort((a, b) => b.m.pct - a.m.pct), c = orden[0], sig = orden.slice(1, 5);
  if (!c || S.lis.f === "vistas") return "";
  const href = hrefPeli(c), por = ((c.m.why || []).find((w) => !/^Para ti \d/.test(w)) || "");
  return `<section class="ls-emp">
    <a class="ls-emp-c" href="${href}" ${!c.poster && (c.ids || {}).imdb ? `data-lstt="${c.ids.imdb}"` : ""}>${posterHTML(c)}</a>
    <div class="ls-emp-b"><small class="ls-emp-e">${icon("spark")}Empieza por esta</small>
      <a class="ls-emp-t" href="${href}">${esc(tit(c))}</a>
      <div class="ls-emp-m">${esc(metaPeli(c))}</div>
      <div class="ls-emp-n">${matchTag(c.m.pct, c.m.critica)}<span class="tk-web"><small>Webs</small>${notaWebsHTML(c)}</span>${!L.tuya ? `<span class="ls-emp-p">n.º ${c._i + 1} de la lista</span>` : ""}</div>
      ${por ? `<p class="ls-emp-w">${esc(por)}</p>` : ""}
      <div class="ls-emp-acc"><a class="btn btn-sm" href="${href}">Ver la película</a>${!c.pend && !ro() ? `<button class="btn btn-sm" data-lspend="${c._i}">${icon("bookmark")}A pendientes</button>` : c.pend ? `<span class="ls-emp-ya">${icon("bookmark", true)}En tus pendientes</span>` : ""}</div></div>
    ${sig.length ? `<div class="ls-emp-sig"><small>Y después</small><div>${sig.map((p) => `<a href="${hrefPeli(p)}" title="${esc(p.titulo)}${p.anio ? ` (${p.anio})` : ""}"><span class="c" ${!p.poster && (p.ids || {}).imdb ? `data-lstt="${p.ids.imdb}"` : ""}>${posterHTML(p)}</span><b>${p.m.pct} %</b></a>`).join("")}</div></div>` : ""}
  </section>`;
}
function enlazarLista(v, L) {
  const st = S.lis, otra = () => { render._keep = true; render(); };
  $$("[data-ls]", v).forEach((b) => (b.onclick = () => { const [k, val] = b.dataset.ls.split(":"); st[k] = val; otra(); }));
  const o = $("#lsOrden", v); if (o) o.onchange = () => { st.orden = o.value; otra(); };
  const c = $("#lsCopiar", v);
  if (c) c.onclick = async () => {
    const txt = `${L.nombre}\n\n${pelisDe(L).map((p, i) => `${i + 1}. ${p.titulo}${p.anio ? ` (${p.anio})` : ""}${p.director ? ` · ${p.director}` : ""}${p.mia ? " ✓" : ""}`).join("\n")}\n\n— Filora`;
    try { await navigator.clipboard.writeText(txt); toast("Lista copiada: pégala donde quieras", "check"); } catch (e) { toast("No se ha podido copiar", "x"); }
  };
  v.onclick = async (ev) => { // onclick y no addEventListener: #view es el mismo en cada repintado y se acumularían
    const q = ev.target.closest("[data-lsquita]");
    if (q) { ev.preventDefault(); const k = q.dataset.lsquita; cambiarLista(L.tuya.id, (l) => (l.items = l.items.filter((x) => claveItem(x) !== k))); toast("Quitada de la lista", "x"); otra(); return; }
    const mv = ev.target.closest("[data-lsmov]");
    if (mv) { ev.preventDefault(); const [k, d] = mv.dataset.lsmov.split("|");
      cambiarLista(L.tuya.id, (l) => { const i = l.items.findIndex((x) => claveItem(x) === k), j = i + +d; if (i < 0 || j < 0 || j >= l.items.length) return; [l.items[i], l.items[j]] = [l.items[j], l.items[i]]; });
      otra(); return; }
    const p = ev.target.closest("[data-lspend]");
    if (p) { ev.preventDefault(); const it = pelisDe(L).find((x) => String(x._i) === p.dataset.lspend);
      if (it) { p.disabled = true; await addPending({ titulo: it.titulo, tituloOriginal: it.tituloOriginal, anio: it.anio, poster: it.poster, ids: it.ids, director: it.director, generos: it.generos, imdbNota: it.imdbNota, fecha: it.estreno }, `Desde la lista «${L.nombre}»`); it.pend = true; p.classList.add("on"); } }
  };
  if (!L.tuya) return;
  arrastre(v, "lsk", (a, b) => { cambiarLista(L.tuya.id, (l) => { const i = l.items.findIndex((x) => claveItem(x) === a), j = l.items.findIndex((x) => claveItem(x) === b); moverA(l.items, i, j); }); otra(); });
  $("#lsBorrar", v).onclick = () => { if (!confirm(`¿Borrar la lista «${L.nombre}»? Las películas no se tocan.`)) return; guardarListas(misListas().filter((l) => l.id !== L.tuya.id)); toast("Lista borrada", "trash"); location.hash = "#/listas"; };
  const comp = $("#lsCompartir", v);
  if (comp) comp.onclick = () => compartirLista(L.tuya);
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
      return `<button class="ls-res ${ya ? "ya" : ""}" data-lsadd="${i}" ${ya ? "disabled" : ""}><span class="ls-res-c">${posterHTML(p)}</span><span><b>${esc(tit(p))}</b><small>${esc([p.anio, p.director || p.reparto, p.mia ? "la has visto" : ""].filter(Boolean).join(" · "))}</small></span>${ya ? icon("check") : icon("plus")}</button>`; }).join("")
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

// ---------------------------------------------------------------- portada: las listas como estantes
function tarjetaLista(L) {
  const R = resumenLista(L), pct = R.n ? Math.round((R.vistas / R.n) * 100) : 0, hecha = R.n && R.vistas === R.n;
  return `<a class="lsa-l ${hecha ? "hecha" : ""}" href="#/listas?l=${encodeURIComponent(L.id)}">${collage(L)}${hecha ? `<span class="lsa-hecha">${icon("check")}Completada</span>` : ""}
    <span class="lsa-t">${esc(L.nombre)}</span>
    <span class="lsa-s">${R.n} ${R.n === 1 ? "película" : "películas"}${R.vistas ? ` · has visto ${R.vistas}` : ""}${R.encajan ? ` · <em>${R.encajan} te encajan</em>` : ""}</span>
    <span class="ls-prog"><span style="width:${pct}%"></span></span></a>`;
}
// la lista del día: una de las de Filora, distinta cada día (la misma para todo el día)
function listaDelDia(T) {
  const F = T.filter((L) => !["tuyas", "parati"].includes(L.grupo) && (L.items || []).length >= 12);
  if (!F.length) return null;
  let h = 0; for (const ch of todayISO()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return F[h % F.length];
}
function heroLista(L) {
  const R = resumenLista(L), P = pelisDe(L).filter((p) => p.poster).slice(0, 8), f = faltan(L);
  return `<a class="lsa-hero" href="#/listas?l=${encodeURIComponent(L.id)}">
    <span class="lsa-hero-b"><small>${icon("star")}Lista del día</small><b>${esc(L.nombre)}</b>${L.desc ? `<span class="lsa-hero-d">${esc(L.desc)}</span>` : ""}
      <span class="lsa-hero-s">${R.n} películas${R.vistas ? ` · has visto ${R.vistas}` : ""}${R.encajan ? ` · <em>${R.encajan} te encajan</em>` : ""}${f.h && R.vistas ? ` · te quedan ≈ ${f.h} h` : ""}</span>
      <span class="btn btn-primary">Ver la lista</span></span>
    <span class="lsa-hero-tira">${P.map((p, i) => `<span class="lsa-hero-p" style="--i:${i}">${posterHTML(p)}${i < 3 ? `<i>${i + 1}</i>` : ""}</span>`).join("")}</span></a>`;
}
function cartaPeli(p, L) {
  const href = hrefPeli(p), tag = href ? "a" : "div", st = S.lis, k = claveItem(itemDe(p));
  const n = st.orden === "puesto" ? p._i + 1 : 0, mover = L.tuya && st.orden === "puesto" && !st.f;
  return `<div class="lsa-c ${p.mia ? "vista" : ""}" ${p.mia ? `data-open="${p.mia.id}"` : ""}${mover ? ` draggable="true" data-lsk="${esc(k)}"` : ""}>
    <${tag} class="lsa-cc" ${href ? `href="${href}"` : ""} ${!p.poster && (p.ids || {}).imdb ? `data-lstt="${p.ids.imdb}"` : ""}>${posterHTML(p)}${notaPeli(p)}
      ${n ? `<span class="lsa-n ${!L.tuya && n <= 3 ? "p" + n : ""}">${n}</span>` : ""}${p.mia ? `<span class="ex-tag vista">${icon("check")}Vista</span>` : p.estreno ? `<span class="ex-tag prox"><b>${+p.estreno.slice(8)}</b>${MESES[+p.estreno.slice(5, 7) - 1].slice(0, 3)}</span>` : p.pend ? `<span class="ex-tag pend">Pendiente</span>` : ""}</${tag}>
    <span class="lsa-bt">${L.tuya ? `${mover ? `<button class="icon-btn" data-lsmov="${esc(k)}|-1" title="Subir un puesto">${icon("chevleft")}</button><button class="icon-btn" data-lsmov="${esc(k)}|1" title="Bajar un puesto">${icon("chevright")}</button>` : ""}<button class="icon-btn" data-lsquita="${esc(k)}" title="Quitar de la lista">${icon("x")}</button>` : botonAListas(p)}${!p.mia && !p.pend && !ro() ? `<button class="icon-btn" data-lspend="${p._i}" title="Guardar en pendientes">${icon("bookmark")}</button>` : ""}</span>
    <div class="lsa-ti">${esc(tit(p))}</div><div class="lsa-me">${esc([p.anio, p.director].filter(Boolean).join(" · "))}</div></div>`;
}
const LIM_GRUPO = 10;
function portada(v, D, T) {
  CARTEL_USADO.clear();
  const q = norm(S.lis.q || ""), abiertos = (S.lis.abiertos = S.lis.abiertos || {});
  const vis = T.filter((L) => !q || norm(L.nombre + " " + (L.desc || "")).includes(q));
  const grupos = GRUPOS_LIS(D).map(([g, n]) => [g, n, vis.filter((L) => L.grupo === g)]).filter(([g, , L]) => L.length || (g === "tuyas" && !q));
  const dia = !q ? listaDelDia(T) : null;
  if (dia) CARTEL_USADO.add((pelisDe(dia).find((p) => p.poster) || {}).poster);
  const nFil = T.filter((L) => L.grupo !== "tuyas").length, hechas = T.filter((L) => { const R = resumenLista(L); return R.n && R.vistas === R.n; }).length;
  const tuyas = (L) => L.length ? `<button class="lsa-l lsa-nueva" id="lsNueva"><span class="ls-col">${icon("plus")}</span><span class="lsa-t">Nueva lista</span><span class="lsa-s">Junta las películas que quieras</span></button>${L.map((l, i) => L.length < 2 ? tarjetaLista(l) : `<div class="lsa-ord" draggable="true" data-lsord="${esc(l.tuya.id)}">${tarjetaLista(l)}<span class="lsa-bt">${i ? `<button class="icon-btn" data-lsordmov="${esc(l.tuya.id)}|-1" title="Antes">${icon("chevleft")}</button>` : ""}${i < L.length - 1 ? `<button class="icon-btn" data-lsordmov="${esc(l.tuya.id)}|1" title="Después">${icon("chevright")}</button>` : ""}</span></div>`).join("")}`
    : `<button class="lsa-vacia" id="lsNueva"><span class="lsa-vacia-i">${icon("listadd")}</span><span><b>Crea tu primera lista</b><small>«Para ver en Navidad», «Las de mi infancia», «Terror para el sábado»… Añade películas desde aquí o con el botón de lista ${icon("listadd")} de cualquier ficha.</small></span><span class="btn btn-primary">${icon("plus")}Nueva lista</span></button>`;
  v.innerHTML = `<div class="lsa">
    <header class="ls-portada"><div><h1 class="h1">Listas</h1><p class="muted">${nFil} listas de las mejores películas por temas, géneros, épocas y países${hechas ? ` · <b class="ls-hechas">${icon("check")}has completado ${hechas}</b>` : ""}.</p></div>
      <label class="ls-q">${icon("search")}<input class="input" id="lsQ" placeholder="Busca una lista: terror, giros, coreano…" value="${esc(S.lis.q || "")}"></label></header>
    <nav class="lsa-nav">${grupos.map(([g, n, L]) => `<button type="button" data-lsir="${g}">${esc(n)}${g !== "tuyas" || L.length ? ` <small>${L.length}</small>` : ""}</button>`).join("")}</nav>
    ${dia ? heroLista(dia) : ""}
    ${!grupos.length ? `<div class="empty"><div class="h2">Ninguna lista con «${esc(S.lis.q)}»</div>Prueba con un género, un país o una década.</div>` : ""}
    ${grupos.map(([g, n, L]) => { const todo = g === "tuyas" || q || abiertos[g] || L.length <= LIM_GRUPO + 2;
      return `<section class="lsa-g" id="lsg-${g}"><div class="lsa-gh"><h2>${esc(n)}</h2><span>${g === "tuyas" ? (L.length > 1 && !q ? `${L.length} · arrastra o usa ‹ › para ordenarlas` : L.length ? `${L.length}` : "") : `${L.length} listas`}</span></div>
      <div class="lsa-rej ${g === "tuyas" && !L.length ? "sin" : ""}">${g === "tuyas" ? tuyas(L) : (todo ? L : L.slice(0, LIM_GRUPO)).map(tarjetaLista).join("")}</div>
      ${!todo ? `<button class="btn lsa-vermas" data-lsabre="${g}">${icon("chevdown")}Ver las ${L.length} listas de ${esc(n.toLowerCase())}</button>` : ""}</section>`; }).join("")}
  </div>`;
  $$("[data-lsir]", v).forEach((b) => (b.onclick = () => { const s = $(`#lsg-${b.dataset.lsir}`); if (s) s.scrollIntoView({ behavior: "smooth", block: "start" }); }));
  $$("[data-lsabre]", v).forEach((b) => (b.onclick = () => { abiertos[b.dataset.lsabre] = true; render._keep = true; render(); }));
  v.onclick = (ev) => { const b = ev.target.closest("[data-lsordmov]"); if (!b) return; ev.preventDefault(); const [id, d] = b.dataset.lsordmov.split("|"); if (ordenarMisListas(id, +d)) { render._keep = true; render(); } };
  arrastre(v, "lsord", (a, b) => { if (ordenarMisListas(a, b)) { render._keep = true; render(); } });
}
function lista(v, L, T) {
  const R = resumenLista(L), P = filtrarLista(L);
  const g = GRUPOS_LIS(LISTAS || {}).find(([k]) => k === L.grupo);
  CARTEL_USADO.clear();
  const otras = T.filter((x) => x.grupo === L.grupo && x.id !== L.id).slice(0, 5);
  const vacia = L.tuya && !pelisDe(L).length;
  v.innerHTML = `<div class="lsa">${cabeceraLista(L, R, `<a class="ls-volver" href="#/listas">${icon("chevleft")}Listas${g ? ` · ${esc(g[1])}` : ""}</a>`)}
    ${empiezaPor(L)}
    ${P.length ? `<div class="lsa-pelis">${P.map((p) => cartaPeli(p, L)).join("")}</div>` : `<div class="empty"><div class="h2">${vacia ? "Tu lista está vacía" : "Nada con ese filtro"}</div>${vacia ? "Pulsa «Añadir películas» o usa el botón de lista en la ficha de cualquier película." : ""}</div>`}
    ${otras.length ? `<section class="lsa-g lsa-mas"><div class="lsa-gh"><h2>${L.tuya ? "Tus otras listas" : `Más listas · ${esc(g ? g[1] : "")}`}</h2><a href="#/listas">Ver todas las listas</a></div><div class="lsa-rej">${otras.map(tarjetaLista).join("")}</div></section>` : ""}</div>`;
  enlazarLista(v, L);
}

// ---------------------------------------------------------------- la página
VIEWS.listas = async (v, qs) => {
  const yo = location.hash;
  if (!LISTAS) v.innerHTML = `<div class="empty"><div class="spinner"></div></div>`;
  const D = await cargarListas();
  if (location.hash !== yo) return;
  if (qs.get("l") !== S.lis.ultima) { S.lis.ultima = qs.get("l"); S.lis.f = ""; S.lis.orden = "puesto"; }
  const T = todasListas(D);
  const L = qs.get("l") ? T.find((x) => x.id === qs.get("l")) : null;
  if (qs.get("l") && !L) { v.innerHTML = `<div class="empty"><div class="h2">Esa lista ya no existe</div><a class="btn" href="#/listas">Ver todas las listas</a></div>`; return; }
  if (L) lista(v, L, T); else portada(v, D, T);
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
