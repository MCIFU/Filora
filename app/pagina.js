/* ============================================================
   Filora · «Página de la película» (la página entera, #/pelicula; dic-2026, petición del usuario).
   La ficha rápida (fichas.js pintaFicha) no cambia; la página es más ancha y se reparte en pestañas:
   Resumen · Reparto y equipo · Taquilla · Premios · Notas y crítica · Datos (&tab=…, sin recargar).
   VIEWS.pelicula (ficha-wd.js) monta los bloques B y llama a paginaCompleta; cada pestaña se carga
   la primera vez que se abre (la taquilla y los premios se piden antes, en segundo plano, para sus cifras).
   ============================================================ */
const PG_TABS = [["resumen", "Resumen"], ["episodios", "Episodios"], ["reparto", "Reparto y equipo"], ["taquilla", "Taquilla"], ["premios", "Premios"], ["notas", "Notas y crítica"], ["datos", "Datos"]];
const EQUIPO_WD = [["P57", "Dirección"], ["P58", "Guion"], ["P162", "Producción"], ["P1431", "Producción ejecutiva"], ["P86", "Música"], ["P344", "Fotografía"],
  ["P1040", "Montaje"], ["P2554", "Diseño de producción"], ["P3174", "Dirección artística"], ["P2515", "Vestuario"], ["P4805", "Maquillaje"]];
// propiedades de la pestaña «Datos» (se piden sus nombres al cargar la página)
const DATOS_WD = ["P364", "P495", "P462", "P2061", "P915", "P840", "P2408", "P921", "P144", "P179", "P155", "P156", "P1657", "P1981", "P3306", "P272", "P750"];
const qid = (v) => (v && v.id) || null;
const claimsDe = (e, p) => (((e && e.claims) || {})[p] || []).filter((c) => c.rank !== "deprecated" && c.mainsnak && c.mainsnak.datavalue);
const qual = (c, p) => ((((c.qualifiers || {})[p]) || [])[0] || {}).datavalue;
const plural = (n, uno, varios) => `${fmtInt(n)} ${n === 1 ? uno : varios}`;

