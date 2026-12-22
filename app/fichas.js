// Filora · cómo se ve una película.
//   «Ficha rápida»: la ventana que se abre al tocar una película de TU colección (colecciones.js openFilm).
//   «Página de la película»: la página entera (#/pelicula) para cualquier otra película (recomendaciones,
//   buscador, personas, premios, cartelera y estrenos) y desde el botón «Página completa» de la ficha rápida.
// Las dos se montan con los mismos bloques (B) y se pintan con el diseño «Cartel» (pintaFicha).
// Aquí también «Dónde verla»: tus cines (cartelera), su estreno y las plataformas de España (JustWatch).

// ---------------------------------------------------------------- Dónde verla
const TIPO_PLAT = { suscripcion: "Suscripción", gratis: "Gratis", alquiler: "Alquiler", compra: "Compra" };
const euros = (x) => `${x.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
async function plataformasPeli(p) {
  const g = p.plataformas; // los pendientes la guardan (actualización diaria del PC)
  if (g && Array.isArray(g.l) && reciente(g.t, 2)) return g.l;
  const k = "plat2." + (p.serie ? "s:" : "") + (((p.ids || {}).imdb) || norm(p.titulo) + (p.anio || ""));
  const hit = cacheLeer(k, 1);
  if (hit) return hit;
  const pedir = async (t) => {
    const r = await fetch(`${API_WEB}/api/plataformas?t=${encodeURIComponent(t)}${p.anio ? `&y=${p.anio}` : ""}${p.serie ? "&serie=1" : ""}`, { signal: AbortSignal.timeout(9000) });
    if (!r.ok) throw new Error("JustWatch no responde");
    return r.json();
  };
  let l = await pedir(p.titulo);
  const o = p.tituloOriginal || p.original;
  if (!l.length && o && norm(o) !== norm(p.titulo)) l = await pedir(o);
  cacheGuardar(k, l);
  return l;
}
function enTusCines(p) {
  if (typeof carteleraIdx !== "function" || !S.cart) return null;
  const fa = String((p.ids || {}).filmaffinity || p.fa || "");
  for (const c of carteleraIdx().values()) {
    if ((fa && String(c.fa) === fa) || mismaPeli({ titulo: c.titulo, tituloOriginal: c.original, anio: c.anio }, p.titulo, p.tituloOriginal || p.original, p.anio)) return c;
  }
  return null;
}
function suEstreno(p) {
  const fa = String((p.ids || {}).filmaffinity || p.fa || ""), hoy = todayISO();
  return ((S.est && S.est.estrenos) || []).find((e) => e.fecha >= hoy && ((fa && String(e.fa) === fa) || mismaPeli({ titulo: e.titulo, tituloOriginal: e.original, anio: +e.fecha.slice(0, 4) }, p.titulo, p.tituloOriginal || p.original, p.anio))) || null;
}
// l: undefined = buscando · null = JustWatch no responde · [] = en ninguna plataforma
function dondeVerHTML(p, l, cine, est) {
  const filas = [];
  if (cine) filas.push(`<div class="dv-cine"><div class="dv-t">${icon("ticket")}En tus cines</div>${sesionesHTML(cine, null, 2)}<a class="dv-mas" href="#/cartelera" data-close>Ver toda la cartelera</a></div>`);
  else if (est) filas.push(`<div class="dv-cine dv-est"><div class="dv-t">${icon("calendar")}En cines el ${fechaLarga(est.fecha)}</div><span>${faltaPara(est.fecha)}</span></div>`);
  if (l === undefined) filas.push(`<div class="dim cargando-mini">Buscando en las plataformas de España…</div>`);
  else if (l === null) filas.push(`<p class="dv-nada">No he podido consultar JustWatch ahora mismo.</p>`);
  else if (!l.length) filas.push(`<p class="dv-nada">${cine || est ? "Aún no está en plataformas." : "Ahora mismo no está en ninguna plataforma de España, ni para alquilar."}</p>`);
  else for (const tipo of Object.keys(TIPO_PLAT)) {
    // logotipos en fila (el nombre sale al pasar el ratón) y, en alquiler y compra, el precio debajo
    const L = l.filter((x) => x.tipo === tipo);
    if (!L.length) continue;
    const precios = L.map((x) => x.precio).filter((x) => x != null);
    filas.push(`<div class="dv-fila"><div class="dv-t">${TIPO_PLAT[tipo]}${precios.length ? ` <small>desde ${euros(Math.min(...precios))}</small>` : ""}</div><div class="dv-logos">${L.slice(0, 8).map((x) => `<a class="dv-l" href="${esc(x.url || x.jw || "#")}" target="_blank" rel="noopener" title="Ver en ${esc(x.plataforma)}${x.precio != null ? ` · ${euros(x.precio)}` : ""}">
      ${x.icono ? `<img src="${esc(x.icono)}" alt="${esc(x.plataforma)}" loading="lazy" referrerpolicy="no-referrer">` : `<span class="dv-ini">${esc(x.plataforma.slice(0, 2))}</span>`}${x.precio != null ? `<small>${euros(x.precio).replace(",00", "")}</small>` : ""}</a>`).join("")}</div></div>`);
  }
  return `<div class="sub">Dónde verla</div>${filas.join("")}`;
}
async function cargarDonde(p, idFicha) {
  const box = document.getElementById("fDonde");
  if (!box) return;
  const vivo = () => document.body.contains(box) && (!idFicha || fichaAbierta(idFicha));
  const cine = enTusCines(p), est = cine ? null : suEstreno(p);
  box.innerHTML = dondeVerHTML(p, undefined, cine, est);
  let l;
  try { l = await plataformasPeli(p); } catch (e) { l = null; }
  if (vivo()) box.innerHTML = dondeVerHTML(p, l, cine, est);
}

// ---------------------------------------------------------------- diseño «Cartel» (elegido por el usuario, dic-2026)
// El cartel manda: a la izquierda, grande, con «Dónde verla» debajo; a la derecha el título, los créditos, las notas
// (tuya o tu %, la de las webs y la final) y luego sinopsis, reparto, tráiler, taquilla y premios.
const fdTitulo = (B) => `<h1 class="fd-t">${esc(tit(B))}${B.fav ? ` <span class="fc-fav" title="Favorita">★</span>` : ""}</h1>${B.orig ? `<div class="fd-orig">${esc(B.orig)}</div>` : ""}`;
// «También en» (JustWatch y las webs que no dan nota): pequeño, debajo de «Dónde verla»
const tambienHTML = (B) => (B.enlaces && /<a /.test(B.enlaces) ? `<div class="fd-tambien"><span>También en</span>${B.enlaces}</div>` : "");
const fdResena = (B) => (B.resena ? `<blockquote class="review">${esc(B.resena)}</blockquote>` : "");
// Ficha rápida (dic-2026, petición del usuario: «que TODO quepa sin desplazarse»): tres columnas en el escritorio
// —cartel, dónde verla y tráiler | título, cifras, notas, sinopsis y reparto | taquilla, premios y «Si te gustó esta»—
// y en el móvil una cabecera compacta (cartel pequeño junto al título) con pestañas Resumen · Dónde verla · Reparto · Más.
const MTABS = [["resumen", "Resumen"], ["donde", "Dónde verla"], ["reparto", "Reparto"], ["mas", "Más"]];
const pintaRapida = (B) => `<article class="fd fd-rapida" data-mtab="resumen">
    <div class="fd-top"><span class="fd-tipo">Ficha rápida</span>${B.acciones ? `<span class="fd-acts">${B.acciones}</span>` : ""}</div>
    <div class="fdc-grid fdr-grid">
      <aside class="fdc-izq"><div class="fd-cartel-img">${B.poster}</div><div class="mt" data-mt="donde">${B.donde}${tambienHTML(B)}${B.trailer}</div></aside>
      <div class="fdc-der">
        <div class="fdr-tit">${B.estado ? `<div class="fd-estado">${B.estado}</div>` : ""}${fdTitulo(B)}${B.etiquetas || ""}${B.ficha}${B.cuenta}</div>
        <div class="fdr-cif"><div class="fd-cifras">${B.cifras}</div>${B.porque || ""}${B.puesto || ""}${B.vista ? `<div class="fd-vista">${icon("eye")}${esc(B.vista)}</div>` : ""}</div>
        <nav class="fdr-tabs" role="tablist">${MTABS.map(([k, l]) => `<button type="button" role="tab" data-mtab="${k}"${k === "resumen" ? ' class="on"' : ""}>${k === "mas" && B.serie ? "Episodios y más" : l}</button>`).join("")}</nav>
        <div class="mt" data-mt="resumen">${B.notas || ""}${fdResena(B)}${B.trama}</div>
        <div class="mt" data-mt="reparto">${B.reparto}</div>
      </div>
      <aside class="fdc-lado"><div class="mt" data-mt="mas">${B.taquilla ? `<div class="fd-tq">${B.taquilla}</div>` : ""}${B.extras}${B.similares}</div></aside>
    </div></article>`;
const pintaFicha = (B) => (B.modo === "rapida" ? pintaRapida(B) : `<article class="fd fd-${B.modo}">
    <div class="fd-top"><span class="fd-tipo">${B.modo === "rapida" ? "Ficha rápida" : B.serie ? "Página de la serie" : "Página de la película"}</span>${B.acciones ? `<span class="fd-acts">${B.acciones}</span>` : ""}</div>
    <div class="fdc-grid">
      <aside class="fdc-izq"><div class="fd-cartel-img">${B.poster}</div>${B.donde}${tambienHTML(B)}${B.trailer}</aside>
      <div class="fdc-der">
        ${B.estado ? `<div class="fd-estado">${B.estado}</div>` : ""}${fdTitulo(B)}${B.etiquetas || ""}
        ${B.ficha}${B.cuenta}
        <div class="fd-cifras">${B.cifras}</div>${B.porque || ""}${B.puesto || ""}${B.vista ? `<div class="fd-vista">${icon("eye")}${esc(B.vista)}</div>` : ""}
        ${B.notas || ""}
        ${fdResena(B)}
        ${B.trama}${B.reparto}${B.taquilla + B.extras}
      </div>
    </div>${B.similares}</article>`);

// bloques comunes
const fdCredito = (l, val) => (val ? `<div><dt>${l}</dt><dd>${val}</dd></div>` : "");
const fdDl = (filas) => `<dl class="fd-creditos">${filas.join("")}</dl>`;
const B_EXTRAS = `<div id="fExtras" class="extras-ficha"></div>`; // premios
const B_NOTAS = `<div id="fNotas" class="fd-notas"><div class="dim cargando-mini">Consultando FilmAffinity, IMDb, Letterboxd, SensaCine, Metacritic y TMDb…</div></div>`;
const B_DONDE = `<section id="fDonde" class="fx-sec dv"></section>`;
// la afinidad de una película que no has visto, como cifra de la cabecera
const predCifra = (m) => `${matchTag(m.pct, m.critica)}<span><small class="nivel-txt nivel-${m.nivel.cls}">${m.nivel.txt}</small><b>Para ti</b></span>`; // el porqué va debajo de las cifras (porqueHTML)
// cifras: la nota de las webs (media sobre 10 de FilmAffinity, IMDb, Letterboxd, SensaCine, Metacritic y TMDb) y la nota final
const cifraWebs = (v, n) => (v == null ? "" : `${scoreBadge(v)}<span><small>Nota de las webs</small><b>de ${plural(n, "web", "webs")}</b></span>`);
const cifraFinal = (v) => (v == null ? "" : `${scoreBadge(v)}<span><small>Nota final</small><b>tuya + webs</b></span>`);
// la nota de las webs y la final, con la MISMA fórmula que las carátulas (mediaWebs y notaFinal de app.js)
function pintaNotaWebs(p, n) {
  const m = mediaWebs(n || {});
  const w = document.getElementById("fdWebs");
  if (!w || (p.id && !fichaAbierta(p.id) && document.getElementById("modal") && !document.getElementById("modal").hidden)) return;
  w.innerHTML = m ? cifraWebs(m.v, m.n) : "";
  w.dataset.tip = m ? `Media sobre 10 de ${websDeN(n).map(([k, v]) => `${k} ${fmt1(v)}`).join(" · ")}` : "";
  const f = document.getElementById("fdFinal"), mia = typeof miaDe === "function" ? miaDe(p) : null;
  if (f && mia && mia.nota != null) {
    const fin = notaFinal(mia);
    f.innerHTML = cifraFinal(fin);
    f.dataset.tip = desgloseFinal(mia);
  }
}
// las 6 webs de referencia, siempre: logotipo, nota y votos (sin nota todavía, el enlace a su búsqueda); al pasar el
// ratón, la nota también sobre 10
function notasCompactasHTML(p, n) {
  const L = Object.fromEntries(extLinks(p).map((l) => [l.n, l]));
  const t = (web, nota, escala, pie) => { const l = L[web]; const tip = esc(tipNota(web, n)); return nota == null
    ? `<a class="nw nw-sin" href="${esc(l.u)}" target="_blank" rel="noopener" data-tip="${tip}">${logoWeb(l.l, l.c)}<b>—</b><span>${web === "TMDb" && n.sinTmdb ? "sin clave" : web}</span></a>`
    : `<a class="nw" href="${esc(l.u)}" target="_blank" rel="noopener" data-tip="${tip}">${logoWeb(l.l, l.c)}<b>${nota}</b><small>/${escala}</small>${pie ? `<span>${String(pie).replace(" votos", "")}</span>` : ""}</a>`; };
  return [
    t("FilmAffinity", n.fa ? fmt1(n.fa.v) : null, 10, n.fa && votos(n.fa.n)),
    t("IMDb", n.imdb ? fmt1(n.imdb.v) : null, 10, n.imdb && votos(n.imdb.n)),
    p.serie ? "" : t("Letterboxd", n.lb ? n.lb.v.toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 2 }) : null, 5, n.lb && votos(n.lb.n)), // Letterboxd no tiene series
    t("SensaCine", n.sc && (n.sc.prensa ?? n.sc.usuarios) != null ? fmt1(n.sc.prensa ?? n.sc.usuarios) : null, 5, n.sc && (n.sc.prensa != null ? "prensa" : "usuarios")),
    t("Metacritic", n.mc && n.mc.v != null ? String(n.mc.v) : null, 100, n.mc && n.mc.n ? `${n.mc.n} críticas` : n.mc ? "crítica" : null),
    t("TMDb", tmVale(n.tm) ? fmt1(n.tm.v) : null, 10, tmVale(n.tm) && votos(n.tm.n)),
  ].join("");
}
// Taquillazo: recaudó al menos 5 veces su presupuesto (y más de 50 M$), o más de 1.000 M$
function esTaquillazo(p) {
  const t = (p.taquilla || {}).mundial || 0, b = p.presupuesto || 0;
  return !!t && ((b && t >= 5 * b && t >= 5e7) || t >= 1e9);
}

// ---------------------------------------------------------------- ficha rápida: moverte, plegar, tu nota y parecidas (dic-2026, petición del usuario)
// Pasar a la anterior/siguiente película de la lista desde la que abriste la ficha (‹ ›, flechas del teclado).
// Al tocar una película se guarda la lista de su fila o rejilla (FNAV); las flechas abren la siguiente sin cerrar.
const FNAV = { L: [], i: -1, on: false, t: 0 };
const FNAV_SEL = 'a[href^="#/pelicula?"], a[href^="#/coleccion?ficha="], [data-open]:not([data-open=""])';
function claveNav(el) {
  if (el.dataset.open) return { k: "o:" + el.dataset.open, open: el.dataset.open };
  const h = el.getAttribute("href") || "";
  if (h.startsWith("#/coleccion?ficha=")) { const id = decodeURIComponent(h.split("ficha=")[1].split("&")[0]); return { k: "o:" + id, open: id }; }
  const qs = new URLSearchParams(h.split("?")[1] || ""); qs.delete("pagina"); qs.delete("tab");
  return { k: "h:" + qs.toString(), href: `#/pelicula?${qs.toString()}` };
}
const visibleNav = (x) => (x.checkVisibility ? x.checkVisibility() : x.getClientRects().length > 0);
// el elemento de película más exterior (una carátula con enlaces dentro cuenta una vez)
function exteriorNav(el) { let x = el; for (let p = x.parentElement && x.parentElement.closest(FNAV_SEL); p; p = p.parentElement && p.parentElement.closest(FNAV_SEL)) x = p; return x; }
function listaNav(el) {
  const tope = el.closest("#modal .sheet") || document.getElementById("view") || document.body;
  for (let c = el.parentElement; c && tope.contains(c); c = c.parentElement) {
    const vistos = new Map();
    for (const x of c.querySelectorAll(FNAV_SEL)) {
      if (exteriorNav(x) !== x || !visibleNav(x) || (x.tagName === "BUTTON" && !x.closest(".pcard"))) continue;
      const it = claveNav(x); if (!vistos.has(it.k)) vistos.set(it.k, it);
    }
    if (vistos.size >= 2) { const L = [...vistos.values()], k = claveNav(el).k; return { L, i: L.findIndex((x) => x.k === k) }; }
    if (c === tope) break;
  }
  return null;
}
// se apunta ANTES de que arranque.js abra la ficha (esta escucha se registra antes, en captura)
document.addEventListener("click", (e) => {
  if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.target.closest("[data-fnav]")) return;
  const a = e.target.closest(FNAV_SEL);
  if (!a || (a.tagName === "BUTTON" && !a.closest(".pcard"))) return; // «abrir tu ficha» desde la ficha: sigue la lista
  const b = e.target.closest("button, input, select, label");
  if (b && b !== a && a.contains(b)) return; // un botón dentro de la carátula hace lo suyo
  const el = exteriorNav(a), r = listaNav(el);
  if (r && r.i >= 0) Object.assign(FNAV, r, { on: true, t: Date.now() }); else Object.assign(FNAV, { L: [], i: -1, on: false });
}, true);
function navFichaHTML() {
  if (!FNAV.on || FNAV.L.length < 2 || FNAV.i < 0) return "";
  const n = FNAV.L.length, i = FNAV.i;
  return `<div class="fd-nav" role="navigation" aria-label="Otras películas de la lista">
    <button class="fd-nav-b ant" data-fnav="-1" ${i <= 0 ? "disabled" : ""} title="Anterior (←)" aria-label="Película anterior">‹</button>
    <span class="fd-nav-n">${i + 1} de ${fmtInt(n)}</span>
    <button class="fd-nav-b sig" data-fnav="1" ${i >= n - 1 ? "disabled" : ""} title="Siguiente (→)" aria-label="Película siguiente">›</button></div>`;
}
function navFicha(d) {
  const m = document.getElementById("modal");
  if (!FNAV.on || !m || m.hidden || !m.querySelector(".fd-sheet")) return false;
  const i = FNAV.i + d;
  if (i < 0 || i >= FNAV.L.length) return false;
  FNAV.i = i;
  const it = FNAV.L[i];
  if (it.open && S.db.peliculas.some((p) => p.id === it.open)) openFilm(it.open);
  else if (it.href) abrirRapida(it.href);
  else return false;
  return true;
}
document.addEventListener("click", (e) => { const b = e.target.closest("[data-fnav]"); if (b) { e.preventDefault(); navFicha(+b.dataset.fnav); } });

