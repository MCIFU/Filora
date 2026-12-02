// Filora · Test de gustos (#/test): todo a la vista y cada cosa se valora con pulgares:
// 👎👎 nada (−2) · 👎 no (−1) · sin pulgar = me da igual (0) · 👍 sí (+1) · 👍👍 mucho (+2).
// Seis apartados: géneros, emociones, historias, épocas, orígenes y estilo. Se guarda en tu perfil
// (preferencias.gustos de tu colección) y entra en la mitad «para ti» del % (app.js predict → ajusteTest),
// pesando más en lo que aún has visto poco.

const G_TODOS = Object.keys(GEN_HUE);
// emociones e historias: se traducen a los géneros que las suelen dar
const EMOCIONES = [
  ["reir", "Reír", ["Comedia"]], ["llorar", "Llorar", ["Drama", "Romance"]], ["miedo", "Pasar miedo", ["Terror"]],
  ["tension", "Tensión", ["Thriller", "Misterio", "Acción"]], ["asombro", "Asombro", ["Ciencia ficción", "Fantasía", "Superhéroes"]],
  ["pensar", "Pensar", ["Drama", "Misterio", "Ciencia ficción", "Documental"]], ["ternura", "Ternura", ["Familiar", "Animación", "Romance"]],
  ["adrenalina", "Adrenalina", ["Acción", "Aventura", "Superhéroes"]], ["inspiracion", "Inspiración", ["Biográfico", "Histórico", "Documental"]],
  ["evasion", "Evasión", ["Aventura", "Fantasía", "Animación", "Musical"]], ["incomodidad", "Incomodidad", ["Thriller", "Terror", "Drama"]],
  ["nostalgia", "Nostalgia", ["Familiar", "Musical", "Western"]],
];
const HISTORIAS = [
  ["crimen", "Crímenes y mafia", ["Crimen", "Thriller"]], ["guerra", "Guerras", ["Bélico", "Histórico"]], ["amor", "Historias de amor", ["Romance"]],
  ["reales", "Hechos reales", ["Biográfico", "Histórico", "Documental"]], ["futuro", "Futuro y tecnología", ["Ciencia ficción"]],
  ["sobrenatural", "Lo sobrenatural", ["Terror", "Fantasía"]], ["familia", "Familias", ["Drama", "Familiar", "Comedia"]],
  ["investigacion", "Investigaciones", ["Misterio", "Thriller", "Crimen"]], ["viajes", "Viajes y aventuras", ["Aventura"]],
  ["musica", "Música y baile", ["Musical"]], ["oeste", "El Oeste", ["Western"]], ["poderes", "Superpoderes", ["Superhéroes"]],
  ["infancia", "Infancia y crecer", ["Familiar", "Animación", "Drama"]], ["espias", "Espías y conspiraciones", ["Thriller", "Acción"]],
];
const EPOCAS = [["mudo", "Clásicos antiguos", "Antes de 1960", 0, 1959], ["6070", "Años 60 y 70", "1960–1979", 1960, 1979], ["80", "Años 80", "1980–1989", 1980, 1989],
  ["90", "Años 90", "1990–1999", 1990, 1999], ["2000", "Años 2000", "2000–2009", 2000, 2009], ["2010", "Años 2010", "2010–2019", 2010, 2019], ["estreno", "Estrenos", "De 2020 en adelante", 2020, 9999]];
const ORIGENES = [["eeuu", "Estados Unidos", ["Estados Unidos"]], ["espana", "España", ["España"]], ["francia", "Francia", ["Francia"]], ["italia", "Italia", ["Italia"]],
  ["reinounido", "Reino Unido", ["Reino Unido"]], ["europa", "Resto de Europa", ["Alemania", "Bélgica", "Dinamarca", "Suecia", "Noruega", "Países Bajos", "Austria", "Suiza", "Polonia", "Irlanda", "Grecia", "Portugal", "Rumanía", "Hungría", "República Checa", "Finlandia", "Islandia"]],
  ["japon", "Japón", ["Japón"]], ["corea", "Corea del Sur", ["Corea del Sur"]], ["china", "China y Hong Kong", ["China", "Hong Kong", "Taiwán"]], ["india", "India", ["India"]],
  ["latam", "Latinoamérica", ["México", "Argentina", "Chile", "Colombia", "Perú", "Uruguay", "Cuba", "Venezuela", "Brasil"]]];
