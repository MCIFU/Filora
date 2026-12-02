// Filora · Test de gustos (#/test): duelos «¿esto o aquello?» de géneros, sensaciones, épocas, orígenes y duración.
// Las respuestas se guardan en este navegador (localStorage filora.test) y entran en la mitad «para ti» del %
// (app.js predict → ajusteTest): pesan más donde aún tienes pocas notas.

const DUELOS = [
  { p: "Esta noche te apetece…", a: { t: "Reír", s: "Comedia", g: ["Comedia"] }, b: { t: "Pasar miedo", s: "Terror", g: ["Terror"] } },
  { p: "Prefieres que una película te…", a: { t: "Emocione", s: "Drama, romance", g: ["Drama", "Romance"] }, b: { t: "Acelere el pulso", s: "Acción, aventura", g: ["Acción", "Aventura"] } },
  { p: "¿Dónde te llevas mejor?", a: { t: "En mundos imposibles", s: "Ciencia ficción, fantasía", g: ["Ciencia ficción", "Fantasía"] }, b: { t: "En historias reales", s: "Biopics, cine histórico, documental", g: ["Biográfico", "Histórico", "Documental"] } },
  { p: "Una buena trama es…", a: { t: "Un misterio por resolver", s: "Thriller, misterio, crimen", g: ["Thriller", "Misterio", "Crimen"] }, b: { t: "Una historia de amor", s: "Romance, comedia romántica", g: ["Romance"] } },
  { p: "Entre estos dos…", a: { t: "Animación", s: "Pixar, Ghibli, Disney…", g: ["Animación"] }, b: { t: "Cine bélico", s: "Guerras y soldados", g: ["Bélico"] } },
  { p: "¿Qué sensación buscas más a menudo?", a: { t: "Pensar", s: "Que me deje dándole vueltas", g: ["Ciencia ficción", "Drama", "Misterio"] }, b: { t: "Desconectar", s: "Pasar un buen rato sin más", g: ["Comedia", "Aventura", "Familiar"] } },
  { p: "Si tienes que elegir época…", a: { t: "Clásicos", s: "Antes de 1980", epoca: "clasico" }, b: { t: "Cine reciente", s: "De 2015 en adelante", epoca: "reciente" } },
  { p: "¿De dónde?", a: { t: "Hollywood", s: "Cine de Estados Unidos", origen: "eeuu" }, b: { t: "Cine europeo", s: "Francia, Italia, Reino Unido…", origen: "europa" } },
  { p: "Y entre estos…", a: { t: "Cine español", s: "De aquí", origen: "espana" }, b: { t: "Cine asiático", s: "Japón, Corea, China…", origen: "asia" } },
  { p: "La duración ideal…", a: { t: "Corta", s: "Menos de hora y cuarenta", dur: "corta" }, b: { t: "Épica", s: "Más de dos horas y media", dur: "larga" } },
  { p: "Para un domingo…", a: { t: "Un musical", s: "Canciones y coreografías", g: ["Musical"] }, b: { t: "Un western", s: "Duelos al sol", g: ["Western"] } },
  { p: "En el cine de géneros…", a: { t: "Superhéroes", s: "Marvel, DC…", g: ["Superhéroes"] }, b: { t: "Terror psicológico", s: "Que no puedas dormir", g: ["Terror", "Thriller"] } },
  { p: "Si es una historia de crímenes…", a: { t: "Del lado de los gánsteres", s: "Crimen, mafia", g: ["Crimen"] }, b: { t: "Del lado del detective", s: "Misterio, investigación", g: ["Misterio"] } },
  { p: "Y por último…", a: { t: "Una gran aventura", s: "Viajes, tesoros, expediciones", g: ["Aventura", "Fantasía"] }, b: { t: "Un drama íntimo", s: "Pocos personajes, mucha verdad", g: ["Drama"] } },
];
const EUROPA = new Set(["Francia", "Italia", "Reino Unido", "Alemania", "Bélgica", "Dinamarca", "Suecia", "Noruega", "Países Bajos", "Austria", "Suiza", "Polonia", "Irlanda", "Grecia", "Portugal", "Rumanía", "Hungría", "República Checa", "Finlandia", "Islandia"]);
const ASIA = new Set(["Japón", "Corea del Sur", "China", "Hong Kong", "Taiwán", "India", "Tailandia", "Irán", "Indonesia", "Filipinas", "Vietnam"]);

