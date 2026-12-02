// Filora · cómo se ve una película.
//   «Ficha rápida»: la ventana que se abre al tocar una película de TU colección (colecciones.js openFilm).
//   «Página de la película»: la página entera (#/pelicula) para cualquier otra película (recomendaciones,
//   buscador, personas, premios, cartelera y estrenos) y desde el botón «Página completa» de la ficha rápida.
// Las dos se montan con los mismos bloques (B) y se pintan con uno de los 4 diseños (fichaDiseno).
// Aquí también «Dónde verla»: tus cines (cartelera), su estreno y las plataformas de España (JustWatch).

// ---------------------------------------------------------------- Dónde verla
const TIPO_PLAT = { suscripcion: "Suscripción", gratis: "Gratis", alquiler: "Alquiler", compra: "Compra" };
const euros = (x) => `${x.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
async function plataformasPeli(p) {
  const g = p.plataformas; // los pendientes la guardan (actualización diaria del PC)
  if (g && Array.isArray(g.l) && reciente(g.t, 2)) return g.l;
  const k = "plat2." + (((p.ids || {}).imdb) || norm(p.titulo) + (p.anio || ""));
  const hit = cacheLeer(k, 1);
  if (hit) return hit;
  const pedir = async (t) => {
    const r = await fetch(`${API_WEB}/api/plataformas?t=${encodeURIComponent(t)}${p.anio ? `&y=${p.anio}` : ""}`, { signal: AbortSignal.timeout(9000) });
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
    const L = l.filter((x) => x.tipo === tipo);
    if (!L.length) continue;
    filas.push(`<div class="dv-fila"><div class="dv-t">${TIPO_PLAT[tipo]}</div><div class="dv-plats">${L.slice(0, 6).map((x) => `<a class="dv-p" href="${esc(x.url || x.jw || "#")}" target="_blank" rel="noopener" title="Ver en ${esc(x.plataforma)}">
      ${x.icono ? `<img src="${esc(x.icono)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="dv-ini">${esc(x.plataforma.slice(0, 2))}</span>`}<span class="dv-n">${esc(x.plataforma)}</span>${x.precio != null ? `<b>${euros(x.precio)}</b>` : ""}</a>`).join("")}</div></div>`);
  }
  const jw = (l && l[0] && l[0].jw) || `https://www.justwatch.com/es/buscar?q=${encodeURIComponent(p.titulo)}`;
  const fa = (p.ids || {}).filmaffinity ? `https://www.filmaffinity.com/es/film${p.ids.filmaffinity}.html` : `https://www.filmaffinity.com/es/search.php?stext=${encodeURIComponent(p.titulo)}`;
  return `<div class="sub">Dónde verla</div>${filas.join("")}<div class="dv-pie">En España, según <a href="${esc(jw)}" target="_blank" rel="noopener">JustWatch</a> · también en <a href="${esc(fa)}" target="_blank" rel="noopener">FilmAffinity</a></div>`;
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

// ---------------------------------------------------------------- los 4 diseños (propuestas, dic-2026)
const DISENOS = [["cartel", "Cartel"], ["dossier", "Dossier"], ["pantalla", "Pantalla"], ["panel", "Panel"]];
function fichaDiseno() {
  try { const d = localStorage.getItem("filora.ficha.diseno"); return DISENOS.some(([k]) => k === d) ? d : "cartel"; } catch (e) { return "cartel"; }
}
const eligeDiseno = () => `<div class="fd-elige"><span>Propuesta</span>${DISENOS.map(([k, n], i) => `<button class="${k === fichaDiseno() ? "on" : ""}" data-fdis="${k}">${i + 1} · ${n}</button>`).join("")}</div>`;
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-fdis]");
  if (b) {
    try { localStorage.setItem("filora.ficha.diseno", b.dataset.fdis); } catch (er) { /* */ }
    const m = $("#modal");
    if (m && !m.hidden && m.dataset.film) openFilm(m.dataset.film); else { render._keep = true; render(); }
    return;
  }
  const t = e.target.closest("[data-fdpt]"); // pestañas del diseño «Pantalla»
  if (t) {
    const raiz = t.closest(".fd");
    raiz.querySelectorAll("[data-fdpt]").forEach((x) => x.classList.toggle("on", x === t));
    raiz.querySelectorAll("[data-fdp]").forEach((x) => (x.hidden = x.dataset.fdp !== t.dataset.fdpt));
  }
});

const fdTitulo = (B) => `<h1 class="fd-t">${esc(B.titulo)}${B.fav ? ` <span class="fc-fav" title="Favorita">★</span>` : ""}</h1>${B.orig ? `<div class="fd-orig">${esc(B.orig)}</div>` : ""}`;
const fdMeta = (B) => `<div class="fd-meta">${[...B.datos, B.dirs ? `de ${B.dirs}` : ""].filter(Boolean).join("<i>·</i>")}</div>`;
const fdId = (B) => `${B.estado ? `<div class="fd-estado">${B.estado}</div>` : ""}${fdTitulo(B)}${fdMeta(B)}${B.gen}${B.cuenta}`;
const fdBarra = (B) => (B.vista || B.acciones ? `<div class="fd-barra"><span class="fd-vista">${B.vista ? `${icon("eye")}${esc(B.vista)}` : ""}</span><span class="fd-acts">${B.acciones}</span></div>` : "");
const fdResena = (B) => (B.resena ? `<blockquote class="review">${esc(B.resena)}</blockquote>` : "");
const fdFondo = (B) => (B.posterUrl ? `<div class="fd-fondo"><img src="${esc(B.posterUrl)}" alt="" referrerpolicy="no-referrer"></div>` : "");