const ESTILOS = [["corta", "Películas cortas", "Menos de 100 minutos"], ["larga", "Películas largas", "Más de dos horas y media"], ["autor", "Cine de autor", "Lo que aplaude la crítica"],
  ["popular", "Grandes éxitos", "Lo que ve todo el mundo"], ["saga", "Sagas", "Secuelas y franquicias"], ["original", "Historias originales", "Nada de secuelas"],
  ["consagrado", "Directores consagrados", "Premiados y con nombre"], ["nuevo", "Nuevas voces", "Directores por descubrir"], ["festival", "Cine de festival", "Cannes, Venecia, Berlín, San Sebastián"],
  ["ligero", "Cine ligero", "Para pasar el rato"], ["byn", "Blanco y negro", "Películas antiguas en b/n"]];
const APARTADOS = [
  ["Géneros", G_TODOS.map((g) => ["g:" + g, g, ""])],
  ["Emociones", EMOCIONES.map(([k, t, g]) => ["m:" + k, t, g.join(", ")])],
  ["Historias", HISTORIAS.map(([k, t, g]) => ["h:" + k, t, g.join(", ")])],
  ["Épocas", EPOCAS.map(([k, t, s]) => ["e:" + k, t, s])],
  ["Orígenes", ORIGENES.map(([k, t]) => ["o:" + k, t, ""])],
  ["Estilo", ESTILOS.map(([k, t, s]) => ["s:" + k, t, s])],
];

// Tu test va en tu perfil (preferencias.gustos de tu colección): te sigue de un ordenador a otro y cada cuenta
// tiene el suyo. Sin cuenta (web de solo lectura) se queda en este navegador.
function leerTestLocal() { try { const t = JSON.parse(localStorage.getItem("filora.test") || "null"); return t && t.v ? t : null; } catch (e) { return null; } }
function gustosTest() {
  const p = S.db && S.db.preferencias;
  if (!ro() && p && "gustos" in p) return p.gustos || null;
  return leerTestLocal();
}
let TEST_GUARDANDO = null;
function guardarTest(w) {
  const limpio = Object.fromEntries(Object.entries(w).filter(([, x]) => x));
  const g = Object.keys(limpio).length ? { v: 2, w: limpio, fecha: todayISO() } : null;
  S.prof = null; S.cartIdx = null; // las recomendaciones se recalculan con el test
  if (ro()) { try { g ? localStorage.setItem("filora.test", JSON.stringify(g)) : localStorage.removeItem("filora.test"); } catch (e) { /* */ } return; }
  S.db.preferencias = { ...(S.db.preferencias || {}), gustos: g };
  clearTimeout(TEST_GUARDANDO); // se guarda medio segundo después del último pulgar
  TEST_GUARDANDO = setTimeout(() => enFondo(api("preferencias", { method: "PUT", body: { gustos: g } }).then((p) => { if (p && p.mod) S.db.preferencias = { ...S.db.preferencias, mod: p.mod }; }), "No se ha guardado tu test"), 600);
}
// el test que hiciste antes en este navegador sube a tu perfil la primera vez
function subirTestLocal() {
  const t = leerTestLocal(), p = S.db && S.db.preferencias;
  if (!t || ro() || (p && p.gustos)) return;
  guardarTest(t.w);
  try { localStorage.removeItem("filora.test"); } catch (e) { /* */ }
}