// Se ajusta solo cuando llegan los datos (MutationObserver): reparto en tira y pestañas del móvil sin contenido ocultas
function ajustarRapida(root) {
  if (root.classList.contains("fd-rapida")) {
    const tabs = root.querySelector(".fdr-tabs");
    if (tabs && !tabs.dataset.on) {
      tabs.dataset.on = "1";
      tabs.onclick = (e) => { const b = e.target.closest("[data-mtab]"); if (!b) return;
        root.dataset.mtab = b.dataset.mtab; for (const x of tabs.children) x.classList.toggle("on", x === b);
        const sh = root.closest(".sheet"); if (sh && sh.scrollTop > tabs.offsetTop) sh.scrollTop = Math.max(0, tabs.offsetTop - 8); };
    }
    for (const b of tabs ? tabs.children : []) {
      const m = root.querySelector(`.mt[data-mt="${b.dataset.mtab}"]`);
      const vacio = !m || (!m.querySelector("img, .pe-pers, .dv-logos, .dv-nada, .tq2, .pr2, .rm, a[href]") && !m.textContent.trim());
      if (b.hidden !== vacio) b.hidden = vacio;
    }
    // sin taquilla, premios ni parecidas (un estreno, por ejemplo), la columna de la derecha sobra: dos columnas y más estrecha
    const lado = root.querySelector(".fdc-lado");
    const sinLado = !lado || (!lado.querySelector("img, .tq2, .pr2, .rm, .ep-res, svg") && !lado.textContent.trim());
    if (root.classList.contains("sin-lado") !== sinLado) root.classList.toggle("sin-lado", sinLado);
    rellenarRapida(root);
  }
  for (const r of root.querySelectorAll(".fx-reparto")) { tiraReparto(r); if (r.dataset.imdb && !r.dataset.pj) completarPersonajes(r, r.dataset.imdb, { serie: r.dataset.serie === "1" }); }
  const g = root.querySelector("#pgrRej[data-imdb]:not([data-pj])");
  if (g) completarPersonajes(g, g.dataset.imdb, { serie: g.dataset.serie === "1", pagina: true });
}
// Reparto (dic-2026, petición del usuario): una tira con TODO el reparto que se desliza a los lados (con ‹ › en el
// escritorio) y el personaje de cada actor. Wikidata solo lo tiene a veces (P453/P4633): en el PC se completa con la
// API oficial de TMDb (GET /api/reparto?imdb=, con la clave gratuita de Ajustes), que además trae a los que falten.
function tiraReparto(r) {
  if (r.parentElement && r.parentElement.classList.contains("fx-rep-wrap")) return actualizarTira(r);
  const w = document.createElement("div");
  w.className = "fx-rep-wrap";
  r.before(w);
  w.append(r);
  w.insertAdjacentHTML("beforeend", `<button type="button" class="fx-rep-b ant" aria-label="Anteriores">${icon("chevleft")}</button><button type="button" class="fx-rep-b sig" aria-label="Siguientes">${icon("chevright")}</button>`);
  for (const b of w.querySelectorAll(".fx-rep-b")) b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); r.scrollBy({ left: (b.classList.contains("ant") ? -1 : 1) * r.clientWidth * 0.85, behavior: "smooth" }); };
  r.onscroll = () => actualizarTira(r);
  requestAnimationFrame(() => actualizarTira(r));
}
function actualizarTira(r) {
  const w = r.parentElement; if (!w) return;
  const max = r.scrollWidth - r.clientWidth;
  w.classList.toggle("desliza", max > 4);
  const [a, z] = w.querySelectorAll(".fx-rep-b");
  if (a) a.disabled = r.scrollLeft <= 2;
  if (z) z.disabled = r.scrollLeft >= max - 2;
}
const REPARTO_TM = new Map();
function repartoTmdb(imdb, serie) {
  if (!/^tt\d+$/.test(imdb || "")) return Promise.resolve(null); // en la web (Vercel) no existe: no devuelve nada
  const k = `rep1.${imdb}`;
  if (REPARTO_TM.has(k)) return REPARTO_TM.get(k);
  let c = null;
  try { c = JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { /* sin copia */ }
  const pr = c && Date.now() - c.t < 30 * 864e5 ? Promise.resolve(c.r)
    : fetch(`${API_WEB}/api/reparto?imdb=${imdb}${serie ? "&serie=1" : ""}`).then((x) => (x.ok ? x.json() : {})).then((j) => {
      const r = Array.isArray(j.reparto) && j.reparto.length ? j.reparto : null;
      if (r) try { localStorage.setItem(k, JSON.stringify({ t: Date.now(), r })); } catch (e) { /* lleno */ }
      return r;
    }).catch(() => null);
  REPARTO_TM.set(k, pr);
  return pr;
}
const iniciales = (n) => esc(String(n).split(" ").map((w) => w[0]).slice(0, 2).join(""));
async function completarPersonajes(cont, imdb, { serie, pagina } = {}) {
  cont.dataset.pj = "1";
  const L = await repartoTmdb(imdb, serie);
  if (!L || !cont.isConnected) return;
  const sel = pagina ? ".pgr-a" : ".pe-pers";
  const clave = (n) => norm(n).toLowerCase().replace(/[^a-z0-9]/g, "");
  const porNombre = new Map(L.map((x, i) => [clave(x.n), { ...x, i }]));
  const usados = new Set();
  for (const a of cont.querySelectorAll(sel)) {
    const n = (a.querySelector(".pe-n") || {}).textContent || "";
    const m = porNombre.get(clave(n));
    if (!m) continue;
    usados.add(m.i);
    if (m.p && !a.querySelector(".pe-r")) {
      a.querySelector(".pe-n").insertAdjacentHTML("afterend", `<span class="pe-r">${esc(m.p)}</span>`);
      if (a.dataset.f != null) a.dataset.f = norm(n + " " + m.p);
    }
    const f = a.querySelector(".pe-foto");
    if (f && m.f && !f.querySelector("img")) { f.innerHTML = `<img src="${esc(m.f)}" alt="" loading="lazy" referrerpolicy="no-referrer">`; f.dataset.fotoOk = "1"; }
  }
  // los que faltan, por orden de créditos (hasta 40 en la tira; en la página, todos)
  const hay = cont.querySelectorAll(sel).length, tope = pagina ? 200 : 40;
  const close = cont.querySelector("[data-close]") ? " data-close" : "";
  const extra = L.filter((x, i) => !usados.has(i)).slice(0, Math.max(0, tope - hay));
  if (extra.length) {
    cont.insertAdjacentHTML("beforeend", extra.map((x, j) => `<a class="${pagina ? "pgr-a" : "pe-pers"}" href="#/persona?n=${encodeURIComponent(x.n)}"${close}${pagina ? ` data-f="${esc(norm(x.n + " " + (x.p || "")))}"` : ""}>
      <span class="pe-foto" data-foto-n="${esc(x.n)}"${x.f ? ' data-foto-ok="1"' : ""}>${x.f ? `<img src="${esc(x.f)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<b>${iniciales(x.n)}</b>`}</span>
      ${pagina ? `<span class="pgr-o">${hay + j + 1}</span>` : ""}<span class="pe-n">${esc(x.n)}</span>${x.p ? `<span class="pe-r">${esc(x.p)}</span>` : ""}</a>`).join(""));
    if (typeof mejorarFotos === "function") mejorarFotos(cont);
    const vacio = cont.parentElement && cont.parentElement.querySelector(".pgr-vacio");
    if (vacio) vacio.hidden = true;
    const oculta = cont.closest("section[hidden]");
    if (oculta) oculta.hidden = false;
  }
  if (!pagina) actualizarTira(cont);
}
function vigilarRapida(root) {
  if (!root) return;
  let pend = false;
  const ob = new MutationObserver(() => {
    if (!root.isConnected) return ob.disconnect();
    if (pend) return; pend = true;
    requestAnimationFrame(() => { pend = false; if (root.isConnected) { ajustarRapida(root); ob.takeRecords(); } }); // lo que mueve rellenarRapida no vuelve a despertarlo
  });
  ob.observe(root, { childList: true, subtree: true });
  ajustarRapida(root);
  ob.takeRecords();
  // los carteles que llegan tarde cambian alturas: se vuelve a repartir
  let tc = 0;
  root.addEventListener("load", () => { clearTimeout(tc); tc = setTimeout(() => { if (root.isConnected && alturasRapida(root) !== root._alturas) { rellenarRapida(root); ob.takeRecords(); } }, 80); }, true);
}
// Ficha rápida de tamaño fijo (dic-2026, petición del usuario: «que el cuadrado sea del mismo tamaño para todas las
// pelis y que no queden huecos feos»): la ventana mide siempre lo mismo en el escritorio y las columnas se rellenan con
// lo que haya. Elásticos: las filas de «Si te gustó esta» (hasta 16), los premios y las parecidas pueden pasar a la
// columna central si allí sobra sitio (se prueban las 4 combinaciones y gana la que deja menos hueco), la sinopsis se
// recorta a líneas enteras si no cabe (al tocarla se lee entera), el reparto crece si sobra sitio y, a la izquierda, el
// tráiler se ve con su imagen grande si sobra y en una fila (y el cartel algo menor) si falta.
// lo que miden las columnas: si un cartel que llega no cambia nada, no hay que volver a repartir
const alturasRapida = (root) => [".fdr-grid", ".fdc-izq", ".fdc-der", ".fdc-lado"].map((s) => { const c = root.querySelector(s); return c ? `${c.clientHeight}/${c.scrollHeight}` : ""; }).join("|");
const fdEscritorio = () => matchMedia("(min-width: 761px)").matches;
function rellenarRapida(root) {
  if (!root || !root.isConnected || !root.classList.contains("fd-rapida")) return;
  const grid = root.querySelector(".fdr-grid"), izq = root.querySelector(".fdc-izq"), der = root.querySelector(".fdc-der"), lado = root.querySelector(".fdc-lado");
  if (!grid || !der || !izq) return;
  const tq = root.querySelector(".fd-tq"), pr = root.querySelector(".extras-ficha"), sec = root.querySelector(".fd-par"), par = sec && sec.querySelector(".fd-parecidas");
  const sn = der.querySelector(".sinopsis"), tr = izq.querySelector(".tr-comp");
  if (sn && !sn.dataset.toca) { sn.dataset.toca = "1"; sn.addEventListener("click", () => { if (sn.classList.contains("recortada") || !fdEscritorio()) sn.classList.toggle("abierta"); }); }
  // cada bloque que se mueve recuerda su sitio (en la columna de la derecha)
  const BL = [tq, pr, sec];
  for (const el of BL) if (el && !el._casa) { el._casa = document.createComment(""); el.before(el._casa); }
  const items = par ? [...par.children] : [];
  const deVuelta = () => {
    root.querySelectorAll("[data-aire]").forEach((el) => { delete el.dataset.aire; el.style.removeProperty("margin-top"); });
    for (const el of BL) if (el && el._casa.nextSibling !== el) el._casa.after(el);
    root.classList.remove("rep-2");
    if (sn) { sn.style.removeProperty("--sn"); sn.classList.remove("recortada"); }
    root.style.removeProperty("--rep-h");
    items.forEach((x) => x.classList.remove("fx-oc"));
    if (par) par.style.removeProperty("--par-n");
  };
  deVuelta();
  root.style.removeProperty("--cartel-w");
  if (tr) tr.classList.remove("tr-grande", "tr-fila");
  if (!fdEscritorio()) return;
  const H = grid.clientHeight;
  if (H < 200) return;
  const alto = (c) => (c ? c.scrollHeight : 0), sobra = (c) => H - alto(c);
  const ladoVisible = lado && !root.classList.contains("sin-lado");
  const lh = sn ? parseFloat(getComputedStyle(sn).lineHeight) || 23 : 23;
  const lleno = (el) => el && el.offsetHeight > 0 && (el.querySelector(".tq2, .pr2, .rm, .ep-res, svg, img") || el.textContent.trim());
  // lo que mide cada bloque en su sitio, para no probar lo que no cabe
  const mide = (el) => (lleno(el) ? el.offsetHeight : 0);
  const hTq = mide(tq), hPr = mide(pr), libreIzq = sobra(izq), libreDer = sobra(der);
  const A = [["lado"]], B = [["lado"]], C = [["lado"]]; // sitios posibles de taquilla, premios y parecidas
  if (ladoVisible) {
    if (hTq && hTq < libreIzq + 40) A.push(["izq"]);
    if (hTq && libreDer > 120) A.push(["der"]);
    if (hPr && hPr < libreIzq + 40) B.push(["izq"]);
    if (hPr && libreDer > 40) B.push(["der"]);
    if (items.length && libreDer > 150) C.push(["der"]);
  }
  const col = { izq, der, lado };
  const probar = (dTq, dPr, dPar) => {
    deVuelta();
    if (tr) tr.classList.remove("tr-grande", "tr-fila");
    root.style.removeProperty("--cartel-w");
    for (const [el, d] of [[tq, dTq], [pr, dPr], [sec, dPar]]) if (el && d !== "lado") col[d].append(el);
    // filas de parecidas que quepan en su columna
    // (con 4 o 3 por fila en la derecha, 6 o 5 en el centro: la que deje menos hueco; con menos por fila son más grandes)
    if (items.length) {
      const c = col[dPar], P = dPar === "der" ? [6, 5] : [4, 3];
      const llenar = (per) => {
        par.style.setProperty("--par-n", per);
        items.forEach((x) => x.classList.remove("fx-oc"));
        let k = Math.ceil(items.length / per);
        while (k > 1 && alto(c) > H) { k--; items.forEach((x, i) => x.classList.toggle("fx-oc", i >= k * per)); }
        return alto(c) > H ? 1e4 : H - alto(c);
      };
      const g0 = llenar(P[0]);
      if (g0 > 40 && llenar(P[1]) >= g0) llenar(P[0]);
    }
    // izquierda: tráiler con su imagen grande si sobra sitio; en una fila (y el cartel algo menor) si falta
    if (tr && tr.querySelector(".tr-min img") && sobra(izq) > 70) { tr.classList.add("tr-grande"); if (sobra(izq) < 0) tr.classList.remove("tr-grande"); }
    if (sobra(izq) < 0 && tr) tr.classList.add("tr-fila");
    const ca = izq.querySelector(".fd-cartel-img");
    if (sobra(izq) < 0 && ca) root.style.setProperty("--cartel-w", Math.max(196, Math.round(ca.offsetWidth + sobra(izq) / 1.5)) + "px");
    // centro: la sinopsis a líneas enteras si no cabe
    let cortadas = 0;
    if (sn && sn.offsetHeight && sobra(der) < 0) {
      const L = Math.round(sn.scrollHeight / lh), n = Math.max(H < 700 ? 2 : 3, L - Math.ceil(-sobra(der) / lh));
      if (n < L) { sn.style.setProperty("--sn", n); sn.classList.add("recortada"); cortadas = L - n; }
    }
    // el reparto crece si sobra sitio (y en dos filas si sobra mucho); si aún falta, encoge un poco
    const f = der.querySelector(".fx-reparto .pe-foto");
    if (f && sobra(der) < 0) root.style.setProperty("--rep-h", Math.max(Math.round(f.offsetHeight * 0.7), f.offsetHeight + sobra(der)) + "px");
    if (f && sobra(der) > 16) {
      const h0 = f.offsetHeight, fila = f.closest(".pe-pers").offsetHeight, gente = der.querySelectorAll(".fx-reparto .pe-pers").length;
      if (gente >= 10 && sobra(der) > fila + 20) root.classList.add("rep-2");
      const filas = root.classList.contains("rep-2") ? 2 : 1;
      const h = Math.round(Math.min(h0 * (filas === 2 ? 1.25 : 1.5), h0 + (sobra(der) - 6) / filas));
      if (h > h0 + 4) root.style.setProperty("--rep-h", h + "px");
      if (sobra(der) < 0) root.style.setProperty("--rep-h", Math.max(h0, h + Math.floor(sobra(der) / filas)) + "px");
    }
    const cols = [izq, der, ...(ladoVisible ? [lado] : [])];
    const hueco = cols.reduce((t, c) => t + Math.max(0, sobra(c)), 0), pasa = cols.reduce((t, c) => t + Math.max(0, -sobra(c)), 0);
    const movidos = [dTq, dPr, dPar].filter((d) => d !== "lado").length;
    const ladoVacio = ladoVisible && ![tq, pr, sec].some((el) => el && lleno(el) && lado.contains(el)) && !lado.querySelector(".ep-res, .tq2") ? H : 0;
    return hueco + 4 * pasa + 0.6 * lh * cortadas + 24 * movidos + ladoVacio;
  };
  let mejor = ["lado", "lado", "lado"], min = Infinity;
  const combos = [];
  for (const [a] of A) for (const [b] of B) for (const [c] of C) if (!(a === "izq" && b === "izq" && hTq + hPr > libreIzq + 40) && !(a === "der" && c === "der")) combos.push([a, b, c]);
  // con las mismas medidas gana el mismo reparto: las pruebas (cada una recoloca la ficha entera) solo se hacen si algo ha cambiado
  const firma = [H, innerWidth, hTq, hPr, libreIzq, libreDer, ladoVisible ? sobra(lado) : "", items.length, sn ? sn.scrollHeight : 0, combos.length].join("|");
  if (root._reparto && root._reparto.firma === firma) mejor = root._reparto.mejor;
  else if (combos.length > 1) for (const o of combos) { const s = probar(...o); if (s < min) { min = s; mejor = o; } }
  root._reparto = { firma, mejor };
  probar(...mejor);
  // lo que aún sobre en cada columna se reparte entre sus apartados (más aire entre ellos), no como un hueco al final
  for (const c of [izq, der, ...(ladoVisible ? [lado] : [])]) airear(c, sobra(c));
  root._alturas = alturasRapida(root);
}
// apartados de una columna (los envoltorios con display: contents no cuentan, cuentan sus hijos)
function bloquesCol(c) {
  const out = [];
  for (const el of c.children) {
    if (getComputedStyle(el).display === "contents") out.push(...bloquesCol(el));
    else if (el.offsetHeight > 0) out.push(el);
  }
  return out;
}
function airear(c, libre) {
  if (!c || libre < 12) return;
  const B = bloquesCol(c).slice(1);
  if (!B.length) return;
  const extra = Math.min(24, Math.floor((libre - 4) / B.length));
  if (extra < 3) return;
  for (const el of B) { el.dataset.aire = "1"; el.style.marginTop = parseFloat(getComputedStyle(el).marginTop) + extra + "px"; }
  // si algún margen se ha solapado con el de arriba y la columna se pasa, se quita
  if (c.scrollHeight > c.clientHeight + 1) for (const el of B) { delete el.dataset.aire; el.style.removeProperty("margin-top"); }
}
addEventListener("resize", () => {
  clearTimeout(rellenarRapida.t);
  rellenarRapida.t = setTimeout(() => rellenarRapida(document.querySelector("#modal .fd-rapida")), 120);
});
const resTaquilla = (p, t) => {
  const tot = t.mundial || (t.domestica || 0) + (t.internacional || 0);
  if (tot) return `Taquilla ${money(tot)}${p.presupuesto ? ` · ×${fmt1(tot / p.presupuesto)} su presupuesto` : ""}`;
  return p.presupuesto ? `Presupuesto ${money(p.presupuesto)}` : "";
};

// Tu nota, cambiada en la ficha: tocas la cifra y sale un selector allí mismo (Intro guarda, Esc deja la que había)
function editarNotaRapida(p, box) {
  if (ro() || !box || box.querySelector(".fd-nota-ed")) return;
  const paso = escalaNota() === "10d" ? 0.1 : 1;
  const antes = box.innerHTML, tipAntes = box.dataset.tip;
  box.classList.add("editando"); box.removeAttribute("data-tip"); if (typeof tip !== "undefined") tip.hidden = true;
  box.innerHTML = `<div class="fd-nota-ed"><span class="fd-nota-v">${scoreBadge(p.nota, "lg")}</span>
    <span class="fd-nota-c"><small>Tu nota · ${rangoNota()}</small><b class="fd-nota-w">${veredicto(p.nota)}</b>
    <input type="range" min="0" max="10" step="${paso}" value="${p.nota ?? 7}" aria-label="Tu nota"></span>
    <span class="fd-nota-bt"><button type="button" class="btn btn-sm btn-primary" data-ok>Guardar</button><button type="button" class="btn btn-sm btn-ghost" data-no>Cancelar</button></span></div>`;
  const r = box.querySelector("input");
  const leer = () => Math.round(+r.value * 10) / 10;
  r.oninput = () => { box.querySelector(".fd-nota-v").innerHTML = scoreBadge(leer(), "lg"); box.querySelector(".fd-nota-w").textContent = veredicto(leer()); };
  const cerrar = () => { box.classList.remove("editando"); box.innerHTML = antes; if (tipAntes) box.dataset.tip = tipAntes; };
  const guardar = () => {
    const n = leer();
    if (n === p.nota) return cerrar();
    cambiarLocal("peliculas", p.id, { nota: n });
    toast(`«${tit(p)}»: ahora un ${fmtNota(n)}${STATIC ? "" : " · Excel actualizado"}`);
    enFondo(api(`peliculas/${p.id}`, { method: "PUT", body: { nota: n } }), "No se guardó la nota");
    openFilm(p.id); render._keep = true; render();
  };
  box.querySelector("[data-ok]").onclick = (e) => { e.stopPropagation(); guardar(); };
  box.querySelector("[data-no]").onclick = (e) => { e.stopPropagation(); cerrar(); };
  r.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); guardar(); } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cerrar(); } };
  r.focus();
}

// «Si te gustó esta»: 4 que no has visto, parecidas (mismo director, géneros, país y época), con tu %
function parecidasNoVistas(p, n = 8) {
  if (!Array.isArray(S.cat) || !S.cat.length || typeof seenSet !== "function") return [];
  const seen = seenSet(), desc = descartadas(), dirs = splitDir(p.director), G = new Set(p.generos || []), pais = String(p.pais || "").split(/,\s*/)[0];
  const yo = [norm(p.titulo), norm(p.tituloOriginal)].filter(Boolean), mismaPeli = (c) => yo.includes(norm(c.titulo)) || yo.includes(norm(c.tituloOriginal)); // ella misma no
  const sim = (c) => {
    let s = splitDir(c.director).some((d) => dirs.includes(d)) ? 3 : 0;
    const g = c.generos || [], comun = g.filter((x) => G.has(x)).length;
    if (G.size && g.length) s += (2 * comun) / new Set([...G, ...g]).size;
    if (pais && String(c.pais || "").split(/,\s*/)[0] === pais) s += 0.5;
    if (p.anio && c.anio && Math.abs(p.anio - c.anio) <= 10) s += 0.4;
    return s;
  };
  return S.cat.map((c, i) => ({ ...c, _i: i, _s: sim(c) }))
    .filter((c) => c._s >= 0.5 && !isSeen(c, seen) && !desc.has(norm(c.tituloOriginal)) && !vetada(c) && !mismaPeli(c))
    .sort((a, b) => b._s - a._s).slice(0, Math.max(30, 4 * n)) // las más parecidas primero; si hay pocas muy parecidas, se completa con las que se le acercan
    .map((c) => ({ ...c, m: predict(c) }))
    .sort((a, b) => b._s + 1.5 * b.m.pct / 100 - (a._s + 1.5 * a.m.pct / 100))
    .slice(0, n);
}
function parecidasHTML(p) {
  const L = parecidasNoVistas(p, 24); // en la ficha rápida se ven las filas que quepan (rellenarRapida)
  if (!L.length) return "";
  const pr = profile(), gusto = p.nota != null && p.nota >= (pr.umbral || 7);
  const vista = p.nota != null || !!p.id;
  return `<section class="fd-par"><div class="sub">${gusto ? "Si te gustó esta" : vista ? "Parecidas que no has visto" : "Si te interesa esta"}</div><div class="rms fd-parecidas">${L.map((r) => recMini(r, false)).join("")}</div></section>`;
}
// el porqué del % bajo las cifras: «Para ti 72 % · crítica 81 % · …» y dos motivos más
const porqueHTML = (m) => (m && m.why && m.why.length ? `<div class="fd-porques">${m.why.slice(0, 3).map((w) => `<span>${esc(w)}</span>`).join("")}</div>` : "");

// En el móvil la ficha es una hoja que sube desde abajo: se cierra deslizándola hacia abajo desde arriba del todo
function hojaDeslizable(sheet) {
  if (!sheet || !matchMedia("(max-width: 760px)").matches) return;
  let y0 = null, x0 = 0, dy = 0, t0 = 0, decidido = false, vertical = false;
  sheet.addEventListener("touchstart", (e) => {
    if (sheet.scrollTop > 0 || e.touches.length > 1 || e.target.closest("input, textarea, select, .fd-nota-ed")) { y0 = null; return; }
    y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; dy = 0; t0 = Date.now(); decidido = false; vertical = false;
  }, { passive: true });
  sheet.addEventListener("touchmove", (e) => {
    if (y0 == null) return;
    const ddy = e.touches[0].clientY - y0, ddx = e.touches[0].clientX - x0;
    if (!decidido && Math.abs(ddy) + Math.abs(ddx) > 8) { decidido = true; vertical = ddy > 0 && Math.abs(ddy) > Math.abs(ddx); if (!vertical) { y0 = null; return; } }
    if (!vertical) return;
    dy = Math.max(0, ddy);
    if (dy > 0) { e.preventDefault(); sheet.style.transition = "none"; sheet.style.transform = `translateY(${dy}px)`; }
  }, { passive: false });
  sheet.addEventListener("touchend", () => {
    if (y0 == null || !vertical) { y0 = null; return; }
    const rapido = dy > 60 && dy / Math.max(1, Date.now() - t0) > 0.6;
    y0 = null;
    sheet.style.transition = "transform .22s ease";
    if (dy > 120 || rapido) { sheet.style.transform = "translateY(100%)"; setTimeout(() => { if (sheet.isConnected) closeModal(); }, 200); }
    else sheet.style.transform = "";
  });
}
