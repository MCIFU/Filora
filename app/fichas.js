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
    // logotipos en fila (el nombre sale al pasar el ratón) y, en alquiler y compra, el precio debajo
    const L = l.filter((x) => x.tipo === tipo);
    if (!L.length) continue;
    const precios = L.map((x) => x.precio).filter((x) => x != null);
    filas.push(`<div class="dv-fila"><div class="dv-t">${TIPO_PLAT[tipo]}${precios.length ? ` <small>desde ${euros(Math.min(...precios))}</small>` : ""}</div><div class="dv-logos">${L.slice(0, 8).map((x) => `<a class="dv-l" href="${esc(x.url || x.jw || "#")}" target="_blank" rel="noopener" title="Ver en ${esc(x.plataforma)}${x.precio != null ? ` · ${euros(x.precio)}` : ""}">
      ${x.icono ? `<img src="${esc(x.icono)}" alt="${esc(x.plataforma)}" loading="lazy" referrerpolicy="no-referrer">` : `<span class="dv-ini">${esc(x.plataforma.slice(0, 2))}</span>`}${x.precio != null ? `<small>${euros(x.precio).replace(",00", "")}</small>` : ""}</a>`).join("")}</div></div>`);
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

// ---------------------------------------------------------------- diseño «Cartel» (elegido por el usuario, dic-2026)
// El cartel manda: a la izquierda, grande, con «Dónde verla» debajo; a la derecha el título, los créditos, las notas
// (tuya o tu %, la de las webs y la final) y luego sinopsis, reparto, tráiler, taquilla y premios.
const fdTitulo = (B) => `<h1 class="fd-t">${esc(B.titulo)}${B.fav ? ` <span class="fc-fav" title="Favorita">★</span>` : ""}</h1>${B.orig ? `<div class="fd-orig">${esc(B.orig)}</div>` : ""}`;
const fdBarra = (B) => (B.vista || B.acciones ? `<div class="fd-barra"><span class="fd-vista">${B.vista ? `${icon("eye")}${esc(B.vista)}` : ""}</span><span class="fd-acts">${B.acciones}</span></div>` : "");
const fdResena = (B) => (B.resena ? `<blockquote class="review">${esc(B.resena)}</blockquote>` : "");
const pintaFicha = (B) => `<article class="fd fd-${B.modo}">
    <div class="fd-tipo">${B.modo === "rapida" ? "Ficha rápida" : "Página de la película"}</div>
    <div class="fdc-grid">
      <aside class="fdc-izq"><div class="fd-cartel-img">${B.poster}</div>${B.donde}</aside>
      <div class="fdc-der">
        ${B.estado ? `<div class="fd-estado">${B.estado}</div>` : ""}${fdTitulo(B)}${B.etiquetas || ""}
        ${B.ficha}${B.cuenta}
        <div class="fd-cifras">${B.cifras}</div>${B.puesto || ""}
        ${B.notas || ""}
        ${fdBarra(B)}${fdResena(B)}
        ${B.trama}${B.reparto}${B.trailer}${B.taquilla}${B.extras}
        <footer class="fdc-pie"><div class="sub">Más información</div>${B.enlaces}</footer>
      </div>
    </div>${B.similares}</article>`;

// bloques comunes
const fdCredito = (l, val) => (val ? `<div><dt>${l}</dt><dd>${val}</dd></div>` : "");
const fdDl = (filas) => `<dl class="fd-creditos">${filas.join("")}</dl>`;
const B_EXTRAS = `<div id="fExtras" class="extras-ficha"></div>`; // premios
const B_NOTAS = `<div id="fNotas" class="fd-notas"><div class="dim cargando-mini">Consultando FilmAffinity, IMDb, Letterboxd y SensaCine…</div></div>`;
const B_DONDE = `<section id="fDonde" class="fx-sec dv"></section>`;
// la afinidad de una película que no has visto, como cifra de la cabecera
const predCifra = (m) => `${matchTag(m.pct, m.critica)}<span><small class="nivel-txt nivel-${m.nivel.cls}">${m.nivel.txt}</small><b>Para ti</b>${m.why.length ? `<em class="fd-porque">${esc(m.why[0])}</em>` : ""}</span>`;
// cifras: la nota de las webs (media sobre 10 de FilmAffinity, IMDb, Letterboxd y SensaCine) y la nota final
const cifraWebs = (v, n) => (v == null ? "" : `${scoreBadge(v)}<span><small>Nota de las webs</small><b>de ${n} webs</b></span>`);
const cifraFinal = (v) => (v == null ? "" : `${scoreBadge(v)}<span><small>Nota final</small><b>tuya + webs</b></span>`);
function pintaNotaWebs(p, n) {
  const m = mediaWebs(n || {});
  const w = document.getElementById("fdWebs");
  if (!m || !w || (p.id && !fichaAbierta(p.id) && document.getElementById("modal") && !document.getElementById("modal").hidden)) return;
  w.innerHTML = cifraWebs(m.v, m.n);
  const f = document.getElementById("fdFinal"), mia = p.nota != null ? p.nota : null;
  if (f && mia != null) f.innerHTML = cifraFinal(Math.round((0.5 * mia + 0.5 * m.v) * 10) / 10);
}
// tus notas en las webs, compactas: logotipo, nota y votos
function notasCompactasHTML(p, n) {
  const L = Object.fromEntries(extLinks(p).map((l) => [l.n, l]));
  const t = (web, nota, escala, pie) => { const l = L[web]; return `<a class="nw" href="${esc(l.u)}" target="_blank" rel="noopener" title="${web}">${logoWeb(l.l, l.c)}<b>${nota}</b><small>/${escala}</small>${pie ? `<span>${String(pie).replace(" votos", "")}</span>` : ""}</a>`; };
  const x = [];
  if (n.fa) x.push(t("FilmAffinity", fmt1(n.fa.v), 10, votos(n.fa.n)));
  if (n.imdb) x.push(t("IMDb", fmt1(n.imdb.v), 10, votos(n.imdb.n)));
  if (n.lb) x.push(t("Letterboxd", n.lb.v.toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 2 }), 5, votos(n.lb.n)));
  if (n.sc) x.push(t("SensaCine", fmt1(n.sc.prensa ?? n.sc.usuarios), 5, n.sc.prensa != null ? "prensa" : "usuarios"));
  return x.join("");
}
// Taquillazo: recaudó al menos 5 veces su presupuesto (y más de 50 M$), o más de 1.000 M$
function esTaquillazo(p) {
  const t = (p.taquilla || {}).mundial || 0, b = p.presupuesto || 0;
  return !!t && ((b && t >= 5 * b && t >= 5e7) || t >= 1e9);
}