// ajuste a la nota «para ti» de una película (en puntos): géneros (+ emociones e historias), época, origen y estilo
function ajusteTest(it, pr) {
  const T = gustosTest();
  if (!T || !T.w) return { s: 0 };
  const w = T.w, poco = (n) => 8 / (8 + (n || 0)); // con muchas notas tuyas en eso, el test cuenta poco
  let s = 0, mejor = null, mejorV = 0;
  // cada género: lo que le diste + la mitad de las emociones e historias que lo incluyen
  const peso = (g) => { let x = w["g:" + g] || 0; for (const [k, , G] of EMOCIONES) if (G.includes(g)) x += 0.5 * (w["m:" + k] || 0); for (const [k, , G] of HISTORIAS) if (G.includes(g)) x += 0.5 * (w["h:" + k] || 0); return clamp(x, -3, 3); };
  const gs = (it.generos || []).map((g) => [g, peso(g)]).filter(([, x]) => x);
  if (gs.length) {
    s += 0.3 * mean(gs.map(([g, x]) => x * poco((pr.genres.get(g) || {}).n)));
    const top = gs.reduce((m, x) => (x[1] > m[1] ? x : m), gs[0]);
    if (top[1] > 0) { mejor = frase(top[0]); mejorV = top[1]; }
  }
  if (it.anio) { const e = EPOCAS.find(([, , , a, b]) => it.anio >= a && it.anio <= b); if (e && w["e:" + e[0]]) s += 0.25 * w["e:" + e[0]] * poco((pr.decades.get(Math.floor(it.anio / 10) * 10) || {}).n); }
  if (it.pais) { const o = ORIGENES.find(([, , L]) => L.includes(it.pais)); if (o && w["o:" + o[0]]) s += 0.25 * w["o:" + o[0]] * poco((pr.countries.get(it.pais) || {}).n); }
  // estilo
  const r = notaImdb(it), c = notaCritica(it), votos = r ? r[1] || 0 : 0, est = [];
  if (it.duracion) est.push(it.duracion < 100 ? "corta" : it.duracion > 150 ? "larga" : "");
  if (votos >= 250000) est.push("popular"); else if ((c != null && c >= 7.2) || (it.faCrit && it.faCrit[0] > it.faCrit[2] * 2)) est.push("autor");
  est.push(it.saga ? "saga" : "original");
  if (it.director && typeof DIRECTORES !== "undefined" && DIRECTORES) { const d = splitDir(it.director).map((x) => DIRECTORES[normPersona(x)]).filter(Boolean)[0]; est.push(d && d[0] * 3 + d[1] >= 4 ? "consagrado" : "nuevo"); }
  if ((it.premios || []).some((x) => /Cannes|Venecia|Berl[ií]n|San Sebasti/i.test(x))) est.push("festival"); else if ((it.generos || []).some((g) => ["Comedia", "Familiar", "Animación", "Aventura"].includes(g))) est.push("ligero");
  if (it.anio && it.anio < 1960) est.push("byn");
  for (const k of est) if (k && w["s:" + k]) s += 0.12 * w["s:" + k];
  s = clamp(s, -1.4, 1.4);
  return { s, txt: mejor ? `En tu test te interesa${mejorV >= 2 ? " mucho" : ""} ${mejor}` : "Encaja con tu test de gustos" };
}

// pulgares: arriba, dos arriba superpuestos, abajo, dos abajo
const PULGAR = '<path d="M7 11v9H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3Zm0 0 3.6-7.2A1.6 1.6 0 0 1 13.6 5v4h5.3a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.7 20H7"/>';
const pulgar = (n, abajo) => `<svg viewBox="0 0 ${n === 2 ? 34 : 24} 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"${abajo ? ' style="transform:scaleY(-1)"' : ""}>${n === 2 ? `<g transform="translate(9 0)" opacity=".55">${PULGAR}</g><g>${PULGAR}</g>` : PULGAR}</svg>`;
const OPCIONES = [[-2, "No me interesa nada", pulgar(2, true)], [-1, "No me interesa", pulgar(1, true)], [1, "Me interesa", pulgar(1)], [2, "Me interesa mucho", pulgar(2)]];