function leerTest() { try { return JSON.parse(localStorage.getItem("filora.test") || "null"); } catch (e) { return null; } }
let TEST_GUSTOS = leerTest();
const pesoTest = (o) => { const w = {}; for (const g of o.g || []) w["g:" + g] = 1; if (o.epoca) w["e:" + o.epoca] = 1; if (o.origen) w["o:" + o.origen] = 1; if (o.dur) w["d:" + o.dur] = 1; return w; };
// pesos del test (-2…+2) a partir de las respuestas [{i, r: "a" | "b" | "igual" | "ninguna"}]
function pesosTest(resp) {
  const w = {};
  const sumar = (o, x) => { for (const k of Object.keys(pesoTest(o))) w[k] = clamp((w[k] || 0) + x, -2, 2); };
  for (const { i, r } of resp) {
    const d = DUELOS[i]; if (!d) continue;
    if (r === "a") { sumar(d.a, 1); sumar(d.b, -0.5); } else if (r === "b") { sumar(d.b, 1); sumar(d.a, -0.5); } else if (r === "ninguna") { sumar(d.a, -0.5); sumar(d.b, -0.5); }
  }
  return w;
}
// ajuste a la nota «para ti» de una película (en puntos): géneros, época, origen y duración
function ajusteTest(it, pr) {
  const T = TEST_GUSTOS;
  if (!T || !T.w) return { s: 0 };
  const w = T.w, poco = (n) => 8 / (8 + (n || 0)); // con muchas notas tuyas en eso, el test cuenta poco
  let s = 0, mejor = null;
  const gs = (it.generos || []).filter((g) => w["g:" + g]);
  if (gs.length) {
    const v = mean(gs.map((g) => w["g:" + g] * poco((pr.genres.get(g) || {}).n)));
    s += 0.35 * v;
    const top = gs.reduce((m, g) => (w["g:" + g] > w["g:" + m] ? g : m), gs[0]);
    if (w["g:" + top] > 0) mejor = frase(top);
  }
  if (it.anio) { const e = it.anio < 1980 ? "clasico" : it.anio >= 2015 ? "reciente" : null; if (e && w["e:" + e]) s += 0.25 * w["e:" + e] * poco((pr.decades.get(Math.floor(it.anio / 10) * 10) || {}).n); }
  if (it.pais) { const o = it.pais === "Estados Unidos" ? "eeuu" : it.pais === "España" ? "espana" : EUROPA.has(it.pais) ? "europa" : ASIA.has(it.pais) ? "asia" : null; if (o && w["o:" + o]) s += 0.25 * w["o:" + o] * poco((pr.countries.get(it.pais) || {}).n); }
  if (it.duracion) { const d = it.duracion < 100 ? "corta" : it.duracion > 150 ? "larga" : null; if (d && w["d:" + d]) s += 0.2 * w["d:" + d]; }
  s = clamp(s, -1.2, 1.2);
  return { s, txt: mejor ? `En tu test de gustos elegiste ${mejor}` : "Encaja con tu test de gustos" };
}