const PINTA_FICHA = {
  // 1 · Cartel: el cartel manda; a su lado todo lo demás y abajo los créditos como en un cartel de cine
  cartel: (B) => `<article class="fd fd-cartel fd-${B.modo}">${eligeDiseno()}
    <div class="fdc-grid">
      <aside class="fdc-izq"><div class="fd-cartel-img">${B.poster}</div>${B.donde}</aside>
      <div class="fdc-der">
        ${fdId(B)}
        <div class="fd-cifras">${B.cifras}</div>
        ${fdBarra(B)}${fdResena(B)}
        ${B.trama}${B.extras}${B.reparto}${B.trailer}${B.taquilla}
        <footer class="fdc-creditos">${B.ficha.replace(/<br>/g, " · ")}${B.enlaces}</footer>
      </div>
    </div>${B.similares}</article>`,
  // 2 · Dossier: como la hoja de una filmoteca; sin adornos, todo a la vista en tres columnas
  dossier: (B) => `<article class="fd fd-dossier fd-${B.modo}">${eligeDiseno()}
    <header class="fdd-cab">
      <div class="fd-cartel-img">${B.poster}</div>
      <div class="fdd-id">${fdId(B)}</div>
      <div class="fd-cifras">${B.cifras}</div>
    </header>
    ${fdBarra(B)}
    <div class="fdd-cols">
      <div class="fdd-a"><div class="sub">Ficha</div>${B.ficha}${B.taquilla}</div>
      <div class="fdd-b">${fdResena(B)}${B.trama}${B.reparto}${B.trailer}</div>
      <div class="fdd-c">${B.donde}${B.extras}<div class="sub">Más información</div>${B.enlaces}</div>
    </div>${B.similares}</article>`,
  // 3 · Pantalla: portada de cine con el cartel de fondo, franja de datos y pestañas
  pantalla: (B) => `<article class="fd fd-pantalla fd-${B.modo}">${eligeDiseno()}
    <header class="fdp-hero">${fdFondo(B)}
      <div class="fdp-in"><div class="fd-cartel-img">${B.poster}</div>
        <div class="fdp-id">${fdId(B)}<div class="fd-cifras">${B.cifras}</div></div></div>
    </header>
    <div class="fdp-datos">${B.ficha}</div>
    ${fdBarra(B)}
    <nav class="fdp-tabs" role="tablist">${[["resumen", "Resumen"], ["reparto", "Reparto"], ["notas", "Notas y premios"], ["taquilla", "Taquilla"]].map(([k, n], i) => `<button role="tab" class="${i ? "" : "on"}" data-fdpt="${k}">${n}</button>`).join("")}</nav>
    <div data-fdp="resumen" class="fdp-res"><div>${fdResena(B)}${B.trama}${B.trailer}</div><div>${B.donde}</div></div>
    <div data-fdp="reparto" hidden>${B.reparto}</div>
    <div data-fdp="notas" hidden>${B.extras}</div>
    <div data-fdp="taquilla" hidden>${B.taquilla}<div class="sub">Más información</div>${B.enlaces}</div>
    ${B.similares}</article>`,
  // 4 · Panel: cabecera corta y un tablero de casillas, cada dato en su sitio
  panel: (B) => `<article class="fd fd-panel fd-${B.modo}">${eligeDiseno()}
    <header class="fdx-cab"><div class="fd-cartel-img">${B.poster}</div><div class="fdx-id">${fdId(B)}</div></header>
    ${fdBarra(B)}
    <div class="fdx-grid">
      <section class="fdx-t fdx-tu"><div class="sub">${B.modo === "rapida" ? "Tú" : "Para ti"}</div><div class="fd-cifras">${B.cifras}</div></section>
      <section class="fdx-t fdx-donde">${B.donde}</section>
      <section class="fdx-t fdx-webs">${B.extras}</section>
      <section class="fdx-t fdx-trama">${fdResena(B)}${B.trama}</section>
      <section class="fdx-t fdx-ficha"><div class="sub">Ficha</div>${B.ficha}</section>
      <section class="fdx-t fdx-taq">${B.taquilla}</section>
      <section class="fdx-t fdx-rep">${B.reparto}</section>
      <section class="fdx-t fdx-trailer">${B.trailer}<div class="sub">Más información</div>${B.enlaces}</section>
    </div>${B.similares}</article>`,
};
const pintaFicha = (B) => PINTA_FICHA[fichaDiseno()](B);

// bloques comunes
const fdCredito = (l, val) => (val ? `<div><dt>${l}</dt><dd>${val}</dd></div>` : "");
const fdDl = (filas) => `<dl class="fx-cred fd-dl">${filas.join("")}</dl>`;
const B_EXTRAS = `<div id="fExtras" class="extras-ficha"><div class="dim cargando-mini">Consultando notas de IMDb, FilmAffinity, Letterboxd y SensaCine…</div></div>`;
const B_DONDE = `<section id="fDonde" class="fx-sec dv"></section>`;
// la afinidad de una película que no has visto, como cifra de la cabecera
const predCifra = (m) => `${matchTag(m.pct, m.critica)}<span><small class="nivel-txt nivel-${m.nivel.cls}">${m.nivel.txt}</small><b>Predicción ${fmt1(m.nota)}</b>${m.why.length ? `<em class="fd-porque">${esc(m.why[0])}</em>` : ""}</span>`;