function paginaCompleta(v, C) {
  const { e } = C;
  // el título con el que la tienes (en España) antes que el de Wikidata, que a veces es el original («Inception» → «Origen»)
  const B = (C.B = C.mia && C.mia.titulo && norm(C.mia.titulo) !== norm(C.B.titulo) ? { ...C.B, titulo: C.mia.titulo, orig: C.B.orig || C.B.titulo } : C.B);
  const tabs = PG_TABS.filter(([k]) => !((C.futura || C.peli.serie) && k === "taquilla") && !(k === "episodios" && (!C.peli.serie || C.futura))); // las series no tienen taquilla; los episodios, solo series
  const st = (C.st = { tab: tabs.some(([k]) => k === C.tab) ? C.tab : "resumen", hechas: new Set() });
  C.nRep = claimsDe(e, "P161").length || claimsDe(e, "P725").length;
  C.nEquipo = EQUIPO_WD.reduce((t, [p]) => t + idsDe(e, p).length, 0);
  const cuenta = { reparto: C.nRep ? fmtInt(C.nRep) : "" };
  v.innerHTML = `<div class="pgc">
    <header class="pgc-hero">${B.posterUrl ? `<div class="pgc-fondo"><img src="${esc(B.posterUrl)}" alt="" referrerpolicy="no-referrer"></div>` : ""}
      <article class="fd fd-pagina pgc-hero-in">
        <div class="fd-cartel-img pgc-cartel">${B.poster}</div>
        <div class="pgc-cab">
          <div class="fd-top"><span class="fd-tipo">${B.serie ? "Página de la serie" : "Página de la película"}</span>${B.acciones ? `<span class="fd-acts">${B.acciones}</span>` : ""}</div>
          ${B.estado ? `<div class="fd-estado">${B.estado}</div>` : ""}${fdTitulo(B)}${B.etiquetas || ""}
          ${B.ficha}${B.cuenta}
          <div class="fd-cifras">${B.cifras}</div>${B.puesto || ""}
          ${B.notas || ""}
        </div>
      </article>
    </header>
    <nav class="pz-tabs pgc-tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" class="${st.tab === k ? "on" : ""}" data-pgt="${k}">${l}<span id="pgN-${k}">${cuenta[k] || ""}</span></button>`).join("")}</nav>
    <div class="pgc-paneles">${tabs.map(([k]) => `<section class="pgc-panel pgc-${k}" data-panel="${k}"${k === st.tab ? "" : " hidden"}>${k === "resumen" ? resumenPg(C) : `<div class="cargando"><span class="bobina"></span>Cargando…</div>`}</section>`).join("")}</div>
  </div>`;
  st.hechas.add("resumen");
  const abrir = (k, subir) => {
    if (!tabs.some(([x]) => x === k)) return;
    st.tab = k;
    v.querySelectorAll("[data-pgt]").forEach((b) => b.classList.toggle("on", b.dataset.pgt === k));
    v.querySelectorAll("[data-panel]").forEach((p) => (p.hidden = p.dataset.panel !== k));
    history.replaceState(history.state, "", location.hash.replace(/&tab=[^&]*/, "") + (k === "resumen" ? "" : `&tab=${k}`));
    const nav = $(".pgc-tabs", v), y = nav ? nav.getBoundingClientRect().top + scrollY - 70 : 0;
    if (subir && scrollY > y) scrollTo({ top: y });
    cargarPanel(C, k, v);
  };
  v.onclick = (ev) => {
    const t = ev.target.closest("[data-pgt],[data-ir],[data-pgmas]");
    if (!t) return;
    if (t.dataset.pgmas) { const tb = t.previousElementSibling; if (tb) tb.classList.remove("pg-recogida"); t.remove(); return; }
    abrir(t.dataset.pgt || t.dataset.ir, true);
  };
  // datos que dan cifras a las pestañas, en segundo plano
  if (C.ids.imdb && !C.futura && !C.peli.serie) C.taqP = fetch(`${API_WEB}/api/taquilla?imdb=${C.ids.imdb}&detalle=1`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  C.premP = premiosDetalle(C.q).catch(() => []);
  C.premP.then((L) => { const n = $("#pgN-premios", v); if (n && L.length) { const g = L.filter((x) => x.g).length; n.textContent = g ? `${g} / ${L.length}` : String(L.length); } });
  if (C.taqP) C.taqP.then((t) => { const n = $("#pgN-taquilla", v); if (n && t && t.mundial) n.textContent = money(t.mundial); });
  C.etqP = entidadesWD([...new Set([...DATOS_WD.flatMap((p) => idsDe(e, p)), ...claimsDe(e, "P577").map((c) => qid((qual(c, "P291") || {}).value)).filter(Boolean)])], "labels", "enwiki");
  C.etqP.then((R) => { const b = $("#pgSaga", v); if (b && C.vivo()) b.outerHTML = sagaPg(C, R); });
  // compañías (Wikidata) y, en Filora del PC, la ficha del ICAA: quién la estrenó en España y cuánta gente fue a verla
  C.icaaP = icaaPeli(C);
  Promise.all([C.etqP, C.icaaP]).then(([R, I]) => { const b = $("#pgEmp", v); if (b && C.vivo()) b.outerHTML = empresasPg(C, R, I); });
  if (st.tab !== "resumen") cargarPanel(C, st.tab, v);
}

function cargarPanel(C, k, v) {
  if (C.st.hechas.has(k)) return;
  C.st.hechas.add(k);
  const box = v.querySelector(`[data-panel="${k}"]`);
  const f = { episodios: episodiosPg, reparto: repartoPg, taquilla: taquillaPg, premios: premiosPg, notas: notasPg, datos: datosPg }[k];
  if (box && f) f(C, box).catch((er) => { console.warn(er); if (C.vivo()) box.innerHTML = `<p class="dim">No se ha podido cargar ahora mismo.</p>`; });
}

// ---------------------------------------------------------------- Resumen
function resumenPg(C) {
  const { B } = C;
  return `<div class="pgc-res">
    <div class="pgc-main">
      ${B.trama}
      ${B.reparto ? `${B.reparto}<button class="pgc-ir" data-ir="reparto">Todo el reparto${C.nRep > 1 ? ` (${fmtInt(C.nRep)})` : ""} y el equipo técnico</button>` : ""}
      <section class="pgc-trailer">${B.trailer}</section>
      <div id="pgSaga"></div>
      ${B.resena ? fdResena(B) : ""}
    </div>
    <aside class="pgc-lado">
      <div>${B.donde}${tambienHTML(B)}</div>
      <div>${B.taquilla}${C.futura || !C.ids.imdb || C.peli.serie ? "" : `<button class="pgc-ir" data-ir="taquilla">Toda la taquilla: países, semanas y estrenos</button>`}</div>
      <div>${B.extras}<button class="pgc-ir" data-ir="premios">Todos los premios y candidaturas</button></div>
      <div id="pgEmp"></div>
    </aside>
  </div>`;
}
// saga: de qué serie forma parte, la anterior y la siguiente
function sagaPg(C, R) {
  const e = C.e, nom = (q) => esc(etiqueta(R[q]) || ""), noLista = (q) => !/^(lista|list)\b/i.test(etiqueta(R[q]) || "");
  const peli = (q) => (nom(q) ? `<a href="#/pelicula?q=${q}">${nom(q)}</a>` : "");
  const filas = [
    ["Saga", idsDe(e, "P179").filter(noLista).map(nom).filter(Boolean).join(" · ")],
    ["Anterior", idsDe(e, "P155").map(peli).filter(Boolean).join(" · ")],
    ["Siguiente", idsDe(e, "P156").map(peli).filter(Boolean).join(" · ")],
    ["Basada en", idsDe(e, "P144").map(nom).filter(Boolean).join(" · ")],
  ].filter((x) => x[1]);
  return filas.length ? `<section id="pgSaga"><div class="sub">De dónde viene</div><dl class="pgc-dl">${filas.map(([l, h]) => `<div><dt>${l}</dt><dd>${h}</dd></div>`).join("")}</dl></section>` : `<div id="pgSaga"></div>`;
}

// ---------------------------------------------------------------- Reparto y equipo
async function repartoPg(C, box) {
  const e = C.e;
  let R = repartoWD(e, 999);
  const voces = !R.length;
  if (voces) R = claimsDe(e, "P725").map((c, i) => ({ q: c.mainsnak.datavalue.value.id, pq: null, ps: (qual(c, "P4633") || {}).value || null, i }));
  const equipo = EQUIPO_WD.map(([p, l]) => [l, idsDe(e, p)]).filter((x) => x[1].length);
  // «miembro del equipo» (P3092) con su papel (P3831)
  const otros = new Map();
  for (const c of claimsDe(e, "P3092")) { const r = qid((qual(c, "P3831") || {}).value); if (r) otros.set(r, [...(otros.get(r) || []), c.mainsnak.datavalue.value.id]); }
  const empresas = [["Productoras", idsDe(e, "P272")], ["Distribuidoras", idsDe(e, "P750")]].filter((x) => x[1].length);
  const todos = [...R.map((r) => r.q), ...R.map((r) => r.pq).filter(Boolean), ...equipo.flatMap((x) => x[1]), ...[...otros.keys()], ...[...otros.values()].flat(), ...empresas.flatMap((x) => x[1])];
  const refs = await entidadesWD(todos, "labels", "enwiki");
  if (!C.vivo()) return;
  // en cuántas películas de tu colección sale cada uno (reparto guardado) o dirige (por el nombre)
  const tuyas = new Map(), dirN = new Map();
  for (const p of S.db.peliculas) {
    for (const r of p.reparto || []) if (r.q) tuyas.set(r.q, (tuyas.get(r.q) || 0) + 1);
    for (const d of splitDir(p.director)) dirN.set(norm(d), (dirN.get(norm(d)) || 0) + 1);
  }
  const yo = C.mia ? 1 : 0, suyo = (q) => (tuyas.get(q) || 0) > yo;
  const enTuyas = (q, dir) => { const n = (dir ? dirN.get(norm(etiqueta(refs[q]))) : 0) || tuyas.get(q) || 0;
    return n > (C.mia ? 1 : 0) ? `<small class="pgr-tuyas">${C.mia ? `Y en ${n - 1} más que has visto` : `En ${plural(n, "película tuya", "películas tuyas")}`}</small>` : ""; };
  const ini = (n) => esc(n.split(" ").map((w) => w[0]).slice(0, 2).join(""));
  const actor = (r, i) => { const n = etiqueta(refs[r.q]); if (!n) return "";
    const pers = r.ps || (r.pq ? etiqueta(refs[r.pq]) : "");
    return `<a class="pgr-a" href="#/persona?q=${r.q}" data-f="${esc(norm(n + " " + pers))}"${suyo(r.q) ? " data-tuya" : ""}>
      <span class="pe-foto" data-pq="${r.q}" data-foto-n="${esc(n)}"><b>${ini(n)}</b></span>
      <span class="pgr-o">${r.o ? r.o : i + 1}</span><span class="pe-n">${esc(n)}</span>${pers ? `<span class="pe-r">${esc(pers)}</span>` : ""}${enTuyas(r.q)}</a>`; };
  const nTuyas = R.filter((r) => suyo(r.q)).length;
  const gente = (L, dir) => L.map((q) => (refs[q] && etiqueta(refs[q]) ? `<span><a href="#/persona?q=${q}">${esc(etiqueta(refs[q]))}</a>${enTuyas(q, dir)}</span>` : "")).filter(Boolean).join("");
  const filasEquipo = [...equipo.map(([l, L]) => [l, gente(L, l === "Dirección")]), ...[...otros].map(([r, L]) => [etiqueta(refs[r]), gente(L)])].filter((x) => x[0] && x[1]);
  box.innerHTML = `<div class="pgr">
    <section>
      <div class="pgr-cab"><div><div class="sub">${voces ? "Voces" : "Reparto"}</div><h2 class="pgc-h">${plural(R.length, "intérprete", "intérpretes")}${nTuyas ? ` · ${fmtInt(nTuyas)} en ${C.mia ? "otras películas" : "películas"} que has visto` : ""}</h2></div>
        <div class="pgr-filtros">${nTuyas ? `<label class="chk"><input type="checkbox" id="pgrTuyas"> Solo los que conoces</label>` : ""}<input class="input" id="pgrQ" type="search" placeholder="Buscar actor o personaje"></div></div>
      <div class="pgr-rej" id="pgrRej" data-imdb="${esc((C.ids || {}).imdb || "")}"${C.peli.serie ? ' data-serie="1"' : ""}>${R.map(actor).join("")}</div>${R.length ? "" : `<p class="dim pgr-vacio">Wikidata no tiene el reparto de esta película.</p>`}
      <p class="dim pgr-nada" hidden>Nadie coincide con esa búsqueda.</p>
    </section>
    ${filasEquipo.length ? `<section><div class="sub">Equipo técnico</div><dl class="pgr-eq">${filasEquipo.map(([l, h]) => `<div><dt>${esc(l)}</dt><dd>${h}</dd></div>`).join("")}</dl></section>` : ""}
    ${empresas.length ? `<section><div class="sub">Empresas</div><dl class="pgr-eq">${empresas.map(([l, L]) => `<div><dt>${l}</dt><dd>${L.map((q) => (etiqueta(refs[q]) ? `<span><a href="#/compania?q=${q}">${esc(etiqueta(refs[q]))}</a></span>` : "")).filter(Boolean).join("")}</dd></div>`).join("")}</dl></section>` : ""}
  </div>`;
  const q = $("#pgrQ", box), solo = $("#pgrTuyas", box);
  const filtrar = () => { const t = norm(q.value || ""); let n = 0;
    for (const a of box.querySelectorAll(".pgr-a")) { const ok = (!t || a.dataset.f.includes(t)) && (!solo || !solo.checked || a.hasAttribute("data-tuya")); a.hidden = !ok; n += ok; }
    $(".pgr-nada", box).hidden = n > 0; };
  if (q) q.oninput = filtrar;
  if (solo) solo.onchange = filtrar;
  if (typeof mejorarFotos === "function") mejorarFotos(box);
  // sin retrato de IMDb: la foto de Wikimedia
  entidadesWD(R.map((r) => r.q), "claims", "enwiki").then((F) => {
    for (const el of box.querySelectorAll(".pe-foto[data-pq]:not([data-foto-ok])")) { const f = valores(F[el.dataset.pq], "P18")[0]; if (f && !el.querySelector("img")) el.innerHTML = `<img src="${fotoCommons(f, 300)}" alt="" loading="lazy" referrerpolicy="no-referrer">`; }
  });
}

// ---------------------------------------------------------------- Compañías y España (ICAA)
// la ficha del ICAA (solo en Filora del PC: server.py /api/icaa → tools/icaa.py); en la web, lo guardado en tu colección
function icaaPeli(C) {
  const guardado = C.mia && C.mia.espana && C.mia.espana.id ? { resumen: C.mia.espana } : null;
  if (STATIC || C.futura) return Promise.resolve(guardado);
  const orig = ((valores(C.e, "P1476")[0]) || {}).text || C.peli.tituloOriginal || "";
  const u = new URLSearchParams({ t: C.B.titulo || C.peli.titulo || "", o: orig, a: C.peli.anio || "", d: splitDir(C.peli.director || "")[0] || "" });
  if (C.mia && C.mia.espana && C.mia.espana.id) u.set("id", C.mia.espana.id);
  return fetch(`${API}/api/icaa?${u}`).then((r) => (r.ok ? r.json() : null)).then((d) => (d && d.id ? d : guardado)).catch(() => guardado);
}
const cifraEs = (v) => (v == null ? "" : fmtInt(Math.round(v)));
const eurosPg = (v) => (v == null ? "" : v >= 1e6 ? `${(v / 1e6).toLocaleString("es-ES", { maximumFractionDigits: 2 })} M€` : `${fmtInt(Math.round(v))} €`);
// enlace a la página de una compañía del ICAA (por su nombre: se busca en Wikidata al abrirla)
const empIcaa = (x) => `<a href="#/compania?n=${encodeURIComponent(x.n)}">${esc(x.n)}</a>`;
function empresasPg(C, R, I) {
  const e = C.e, L = (p) => idsDe(e, p).filter((q) => etiqueta(R[q])).map((q) => `<a href="#/compania?q=${q}">${esc(etiqueta(R[q]))}</a>`);
  const prod = L("P272"), dist = L("P750");
  const r = I && I.resumen, distEs = I && I.distribuidoras ? I.distribuidoras.filter((x) => x.rol === "España").map(empIcaa) : r && r.dist ? r.dist.map((n) => empIcaa({ n })) : [];
  const esp = I ? (I.espectadores ?? (r && r.esp)) : null;
  const filas = [prod.length && ["Producción", prod.join(" · ")], dist.length && ["Distribución", dist.slice(0, 6).join(" · ") + (dist.length > 6 ? ` <span class="dim">y ${dist.length - 6} más</span>` : "")],
    distEs.length && ["En España", `${distEs.join(" · ")}${esp ? ` <span class="dim">· ${cifraEs(esp)} espectadores</span>` : ""}`]].filter(Boolean);
  return filas.length ? `<section id="pgEmp" class="pg-emp"><div class="sub">Compañías</div><dl class="pgc-dl">${filas.map(([k, h]) => `<div><dt>${k}</dt><dd>${h}</dd></div>`).join("")}</dl></section>` : `<div id="pgEmp"></div>`;
}
// «En España» en la pestaña Taquilla: distribuidora, estreno, espectadores, recaudación, productoras con su %, ayudas y rodaje
function espanaPgHTML(C, I) {
  if (!I) return "";
  const r = I.resumen;
  if (r) return `<section class="pges"><div class="sub">En España · ICAA</div><div class="pgq-cifras">${r.esp ? `<div class="pgq-c"><small>Espectadores</small><b>${cifraEs(r.esp)}</b></div>` : ""}${r.rec ? `<div class="pgq-c"><small>Recaudación</small><b>${eurosPg(r.rec)}</b></div>` : ""}</div>
    ${r.dist && r.dist.length ? `<p class="pges-l">Distribuida por ${r.dist.map((n) => empIcaa({ n })).join(" · ")}${r.estreno ? `, estreno el ${fechaPg(r.estreno)}` : ""}.</p>` : ""}</section>`;
  const distEs = (I.distribuidoras || []).filter((x) => x.rol === "España"), ventas = (I.distribuidoras || []).filter((x) => x.rol !== "España");
  const conPct = (I.productoras || []).length;
  const ayudas = (I.ayudas || []).filter((x) => x.importe), totAy = ayudas.reduce((t, x) => t + x.importe, 0);
  const rod = I.rodaje;
  // jornadas de rodaje (la suma de los días de cada lugar) o, si no las da, los días de calendario
  const jornadas = rod ? rod.lugares.reduce((t, x) => t + (x.dias || 0), 0) : 0;
  const dias = jornadas || (rod && rod.inicio && rod.fin ? Math.round((new Date(rod.fin) - new Date(rod.inicio)) / 864e5) + 1 : null);
  const medio = I.espectadores && I.recaudacion ? I.recaudacion / I.espectadores : null;
  return `<section class="pges"><div class="sub">En España · catálogo del ICAA</div>
    <div class="pgq-cifras">
      ${I.espectadores ? `<div class="pgq-c"><small>Espectadores</small><b>${cifraEs(I.espectadores)}</b>${medio ? `<span>a ${medio.toLocaleString("es-ES", { maximumFractionDigits: 2, minimumFractionDigits: 2 })} € la entrada de media</span>` : ""}</div>` : ""}
      ${I.recaudacion ? `<div class="pgq-c"><small>Recaudación</small><b>${eurosPg(I.recaudacion)}</b>${I.estreno ? `<span>desde el ${fechaPg(I.estreno)}</span>` : ""}</div>` : ""}
      ${distEs.length ? `<div class="pgq-c"><small>Distribuidora</small><b class="pges-n">${distEs.map(empIcaa).join(" · ")}</b></div>` : ""}
      ${totAy ? `<div class="pgq-c"><small>Ayudas públicas</small><b>${eurosPg(totAy)}</b><span>${ayudas.length === 1 ? esc(ayudas[0].n) : `${ayudas.length} ayudas`}</span></div>` : ""}
      ${dias ? `<div class="pgq-c"><small>Rodaje</small><b>${dias} ${jornadas ? "jornadas" : "días"}</b>${rod.inicio && rod.fin ? `<span>del ${fechaPg(rod.inicio)} al ${fechaPg(rod.fin)}</span>` : ""}</div>` : ""}
    </div>
    <dl class="pgc-dl pgq-dl">
      ${conPct ? `<div><dt>Producción</dt><dd>${I.productoras.map((x) => `${empIcaa(x)}${x.pct != null ? ` <span class="dim">${String(x.pct).replace(".", ",")} %</span>` : ""}${x.pais && !/^spain|espa/i.test(x.pais) ? ` <span class="dim">(${esc(paisEs(x.pais))})</span>` : ""}`).join(" · ")}</dd></div>` : ""}
      ${(I.paises || []).length > 1 ? `<div><dt>Coproducción</dt><dd>${I.paises.map((x) => `${esc(paisEs(x.p))} ${String(x.pct).replace(".", ",")} %`).join(" · ")}</dd></div>` : ""}
      ${ventas.length ? `<div><dt>Ventas internacionales</dt><dd>${ventas.map(empIcaa).join(" · ")}</dd></div>` : ""}
      ${ayudas.length > 1 ? `<div><dt>Ayudas</dt><dd>${ayudas.map((x) => `${esc(x.n)} <span class="dim">${eurosPg(x.importe)}</span>`).join("<br>")}</dd></div>` : ""}
      ${rod && rod.lugares.length ? `<div><dt>Se rodó en</dt><dd>${rod.lugares.map((x) => `${esc(x.l)}${x.dias ? ` <span class="dim">${x.dias} días</span>` : ""}`).join(" · ")}</dd></div>` : ""}
    </dl>
    <p class="pgc-fuente dim"><a href="${esc(I.url)}" target="_blank" rel="noopener">Ficha del ICAA</a> (Ministerio de Cultura): espectadores y recaudación en los cines de España.</p></section>`;
}

// ---------------------------------------------------------------- Taquilla (Box Office Mojo, todo)
let PAISES_ES = null;
function paisEs(n) {
  const alias = { domestic: "EE. UU. y Canadá", "russia/cis": "Rusia y CEI", "czech republic": "Chequia", turkey: "Turquía", "hong kong": "Hong Kong", "serbia and montenegro": "Serbia y Montenegro", "united arab emirates": "Emiratos Árabes Unidos", "south korea": "Corea del Sur", "bolivia": "Bolivia", "venezuela": "Venezuela", "taiwan": "Taiwán", "vietnam": "Vietnam", "east africa": "África Oriental", "west africa": "África Occidental", "middle east": "Oriente Medio", "central america": "Centroamérica", "rest of latin america": "Resto de Latinoamérica" };
  if (!PAISES_ES) {
    PAISES_ES = new Map();
    try {
      const en = new Intl.DisplayNames(["en"], { type: "region" }), es = new Intl.DisplayNames(["es"], { type: "region" });
      for (let a = 65; a < 91; a++) for (let b = 65; b < 91; b++) { const c = String.fromCharCode(a, b); try { const x = en.of(c); if (x && x !== c) PAISES_ES.set(x.toLowerCase(), es.of(c)); } catch (er) { /* */ } }
    } catch (er) { /* sin Intl */ }
  }
  const k = String(n || "").toLowerCase();
  return alias[k] || PAISES_ES.get(k) || n;
}
const REGION_ES = { domestic: "Norteamérica", emea: "Europa, Oriente Medio y África", apac: "Asia-Pacífico", latam: "Latinoamérica", china: "China" };
const MES_EN = { Jan: "ene", Feb: "feb", Mar: "mar", Apr: "abr", May: "may", Jun: "jun", Jul: "jul", Aug: "ago", Sep: "sept", Oct: "oct", Nov: "nov", Dec: "dic" };
const findePg = (t) => { const m = /^([A-Z][a-z]{2}) (\d+)-(?:([A-Z][a-z]{2}) )?(\d+)$/.exec(t || ""); return m ? `${m[2]}${m[3] ? ` ${MES_EN[m[1]]}` : ""}-${m[4]} ${MES_EN[m[3] || m[1]]}` : esc(t || ""); };
const fechaPg = (iso) => (iso ? `${fechaLarga(iso)} ${iso.slice(0, 4)}` : "");
const pctTxt = (x) => `${(Math.round(x * 10) / 10).toLocaleString("es-ES")} %`;
const lanzEs = (n) => { const y = (/(\d{4})/.exec(n) || [])[1]; return /^original release$/i.test(n) ? "Estreno original" : /re-?release/i.test(n) ? `Reestreno${y ? ` de ${y}` : ""}` : n; };
// veredicto: los cines se quedan cerca de la mitad y la promoción cuesta casi tanto como el rodaje (≈ 2,5 veces para no perder)
function veredictoTaq(x) {
  return x >= 5 ? ["Taquillazo", "salida", "Recaudó más de cinco veces lo que costó."] : x >= 2.5 ? ["Rentable", "salida", "Superó el umbral habitual (unas 2,5 veces el presupuesto) a partir del cual una película da beneficios."]
    : x >= 1.5 ? ["Justa", "bombilla", "Recuperó su coste en taquilla, pero con la parte de los cines y la promoción lo normal es que no diera beneficios en cines."]
    : ["Fracaso", "telon", "No llegó ni de lejos a cubrir lo que costó."];
}
// tablas largas: se ven las primeras (tope) y un botón enseña el resto (las filas de España no se esconden)
const tablaPg = (cab, filas0, tope = 12, cls = "") => { const filas = filas0.map((f, i) => (i < tope ? f : f.replace(/^<tr(?: class="([^"]*)")?/, (m, c) => `<tr class="${c || ""} oc"`)));
  return `<div class="pgt-env"><table class="pgt ${cls} ${filas.length > tope ? "pg-recogida" : ""}"><thead><tr>${cab.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>${filas.join("")}</tbody></table>${filas.length > tope ? `<button class="btn btn-sm btn-ghost" data-pgmas="1">Ver las ${filas.length}</button>` : ""}</div>` };

async function taquillaPg(C, box) {
  const [t0, I] = await Promise.all([C.taqP || Promise.resolve({}), C.icaaP || Promise.resolve(null)]);
  const t = t0 || {}, es = espanaPgHTML(C, I);
  if (!C.vivo()) return;
  // Wikidata como respaldo (presupuesto y recaudación en dólares)
  const usd = (p) => { const x = valores(C.e, p).find((y) => /Q4917$/.test(y.unit || "")); return x ? Math.abs(+x.amount) : null; };
  const pre = t.presupuesto || usd("P2130"), tot = t.mundial || usd("P2142");
  if (!tot && !pre) { box.innerHTML = `${es}<div class="empty"><div class="h2">Sin datos de taquilla${es ? " en Box Office Mojo" : ""}</div>Box Office Mojo no tiene esta película${C.ids.imdb ? "" : " (falta su id de IMDb)"}.</div>`; return; }
  const dom = t.domestica || 0, int = t.internacional || Math.max(0, (tot || 0) - dom), x = pre && tot ? tot / pre : null;
  const ver = x ? veredictoTaq(x) : null;
  const cifra = (l, v, pie = "", cls = "") => (v ? `<div class="pgq-c ${cls}"><small>${l}</small><b>${v}</b>${pie ? `<span>${pie}</span>` : ""}</div>` : "");
  // tu colección: dónde quedaría entre las que has visto
  const conTaq = S.db.peliculas.filter((y) => (y.taquilla || {}).mundial && (!C.mia || y.id !== C.mia.id)).map((y) => y.taquilla.mundial);
  const puesto = tot ? conTaq.filter((y) => y > tot).length + 1 : 0;
  const dias = t.enCartel && t.enCartel[0] && t.enCartel[1] ? Math.round((new Date(t.enCartel[1]) - new Date(t.enCartel[0])) / 864e5) : null;
  const S2 = t.semanas || [], P = t.paises || [], M = (t.mercados || []).slice().sort((a, b) => (a.fecha || "").localeCompare(b.fecha || "")), Lz = t.lanzamientos || [];
  const esp = P.find((y) => /^spain$/i.test(y.p));
  const maxP = Math.max(1, ...P.map((y) => y.total || 0));
  const regiones = [...P.reduce((m, y) => m.set(y.region, (m.get(y.region) || 0) + (y.total || 0)), new Map())].filter(([r]) => !/domestic/i.test(r)).sort((a, b) => b[1] - a[1]);
  box.innerHTML = `<div class="pgq">${es}
    <section class="pgq-top">
      <div class="pgq-total"><small>Recaudación mundial</small><b>${tot ? money(tot) : "—"}</b>${ver ? `<span class="pgq-ver pgq-${ver[1]}">${ver[0]}</span>` : ""}</div>
      <div class="pgq-cifras">
        ${cifra("Presupuesto", pre && money(pre), x ? `recaudó ${fmt1(x)} veces lo que costó` : "")}
        ${cifra("Nacional", dom && money(dom), tot ? `EE. UU. y Canadá · ${pctTxt((100 * dom) / tot)}` : "EE. UU. y Canadá")}
        ${cifra("Internacional", int && money(int), tot ? `resto del mundo · ${pctTxt((100 * int) / tot)}` : "")}
        ${cifra("Estreno en EE. UU.", t.apertura && money(t.apertura), dom && t.apertura ? `primer fin de semana · ${pctTxt((100 * t.apertura) / dom)} de lo nacional` : "primer fin de semana")}
        ${cifra("Cines en EE. UU.", t.cinesMax && fmtInt(t.cinesMax), "en su semana más amplia")}
        ${cifra("En cartel en EE. UU.", dias && `${fmtInt(Math.round(dias / 7))} semanas`, t.enCartel ? `del ${fechaPg(t.enCartel[0])} al ${fechaPg(t.enCartel[1])}` : "")}
      </div>
      ${ver ? `<p class="pgq-expl">${ver[2]}${x ? ` Por cada dólar invertido recaudó ${fmt2(x)}.` : ""}</p>` : ""}
      ${tot && dom ? `<div class="tq-reparto pgq-barra" title="Nacional ${pctTxt((100 * dom) / tot)} · Internacional ${pctTxt((100 * int) / tot)}"><i class="d" style="width:${((100 * dom) / tot).toFixed(1)}%"></i><i class="n"></i></div><div class="pgq-ley"><span><i class="d"></i>Nacional</span><span><i class="n"></i>Internacional</span></div>` : ""}
      <dl class="pgc-dl pgq-dl">
        ${t.distribuidora ? `<div><dt>Distribuidora en EE. UU.</dt><dd>${esc(t.distribuidora)}</dd></div>` : ""}
        ${t.mpa ? `<div><dt>Calificación MPA</dt><dd>${esc(t.mpa)}</dd></div>` : ""}
        ${t.primerEstreno ? `<div><dt>Primer estreno</dt><dd>${fechaPg(t.primerEstreno)}</dd></div>` : ""}
        ${esp ? `<div><dt>En España</dt><dd>${money(esp.total)}${tot ? ` · ${pctTxt((100 * esp.total) / tot)} del total` : ""}</dd></div>` : ""}
        ${puesto && conTaq.length > 1 ? `<div><dt>En tu colección</dt><dd>${C.mia ? `La ${puesto}.ª más taquillera de las ${conTaq.length + 1} que has visto` : `Sería la ${puesto}.ª más taquillera de las ${conTaq.length} que has visto`}</dd></div>` : ""}
      </dl>
    </section>
    ${S2.length ? `<section><div class="sub">Fin de semana a fin de semana en EE. UU.</div>${graficoFindes(S2)}
      ${tablaPg(["", "Fin de semana", "Puesto", "Recaudación", "Cambio", "Cines", "Media por cine", "Acumulado"], S2.map((s) => `<tr><td class="n">${s.n || ""}</td><td>${findePg(s.f)}</td><td class="n">${s.puesto ? `${s.puesto}.º` : ""}</td><td class="n">${money(s.bruto)}</td><td class="n ${/^-/.test(s.cambio || "") ? "baja" : "sube"}">${s.cambio ? esc(s.cambio.replace(".", ",").replace("%", " %")) : "—"}</td><td class="n">${s.cines ? fmtInt(s.cines) : ""}</td><td class="n">${s.media ? money(s.media) : ""}</td><td class="n">${s.acum ? money(s.acum) : ""}</td></tr>`), 8)}</section>` : ""}
    ${P.length ? `<section class="pgq-paises"><div class="sub">Por países · ${P.length}</div>
      ${regiones.length > 1 ? `<div class="pgq-reg">${regiones.map(([r, v]) => `<span><b>${money(v)}</b>${esc(REGION_ES[r.toLowerCase()] || r)}</span>`).join("")}</div>` : ""}
      ${tablaPg(["País", "Recaudación", ""], P.map((y) => `<tr class="${/^spain$/i.test(y.p) ? "pgq-es" : ""}"><td>${esc(paisEs(y.p))}</td><td class="n">${money(y.total)}</td><td class="pgq-bar"><i style="width:${((100 * y.total) / maxP).toFixed(1)}%"></i></td></tr>`), 15, "pgq-tp")}</section>` : ""}
    ${M.length ? `<section><div class="sub">Estreno por países</div>${tablaPg(["Fecha", "País", "Primer fin de semana", "Total"], M.map((m) => `<tr class="${/^spain$/i.test(m.p) ? "pgq-es" : ""}"><td>${fechaPg(m.fecha)}</td><td>${esc(paisEs(m.p))}</td><td class="n">${m.apertura ? money(m.apertura) : "—"}</td><td class="n">${m.total ? money(m.total) : "—"}</td></tr>`), 12)}</section>` : ""}
    ${Lz.length > 1 ? `<section><div class="sub">Estrenos y reestrenos</div>${tablaPg(["", "Cuándo", "Nacional", "Internacional", "Total"], Lz.map((l) => `<tr><td>${esc(lanzEs(l.n))}</td><td>${esc((l.fechas || "").replace(/\b([A-Z][a-z]{2})\b/g, (m) => MES_EN[m] || m).replace(/-/g, " – "))}</td><td class="n">${l.dom ? money(l.dom) : "—"}</td><td class="n">${l.int ? money(l.int) : "—"}</td><td class="n">${l.total ? money(l.total) : "—"}</td></tr>`), 8)}</section>` : ""}
    ${!S2.length && !P.length && STATIC ? `<p class="dim">El detalle por países y fines de semana solo está en Filora del PC.</p>` : ""}
    <p class="pgc-fuente dim">Datos de <a href="https://www.boxofficemojo.com/title/${esc(C.ids.imdb || "")}/" target="_blank" rel="noopener">Box Office Mojo</a>, en dólares sin ajustar a la inflación.</p>
  </div>`;
}
// recaudación de cada fin de semana (barras) con el acumulado (línea)
function graficoFindes(S2) {
  const L = S2.slice(0, 26), W = 1000, H = 240, pad = 34, bw = (W - pad) / L.length;
  const max = Math.max(...L.map((s) => s.bruto || 0)), maxA = Math.max(...L.map((s) => s.acum || 0)) || 1;
  const y = (v) => H - 24 - ((H - 44) * v) / max, ya = (v) => H - 24 - ((H - 44) * v) / maxA;
  const linea = L.map((s, i) => `${(pad + bw * i + bw / 2).toFixed(1)},${ya(s.acum || 0).toFixed(1)}`).join(" ");
  return `<figure class="pgq-graf"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Recaudación por fin de semana en EE. UU.">
    <text class="eje" x="0" y="16">${money(max)}</text><line class="guia" x1="${pad}" x2="${W}" y1="${y(max)}" y2="${y(max)}"/>
    ${L.map((s, i) => `<g><title>${findePg(s.f)} · ${money(s.bruto)}${s.puesto ? ` · ${s.puesto}.º` : ""}${s.acum ? ` · acumulado ${money(s.acum)}` : ""}</title><rect x="${(pad + bw * i + bw * 0.14).toFixed(1)}" y="${y(s.bruto || 0).toFixed(1)}" width="${(bw * 0.72).toFixed(1)}" height="${Math.max(1, H - 24 - y(s.bruto || 0)).toFixed(1)}" rx="1.5"/>${i % Math.ceil(L.length / 13) === 0 ? `<text class="eje" x="${(pad + bw * i + bw / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle">${s.n || i + 1}</text>` : ""}</g>`).join("")}
    <polyline class="acum" points="${linea}"/>
  </svg><figcaption><span><i class="b"></i>Recaudación del fin de semana</span><span><i class="l"></i>Acumulado (hasta ${money(maxA)})</span><span class="dim">Número de fin de semana desde el estreno</span></figcaption></figure>`;
}

// ---------------------------------------------------------------- Premios (todos, con quién y contra quién)
async function premiosDetalle(q) {
  if (!/^Q\d+$/.test(q || "")) return [];
  const hit = cacheLeer("premiosd2." + q, 30);
  if (hit) return hit;
  const filas = await sparqlWD(`SELECT ?premio ?premioLabel ?fecha ?tipo ?quien ?quienLabel ?cert ?certLabel WHERE {
    { wd:${q} p:P166 ?s . ?s ps:P166 ?premio . BIND("g" AS ?tipo) OPTIONAL { ?s pq:P1346 ?quien } }
    UNION { wd:${q} p:P1411 ?s . ?s ps:P1411 ?premio . BIND("n" AS ?tipo) OPTIONAL { ?s pq:P2453 ?quien } }
    OPTIONAL { ?s pq:P585 ?fecha } OPTIONAL { ?premio wdt:P361 ?cert }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en,mul". } }`);
  const M = new Map();
  for (const b of filas) {
    const n = b.premioLabel.value;
    if (/^Q\d+$/.test(n) || clasePremio(n) === "basura") continue; // Razzie, MTV, Kids' Choice…: fuera
    const c = b.premio.value.split("/").pop(), a = b.fecha ? +b.fecha.value.slice(0, 4) : null, k = `${c}|${a}`;
    const x = M.get(k) || { c, n, a, g: false, quien: [], cert: "" };
    if (b.tipo.value === "g") x.g = true;
    const qq = b.quien && b.quien.value.split("/").pop();
    if (qq && qq !== q && b.quienLabel && !/^Q\d+$/.test(b.quienLabel.value) && !x.quien.some((y) => y.q === qq)) x.quien.push({ q: qq, n: b.quienLabel.value });
    if (!x.cert && b.certLabel && !/^Q\d+$/.test(b.certLabel.value)) x.cert = b.certLabel.value;
    x.f = clasePremio(n); // su certamen (FAMILIAS o PRESTIGIO) o "menor" (se enseña al final y no suma)
    M.set(k, x);
  }
  const L = [...M.values()];
  cacheGuardar("premiosd2." + q, L);
  return L;
}
// de los certámenes con historia en Filora (data/premios): cada candidatura con su categoría y la que ganó
async function premiosLocalesPeli(C, fams) {
  const out = [];
  await Promise.all(fams.map(async (f) => {
    let D;
    try { D = await cargarPremio(f); } catch (er) { return; }
    const cat = Object.fromEntries(D.categorias.map((c, i) => [c.id, { ...c, i }]));
    const esta = (x) => x && (x.q === C.q || (C.ids.imdb && x.i === C.ids.imdb));
    for (const [a, cats] of Object.entries(D.ediciones)) for (const [cid, L] of Object.entries(cats)) {
      const c = cat[cid]; if (!c) continue;
      const mias = L.filter((x) => esta(x) || esta(x.o) || (x.o && x.o.q === C.q));
      if (!mias.length) continue;
      const gan = L.filter((x) => x.g && !mias.includes(x));
      out.push({ f, a: +a, c: cid, n: c.n, orden: c.i, persona: c.persona, g: mias.some((x) => x.g), quien: c.persona ? mias.map((x) => ({ q: x.q, n: x.n })) : [],
        gana: gan.map((x) => (c.persona && x.o ? `${x.n} (${x.o.t})` : x.n)), local: 1 });
    }
  }));
  return out;
}
async function premiosPg(C, box) {
  const W = await C.premP;
  if (!C.vivo()) return;
  const conHistoria = new Set(PREMIOS_ORDEN.map(([id]) => id));
  box.innerHTML = `<div class="cargando"><span class="bobina"></span>Buscando en la historia de ${PREMIOS_ORDEN.length} certámenes…</div>`;
  const fams = PREMIOS_ORDEN.map(([id]) => id).filter((f) => f !== "emmy" || W.some((x) => x.f === "emmy"));
  const loc = await premiosLocalesPeli(C, fams);
  if (!C.vivo()) return;
  const cubiertas = new Set(loc.map((x) => x.f)), ya = new Set(loc.map((x) => `${x.c}|${x.a}`));
  const L = [...loc, ...W.filter((x) => !cubiertas.has(x.f) || !ya.has(`${x.c}|${x.a}`))];
  const S = L.filter((x) => x.f !== "menor"); // los que suman
  const nT = $("#pgN-premios"); if (nT) { const g = S.filter((x) => x.g).length; nT.textContent = S.length ? (g ? `${g} / ${S.length}` : String(S.length)) : ""; }
  if (!L.length) { box.innerHTML = `<div class="empty"><div class="h2">Sin premios registrados</div>Wikidata no recoge premios ni candidaturas de esta película.</div>`; return; }
  // agrupar por certamen
  const nomFam = { ...NOMBRE_PREMIO, ...Object.fromEntries(PREMIOS_ORDEN) };
  const G = new Map();
  for (const x of L) { const menor = !x.f || x.f === "menor", k = menor ? "m:" + norm(x.cert || "otros") : x.f;
    const g = G.get(k) || { f: menor ? null : x.f, menor, nombre: menor ? x.cert || "Otros premios" : nomFam[x.f], L: [] }; g.L.push(x); G.set(k, g); }
  const grupos = [...G.values()].map((g) => ({ ...g, g: g.L.filter((x) => x.g).length })).sort((a, b) => a.menor - b.menor || (a.nombre === "Otros premios") - (b.nombre === "Otros premios") || b.g - a.g || b.L.length - a.L.length);
  const tg = S.filter((x) => x.g).length, nCert = grupos.filter((g) => !g.menor).length;
  const fila = (g, x) => {
    const txt = esc(x.f || x.cert ? corto(x.n) : x.n), anio = x.a ? `&a=${x.a}` : "";
    const cat = x.f && conHistoria.has(x.f) ? `<a href="#/premios?p=${x.f}&c=${x.c}${anio}">${esc(corto(x.n))}</a>` : /^Q\d+$/.test(x.c || "") ? `<a href="#/premios?p=${x.c}${anio}" title="Historia de este premio">${txt}</a>` : txt;
    const quien = x.quien.map((p) => `<a href="#/persona?q=${p.q}">${esc(p.n)}</a>`).join(", ");
    return `<tr class="${x.g ? "gana" : ""}"><td class="pgp-a">${x.a || ""}</td><td class="pgp-res">${x.g ? "Ganó" : "Candidata"}</td><td class="pgp-cat">${cat}${quien ? `<small>${quien}</small>` : ""}</td>
      <td class="pgp-vs">${x.g ? "" : x.gana && x.gana.length ? `<small>Se lo llevó</small>${esc(x.gana.join(" · "))}` : ""}</td></tr>`;
  };
  box.innerHTML = `<div class="pgp">
    <div class="pgp-resumen"><div><b>${fmtInt(tg)}</b><span>${tg === 1 ? "premio" : "premios"}</span></div><div><b>${fmtInt(S.length)}</b><span>${S.length === 1 ? "candidatura" : "candidaturas"}</span></div><div><b>${fmtInt(nCert)}</b><span>${nCert === 1 ? "certamen" : "certámenes"}</span></div></div>
    ${grupos.map((g) => { const R = g.L.slice().sort((a, b) => (a.a || 0) - (b.a || 0) || b.g - a.g || (a.orden ?? 99) - (b.orden ?? 99));
      const anios = [...new Set(R.map((x) => x.a).filter(Boolean))];
      const ant = g.menor && !grupos[grupos.indexOf(g) - 1]?.menor ? `<h3 class="pgp-menores">Otros premios <small>no suman: festivales pequeños, asociaciones de críticos de cada ciudad, premios del público o de revistas</small></h3>` : "";
      return `${ant}<section class="pgp-cert ${g.g ? "con" : ""} ${g.menor ? "menor" : ""}">
        <header><span class="pi">${g.f ? estatuilla(FAMILIAS.some(([k]) => k === g.f) ? g.f : "laurel") : iconoPremio("laurel")}</span><div><h3>${esc(g.nombre)}</h3><small>${anios.join(", ")}</small></div>
          <b class="pgp-score">${g.g ? `${g.g} de ${g.L.length}` : plural(g.L.length, "candidatura", "candidaturas")}</b></header>
        <table class="pgt pgp-t"><tbody>${R.map((x) => fila(g, x)).join("")}</tbody></table></section>`; }).join("")}
    <p class="pgc-fuente dim">Candidaturas de Wikidata (sin premios de broma ni de fans, como los Razzie o los MTV); en los ${PREMIOS_ORDEN.length} certámenes con historia en Filora, también quién ganó cada categoría.</p>
  </div>`;
}

// ---------------------------------------------------------------- Notas y crítica
async function notasPg(C, box) {
  const peli = { ...C.peli, nota: C.mia ? C.mia.nota : null };
  const n = (C.futura ? {} : await notasAlDia(peli).catch(() => notasYa(peli))) || {};
  if (!C.vivo()) return;
  const L = Object.fromEntries(extLinks(peli).map((l) => [l.n, l]));
  const web = (nombre, nota, escala, votosN, extra = "") => { const l = L[nombre];
    return `<a class="pgn-web ${nota == null ? "sin" : ""}" href="${esc(l.u)}" target="_blank" rel="noopener" data-tip="${esc(tipNota(nombre, n))}">${logoWeb(l.l, l.c)}<span class="pgn-n">${nombre}</span>
      ${nota == null ? `<b>—</b><small>Sin nota todavía</small>` : `<b>${nota}<small>/${escala}</small></b>${votosN ? `<small>${votos(votosN)}</small>` : ""}${extra}`}</a>`; };
  // crítica profesional de FilmAffinity (las de cartelera y estrenos la traen)
  const fa = String(C.ids.filmaffinity || "");
  const ce = fa ? [...((S.cart && typeof carteleraIdx === "function") ? carteleraIdx().values() : []), ...((S.est && S.est.estrenos) || [])].find((x) => String(x.fa) === fa) : null;
  const crit = ce && Array.isArray(ce.faCrit) ? ce.faCrit : null;
  const m = mediaWebs(n);
  // dónde queda frente a lo que has visto
  const tuyas = S.db.peliculas.filter((p) => !C.mia || p.id !== C.mia.id).map((p) => mediaWebs(nDePeli(p))).filter(Boolean).map((x) => x.x);
  const pctl = m && tuyas.length >= 10 && !C.peli.serie ? Math.round((100 * tuyas.filter((x) => x < m.v).length) / tuyas.length) : null;
  let pred = null;
  if (!C.mia && !C.peli.serie && S.db.peliculas.length) { const p2 = { ...C.peli }; if (n.imdb) p2.imdbNota = [n.imdb.v, n.imdb.n]; pred = predict(p2); }
  const sc = n.sc || {};
  box.innerHTML = `<div class="pgn">
    <section><div class="sub">${C.peli.serie ? "Las webs" : "Las seis webs"}</div><div class="pgn-webs">
      ${web("FilmAffinity", n.fa ? fmt1(n.fa.v) : null, 10, n.fa && n.fa.n)}
      ${web("IMDb", n.imdb ? fmt1(n.imdb.v) : null, 10, n.imdb && n.imdb.n)}
      ${C.peli.serie ? "" : web("Letterboxd", n.lb ? fmt2(n.lb.v) : null, 5, n.lb && n.lb.n)}
      ${web("SensaCine", sc.prensa != null || sc.usuarios != null ? fmt1(sc.prensa ?? sc.usuarios) : null, 5, null, sc.prensa != null ? `<small>Prensa${sc.usuarios != null ? ` · usuarios ${fmt1(sc.usuarios)}` : ""}</small>` : sc.usuarios != null ? "<small>Usuarios</small>" : "")}
      ${web("Metacritic", n.mc && n.mc.v != null ? String(n.mc.v) : null, 100, null, n.mc && n.mc.n ? `<small>${n.mc.n} críticas de EE. UU.</small>` : "")}
      ${web("TMDb", tmVale(n.tm) ? fmt1(n.tm.v) : null, 10, tmVale(n.tm) && n.tm.n, !tmVale(n.tm) && n.sinTmdb ? "<small>Falta la clave gratuita (Ajustes)</small>" : "")}
    </div></section>
    <div class="pgn-dos">
      <section class="pgn-media"><div class="sub">Nota de las webs</div>${m ? `<div class="pgn-big">${scoreBadge(m.v, "lg")}<p>Media sobre 10 de ${plural(m.n, "web", "webs")} (Letterboxd y SensaCine puntúan sobre 5 y Metacritic sobre 100: se pasan a 10).${pctl != null ? ` <b>Mejor valorada que el ${pctl} % de las películas que has visto.</b>` : ""}</p></div>` : `<p class="dim">${C.futura ? "Aún no se ha estrenado." : "Ninguna web tiene nota todavía."}</p>`}
        ${crit && crit.some(Boolean) ? `<div class="pgn-crit"><div class="sub">Crítica profesional en FilmAffinity</div><div class="pgn-critbar">${[["pos", crit[0], "positivas"], ["neu", crit[1], "neutras"], ["neg", crit[2], "negativas"]].map(([c, v]) => (v ? `<i class="${c}" style="flex:${v}"></i>` : "")).join("")}</div><small>${crit[0] || 0} positivas · ${crit[1] || 0} neutras · ${crit[2] || 0} negativas</small></div>` : ""}
      </section>
      <section class="pgn-tu">${C.mia ? `<div class="sub">Tú y las webs</div><div class="pgn-big">${scoreBadge(C.mia.nota, "lg")}<p>Le pusiste un <b>${fmt1(C.mia.nota)}</b>${m ? `: ${Math.abs(C.mia.nota - m.v) < 0.3 ? "casi lo mismo que las webs" : `${fmt1(Math.abs(C.mia.nota - m.v))} ${C.mia.nota > m.v ? "más" : "menos"} que las webs`}. Nota final <span data-tip="${esc(desgloseFinal(miaDe(C.mia) || C.mia))}">${fmt1(notaFinal(miaDe(C.mia) || C.mia))}</span> (${(typeof prefs === "function" && prefs().pesoTu != null ? prefs().pesoTu : 50)} % tuya, el resto de las webs).` : "."}</p></div>${C.mia.resena ? `<blockquote class="review">${esc(C.mia.resena)}</blockquote>` : ""}`
        : pred ? `<div class="sub">¿Te gustará?</div><div class="pgn-big">${matchTag(pred.pct, pred.critica)}<p><b class="nivel-txt nivel-${pred.nivel.cls}">${pred.nivel.txt}</b><br>Para ti ${Math.round(pred.pctTu)} %${pred.pctCritica != null ? ` · crítica y premios ${Math.round(pred.pctCritica)} %` : ""}. Calculo que le pondrías un <b>${fmt1(Math.round(pred.nota * 10) / 10)}</b>.</p></div>
          ${pred.why.length ? `<ul class="pgn-why">${pred.why.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}<a class="dim pgn-como" href="#/recomendaciones">Cómo se calcula, en «Para ti»</a>` : ""}</section>
    </div>
  </div>`;
}

// ---------------------------------------------------------------- Datos
async function datosPg(C, box) {
  const e = C.e, R = await C.etqP;
  if (!C.vivo()) return;
  const nom = (q) => esc(etiqueta(R[q]) || ""), lista = (p, sep = " · ") => idsDe(e, p).map(nom).filter(Boolean).join(sep);
  const peli = (p) => idsDe(e, p).map((q) => (nom(q) ? `<a href="#/pelicula?q=${q}">${nom(q)}</a>` : "")).filter(Boolean).join(" · ");
  const listaEmp = (p) => idsDe(e, p).map((q) => (nom(q) ? `<a href="#/compania?q=${q}">${nom(q)}</a>` : "")).filter(Boolean).join(" · ");
  const usd = (p) => { const x = valores(e, p).find((y) => /Q4917$/.test(y.unit || "")); return x ? money(Math.abs(+x.amount)) : ""; };
  // estrenos por país (P577 con P291)
  const estrenos = claimsDe(e, "P577").map((c) => ({ f: (/^\+(\d{4}-\d\d-\d\d)/.exec(c.mainsnak.datavalue.value.time || "") || [])[1], p: qid((qual(c, "P291") || {}).value) }))
    .filter((x) => x.f && !x.f.endsWith("-00")).sort((a, b) => a.f.localeCompare(b.f));
  const vistos = new Set();
  const est = estrenos.filter((x) => { const k = `${x.f}|${x.p}`; if (vistos.has(k)) return false; vistos.add(k); return true; })
    .map((x) => `<span class="${x.p && /^espa/i.test(etiqueta(R[x.p]) || "") ? "pgd-es" : ""}"><b>${fechaPg(x.f)}</b>${x.p && nom(x.p) ? ` ${nom(x.p)}` : ""}</span>`);
  const dur = C.peli.duracion ? `${C.peli.duracion} min (${Math.floor(C.peli.duracion / 60)} h ${String(C.peli.duracion % 60).padStart(2, "0")} min)` : "";
  const l = e.labels || {}, sl = e.sitelinks || {};
  const ID = [["Wikidata", C.q, `https://www.wikidata.org/wiki/${C.q}`], ["IMDb", C.ids.imdb, `https://www.imdb.com/es-es/title/${C.ids.imdb}/`],
    ["FilmAffinity", C.ids.filmaffinity, `https://www.filmaffinity.com/es/film${C.ids.filmaffinity}.html`], ["Letterboxd", C.ids.letterboxd, `https://letterboxd.com/film/${C.ids.letterboxd}/`],
    ["SensaCine", C.ids.allocine, `https://www.sensacine.com/peliculas/pelicula-${C.ids.allocine}/`], ["Metacritic", C.ids.metacritic, `https://www.metacritic.com/${C.ids.metacritic}/`], ["TMDb", C.ids.tmdb, `https://www.themoviedb.org/movie/${C.ids.tmdb}`],
    ["Rotten Tomatoes", C.ids.rt, `https://www.rottentomatoes.com/${C.ids.rt}`],
    ["Wikipedia", sl.eswiki && sl.eswiki.title, `https://es.wikipedia.org/wiki/${encodeURIComponent(((sl.eswiki || {}).title || "").replace(/ /g, "_"))}`],
    ["Wikipedia (inglés)", sl.enwiki && sl.enwiki.title, `https://en.wikipedia.org/wiki/${encodeURIComponent(((sl.enwiki || {}).title || "").replace(/ /g, "_"))}`]].filter((x) => x[1]);
  const bloques = [
    ["Títulos", [["En España", esc(C.B.titulo)], ["Original", esc(((valores(e, "P1476")[0]) || {}).text || "")], ["En inglés", (l.en || {}).value && (l.en || {}).value !== etiqueta(e) ? esc(l.en.value) : ""]]],
    ["Estreno", [["Por países", est.length ? `<div class="pgd-est">${est.join("")}</div>` : ""]]],
    ["Producción", [["País", lista("P495")], ["Idioma original", lista("P364")], ["Productoras", listaEmp("P272")], ["Distribuidoras", listaEmp("P750")], ["Presupuesto", usd("P2130")], ["Recaudación", usd("P2142")], ["Se rodó en", lista("P915")]]],
    ["La película", [["Duración", dur], ["Color", lista("P462")], ["Formato de imagen", lista("P2061")], ["Género", esc(C.peli.generos.join(" · "))]]],
    ["La historia", [["Ambientada en", lista("P840")], ["Época", lista("P2408")], ["Temas", lista("P921")], ["Basada en", lista("P144")], ["Saga", idsDe(e, "P179").filter((q) => !/^(lista|list)\b/i.test(etiqueta(R[q]) || "")).map(nom).filter(Boolean).join(" · ")], ["Anterior", peli("P155")], ["Siguiente", peli("P156")]]],
    ["Edad recomendada", [["España (ICAA)", lista("P3306")], ["EE. UU. (MPA)", lista("P1657")], ["Alemania (FSK)", lista("P1981")]]],
  ].map(([t, F]) => [t, F.filter((x) => x[1])]).filter((x) => x[1].length);
  box.innerHTML = `<div class="pgd">
    ${bloques.map(([t, F]) => `<section><div class="sub">${t}</div><dl class="pgc-dl">${F.map(([k, h]) => `<div><dt>${k}</dt><dd>${h}</dd></div>`).join("")}</dl></section>`).join("")}
    <section><div class="sub">En otras webs</div><dl class="pgc-dl">${ID.map(([k, id, u]) => `<div><dt>${k}</dt><dd><a href="${esc(u)}" target="_blank" rel="noopener">${esc(String(id))}</a></dd></div>`).join("")}</dl></section>
  </div>`;
}