S.test_ = S.test_ || { i: 0, resp: [] };
VIEWS.test = (v) => {
  const st = S.test_;
  const guardado = TEST_GUSTOS;
  if (st.i >= DUELOS.length || (st.verRes && guardado)) return resultadoTest(v);
  const d = DUELOS[st.i];
  const opcion = (k, o) => `<button class="tg-op" data-tg="${k}"><b>${esc(o.t)}</b><span>${esc(o.s)}</span></button>`;
  v.innerHTML = `<div class="tg">
    <div class="tg-cab"><div class="eyebrow">Test de gustos · ${st.i + 1} de ${DUELOS.length}</div><div class="tg-barra"><i style="width:${(100 * st.i) / DUELOS.length}%"></i></div></div>
    <h1 class="tg-p">${esc(d.p)}</h1>
    <div class="tg-duelo">${opcion("a", d.a)}<span class="tg-o">o</span>${opcion("b", d.b)}</div>
    <div class="tg-otras"><button class="btn btn-ghost" data-tg="igual">Me da igual</button><button class="btn btn-ghost" data-tg="ninguna">Ninguna de las dos</button>
      ${st.i > 0 ? `<button class="btn btn-ghost" data-tg="atras">${icon("chevleft")}Anterior</button>` : ""}${guardado ? `<button class="btn btn-ghost" data-tg="res">Ver mi resultado anterior</button>` : ""}</div>
    <p class="dim tg-nota">Tus respuestas se suman a lo que Filora sabe por tus notas: pesan más en lo que aún has visto poco.</p></div>`;
  $$("[data-tg]", v).forEach((b) => (b.onclick = () => {
    const r = b.dataset.tg;
    if (r === "res") { st.verRes = true; return VIEWS.test(v); }
    if (r === "atras") { st.i--; st.resp.pop(); return VIEWS.test(v); }
    st.resp.push({ i: st.i, r }); st.i++;
    if (st.i >= DUELOS.length) {
      TEST_GUSTOS = { w: pesosTest(st.resp), resp: st.resp, fecha: todayISO() };
      try { localStorage.setItem("filora.test", JSON.stringify(TEST_GUSTOS)); } catch (e) { /* */ }
      S.prof = null; S.cartIdx = null; // las recomendaciones se recalculan con el test
    }
    VIEWS.test(v);
  }));
};
function resultadoTest(v) {
  const T = TEST_GUSTOS, w = (T && T.w) || {};
  const nombre = (k) => { const [t, x] = k.split(":"); return t === "g" ? x : { clasico: "Clásicos", reciente: "Cine reciente", eeuu: "Hollywood", europa: "Cine europeo", espana: "Cine español", asia: "Cine asiático", corta: "Películas cortas", larga: "Películas largas" }[x] || x; };
  const L = Object.entries(w).sort((a, b) => b[1] - a[1]);
  const si = L.filter(([, x]) => x > 0), no = L.filter(([, x]) => x < 0).reverse();
  const recs = topRecs(12, { variedad: 1 }).filter((r) => !r.pend).slice(0, 8);
  v.innerHTML = `<div class="tg tg-res">
    <div class="eyebrow">Test de gustos${T && T.fecha ? ` · ${fechaLarga(T.fecha)}` : ""}</div>
    <h1 class="tg-p">Tu perfil</h1>
    <div class="tg-cols"><div><h3 class="pb-h">Te tira</h3><div class="tg-chips">${si.map(([k, x]) => `<span class="tg-chip si" style="--f:${x / 2}">${esc(nombre(k))}</span>`).join("") || `<span class="dim">Nada en especial</span>`}</div></div>
      <div><h3 class="pb-h">Te tira menos</h3><div class="tg-chips">${no.map(([k, x]) => `<span class="tg-chip no" style="--f:${-x / 2}">${esc(nombre(k))}</span>`).join("") || `<span class="dim">Nada en especial</span>`}</div></div></div>
    ${recs.length ? `<h3 class="pb-h tg-h">Con esto, ahora te recomiendo</h3><div class="tg-recs">${recs.map((r) => `<a class="tg-rec" href="${fichaDe(r)}"><span class="tg-rec-c">${posterHTML(r)}</span><b>${esc(r.titulo)}</b>${matchTag(r.m.pct, r.m.critica)}</a>`).join("")}</div>` : ""}
    <div class="tg-otras"><button class="btn btn-primary" id="tgOtra">Repetir el test</button><a class="btn" href="#/recomendaciones">Ir a Para ti</a>${T ? `<button class="btn btn-ghost" id="tgBorrar">Borrar mi test</button>` : ""}</div></div>`;
  $("#tgOtra").onclick = () => { S.test_ = { i: 0, resp: [] }; VIEWS.test(v); };
  const bo = $("#tgBorrar"); if (bo) bo.onclick = () => { try { localStorage.removeItem("filora.test"); } catch (e) { /* */ } TEST_GUSTOS = null; S.prof = null; S.test_ = { i: 0, resp: [] }; toast("Test borrado: Filora vuelve a fiarse solo de tus notas", "x"); VIEWS.test(v); };
}