S.test_ = S.test_ || {};
VIEWS.test = (v, qs) => {
  subirTestLocal();
  const T0 = gustosTest();
  if (qs && qs.get("ver") === "resultado" && T0) return resultadoTest(v);
  const w = { ...((T0 && T0.w) || {}) };
  const total = APARTADOS.reduce((n, [, L]) => n + L.length, 0);
  const fila = ([k, t, s]) => `<li class="tg-f ${w[k] ? (w[k] > 0 ? "si" : "no") : ""}" data-k="${esc(k)}"><span class="tg-ft"><b>${esc(t)}</b>${s ? `<small>${esc(s)}</small>` : ""}</span>
    <span class="tg-pul" role="group" aria-label="${esc(t)}">${OPCIONES.map(([x, l, svg]) => `<button class="tg-b ${x < 0 ? "abajo" : "arriba"} ${w[k] === x ? "on" : ""}" data-v="${x}" title="${l}" aria-label="${l}" aria-pressed="${w[k] === x}">${svg}</button>`).join("")}</span></li>`;
  v.innerHTML = `<div class="tg tg2">
    <div class="page-head"><div><div class="eyebrow">Test de gustos</div><h1 class="h1">¿Qué te interesa?</h1>
      <p>Marca lo que quieras: un pulgar arriba es «me interesa», dos «me interesa mucho»; uno abajo «no me interesa», dos «no me interesa nada». Sin pulgar, te da igual. ${ro() ? "Sin cuenta se guarda solo en este navegador." : "Se guarda al momento en tu perfil (te sigue en cualquier ordenador)"} y pesa más en lo que aún has visto poco.</p></div>
      <div class="ph-acc"><a class="btn btn-primary" href="#/test?ver=resultado" id="tgVer">Ver mis recomendaciones</a></div></div>
    <div class="tg-ley">${OPCIONES.map(([x, l, svg]) => `<span class="${x < 0 ? "abajo" : "arriba"}">${svg}${l}</span>`).join("")}<span class="tg-cuenta" id="tgCuenta"></span></div>
    <nav class="tg-ir">${APARTADOS.map(([t]) => `<a href="#" data-tgir="${esc(t)}">${esc(t)}</a>`).join("")}</nav>
    ${APARTADOS.map(([t, L]) => `<section class="tg-ap" id="tg-${esc(t)}"><h2>${esc(t)}</h2><ul class="tg-lista">${L.map(fila).join("")}</ul></section>`).join("")}
    <div class="tg-otras"><a class="btn btn-primary" href="#/test?ver=resultado">Ver mis recomendaciones</a><button class="btn btn-ghost" id="tgBorrar">Borrar todo</button></div></div>`;
  const cuenta = () => { const n = Object.values(w).filter(Boolean).length; $("#tgCuenta").textContent = `${n} de ${total} marcadas`; const ver = $("#tgVer"); if (ver) ver.classList.toggle("off", !n); };
  cuenta();
  $$(".tg-b", v).forEach((b) => (b.onclick = () => {
    const li = b.closest(".tg-f"), k = li.dataset.k, x = +b.dataset.v;
    w[k] = w[k] === x ? 0 : x; // volver a pulsar lo quita (me da igual)
    li.className = `tg-f ${w[k] ? (w[k] > 0 ? "si" : "no") : ""}`;
    li.querySelectorAll(".tg-b").forEach((y) => { const on = +y.dataset.v === w[k]; y.classList.toggle("on", on); y.setAttribute("aria-pressed", on); });
    guardarTest(w); cuenta();
  }));
  $$("[data-tgir]", v).forEach((a) => (a.onclick = (ev) => { ev.preventDefault(); const el = document.getElementById("tg-" + a.dataset.tgir); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 80, behavior: "smooth" }); }));
  $("#tgBorrar").onclick = () => { for (const k of Object.keys(w)) w[k] = 0; guardarTest(w); toast("Test borrado: Filora vuelve a fiarse solo de tus notas", "x"); VIEWS.test(v); };
};
function resultadoTest(v) {
  const T = gustosTest(), w = (T && T.w) || {};
  const nombres = Object.fromEntries(APARTADOS.flatMap(([, L]) => L.map(([k, t]) => [k, t])));
  const L = Object.entries(w).filter(([k]) => nombres[k]).sort((a, b) => b[1] - a[1]);
  const chip = ([k, x]) => `<span class="tg-chip ${x > 0 ? "si" : "no"}">${x === 2 || x === -2 ? pulgar(2, x < 0) : pulgar(1, x < 0)}${esc(nombres[k])}</span>`;
  const recs = topRecs(16, { variedad: 1 }).filter((r) => !r.pend).slice(0, 10);
  v.innerHTML = `<div class="tg tg-res">
    <div class="eyebrow">Test de gustos${T && T.fecha ? ` · ${fechaLarga(T.fecha)}` : ""}</div>
    <h1 class="tg-p">Tu perfil</h1>
    <div class="tg-cols"><div><h3 class="pb-h">Te interesa</h3><div class="tg-chips">${L.filter(([, x]) => x > 0).map(chip).join("") || `<span class="dim">Nada marcado</span>`}</div></div>
      <div><h3 class="pb-h">No te interesa</h3><div class="tg-chips">${L.filter(([, x]) => x < 0).reverse().map(chip).join("") || `<span class="dim">Nada marcado</span>`}</div></div></div>
    ${recs.length ? `<h3 class="pb-h tg-h">Con esto, ahora te recomiendo</h3><div class="tg-recs">${recs.map((r) => `<a class="tg-rec" href="${fichaDe(r)}"><span class="tg-rec-c">${posterHTML(r)}</span><b>${esc(r.titulo)}</b>${matchTag(r.m.pct, r.m.critica)}</a>`).join("")}</div>` : ""}
    <div class="tg-otras"><a class="btn btn-primary" href="#/test">Cambiar mis respuestas</a><a class="btn" href="#/recomendaciones">Ir a Para ti</a></div></div>`;
}
