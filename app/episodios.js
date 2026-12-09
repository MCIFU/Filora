// ================================================================ Episodios de una serie (dic-2026, petición del usuario:
// «para las series puedes usar seriesgraph.com»). SeriesGraph no deja leer sus datos con programas (sus condiciones), así
// que Filora dibuja lo mismo con la misma fuente: la nota de IMDb de cada episodio (datos oficiales; en el PC,
// GET /api/episodios?tt=&tm=, tools/imdb_episodios.py) y los títulos en español de TMDb. Y enlaza a SeriesGraph.
// Ficha rápida y Resumen: resumen por temporadas (episodiosResumenHTML); página: pestaña «Episodios» (episodiosPg).

const EPI = new Map(); // tt -> promesa de {temporadas, tm} (una consulta por visita)
const urlSeriesGraph = (p, tm) => { const t = String(tm || (p.ids || {}).tmdb || ""); return /^tv:\d+$/.test(t) ? `https://seriesgraph.com/show/${t.slice(3)}` : ""; };

async function episodiosDe(p, intento = 0) {
  const tt = (p.ids || {}).imdb;
  if (!tt) return null; // sin id de IMDb (o en la web, que no tiene el índice): solo el enlace a SeriesGraph
  if (!EPI.has(tt)) {
    const tm = /^tv:/.test((p.ids || {}).tmdb || "") ? p.ids.tmdb : "";
    EPI.set(tt, fetch(`${API}/api/episodios?tt=${tt}${tm ? `&tm=${encodeURIComponent(tm)}` : ""}`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  }
  const d = await EPI.get(tt);
  if (d && d.preparando && !d.error && intento < 6) { // el PC prepara el índice la primera vez (≈ 15 s)
    EPI.delete(tt);
    await new Promise((ok) => setTimeout(ok, 8000));
    return episodiosDe(p, intento + 1);
  }
  return d && d.temporadas ? d : null;
}

// cifras: media por temporada, mejor y peor episodio, tendencia
function cifrasEpisodios(d) {
  const T = d.temporadas.filter((t) => t.eps.length).map((t) => ({ ...t, m: mean(t.eps.map((e) => e.v)), votos: t.eps.reduce((s, e) => s + (e.n || 0), 0) }));
  const todos = T.flatMap((t) => t.eps.map((e) => ({ ...e, s: t.n })));
  if (!todos.length) return null;
  const orden = [...todos].sort((a, b) => b.v - a.v || (b.n || 0) - (a.n || 0));
  const fiables = orden.filter((e) => (e.n || 0) >= 50); // los de muy pocos votos no cuentan para «el peor»
  const mejorT = [...T].sort((a, b) => b.m - a.m)[0];
  const dif = T.length > 1 ? T[T.length - 1].m - T[0].m : 0;
  const tendencia = T.length < 2 ? "" : dif >= 0.4 ? "Va a más" : dif <= -0.4 ? "Va a menos" : "Se mantiene";
  return { T, todos, media: mean(todos.map((e) => e.v)), mejor: orden[0], peor: (fiables.length ? fiables : orden)[(fiables.length ? fiables : orden).length - 1], top: orden.slice(0, 10), mejorT, tendencia, dif };
}
const nomEp = (e) => `T${e.s}·E${e.e}${e.t ? ` «${e.t}»` : ""}`;
const tipEp = (e) => `${nomEp(e)} · ${fmt1(e.v)} en IMDb${e.n ? ` · ${votos(e.n)}` : ""}${e.f ? ` · ${new Date(e.f + "T12:00").toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" })}` : ""}`;
const enlaceEp = (e, html) => `<a href="https://www.imdb.com/es-es/title/${esc(e.tt)}/" target="_blank" rel="noopener" data-tip="${esc(tipEp(e))}">${html}</a>`;

// barras de las temporadas (alto = media; color = nota)
function barrasTemporadas(T) {
  const lo = Math.min(...T.map((t) => t.m)), base = Math.max(0, Math.floor(lo) - 1);
  return `<div class="ep-barras" style="--n:${T.length}">${T.map((t) => `<div class="ep-barra" data-tip="${esc(`Temporada ${t.n} · media ${fmt1(t.m)} · ${t.eps.length} episodios`)}">
    <b>${fmt1(t.m)}</b><i style="height:${Math.max(8, ((t.m - base) / (10 - base)) * 100)}%;background:${scoreColor(t.m)}"></i><span>T${t.n}</span></div>`).join("")}</div>`;
}

// ficha rápida y Resumen de la página: lo esencial y el enlace a todos los episodios
function episodiosResumenHTML(d, p, o = {}) {
  const c = d && cifrasEpisodios(d), sg = urlSeriesGraph(p, d && d.tm);
  const enlaceSG = sg ? `<a class="ext ep-sg" href="${esc(sg)}" target="_blank" rel="noopener">${logoWeb("SG", "#4b3fd8")}Ver en SeriesGraph</a>` : "";
  if (!c) return sg ? `<section class="ep-res"><div class="sub">Episodios</div><p class="dim">Las notas de cada episodio, temporada a temporada.</p>${enlaceSG}</section>` : "";
  const ir = o.q ? (o.rapida ? `<a class="pgc-ir" data-pagina href="#/pelicula?q=${o.q}&tab=episodios">Ver los ${fmtInt(c.todos.length)} episodios</a>` : `<button class="pgc-ir" data-ir="episodios">Ver los ${fmtInt(c.todos.length)} episodios</button>`) : "";
  return `<section class="ep-res"><div class="sub">Episodios · nota en IMDb</div>
    <div class="ep-linea">${plural(c.T.length, "temporada", "temporadas")} · ${plural(c.todos.length, "episodio", "episodios")} · media <b>${fmt1(c.media)}</b>${c.tendencia ? ` · ${c.tendencia.toLowerCase()}` : ""}</div>
    ${c.T.length > 1 ? barrasTemporadas(c.T) : ""}
    <div class="ep-dest">${enlaceEp(c.mejor, `<span class="ep-k">Mejor episodio</span>${scoreBadge(c.mejor.v)}<span>${esc(nomEp(c.mejor))}</span>`)}</div>
    <div class="ep-pie">${ir}${enlaceSG}</div></section>`;
}

// pestaña «Episodios»: cifras, cuadrícula temporada × episodio (como SeriesGraph), evolución y los mejores
async function episodiosPg(C, box) {
  const p = { ...C.peli, ids: C.ids };
  box.innerHTML = `<div class="cargando"><span class="bobina"></span>Cargando las notas de cada episodio…</div>`;
  const d = await episodiosDe(p);
  if (!C.vivo()) return;
  const c = d && cifrasEpisodios(d), sg = urlSeriesGraph(p, d && d.tm);
  const enlaceSG = sg ? `<a class="ext ep-sg" href="${esc(sg)}" target="_blank" rel="noopener">${logoWeb("SG", "#4b3fd8")}Ver en SeriesGraph</a>` : "";
  if (!c) { box.innerHTML = `<div class="empty"><div class="h2">Sin notas de episodios</div>${STATIC ? "El gráfico de episodios se hace en Filora del PC." : "IMDb no tiene notas de sus episodios."}${enlaceSG ? `<div style="margin-top:14px">${enlaceSG}</div>` : ""}</div>`; return; }
  const maxE = Math.max(...c.T.map((t) => Math.max(...t.eps.map((e) => e.e))));
  const celda = (t, n) => { const e = t.eps.find((x) => x.e === n); return e ? `<td>${enlaceEp({ ...e, s: t.n }, `<span class="ep-c" style="background:${scoreColor(e.v)}">${fmt1(e.v)}</span>`)}</td>` : `<td></td>`; };
  // evolución: un punto por episodio, en orden, con la media de cada temporada
  const W = 1000, H = 220, pad = 26, N = c.todos.length, lo = Math.max(0, Math.floor(Math.min(...c.todos.map((e) => e.v))) - 0.5);
  const x = (i) => pad + (N > 1 ? (i / (N - 1)) * (W - 2 * pad) : (W - 2 * pad) / 2), y = (v) => H - pad - ((v - lo) / (10 - lo)) * (H - 2 * pad);
  let i0 = 0;
  const tramos = c.T.map((t) => { const a = i0; i0 += t.eps.length; return { t, a, b: i0 - 1 }; });
  const svg = `<svg class="ep-graf" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Nota de cada episodio">
    ${[lo, (lo + 10) / 2, 10].map((v) => `<line x1="${pad}" x2="${W - pad}" y1="${y(v)}" y2="${y(v)}" class="ep-eje"/><text x="2" y="${y(v) + 4}" class="ep-txt">${fmt1(v)}</text>`).join("")}
    ${tramos.map(({ t, a, b }, k) => `<g class="ep-tramo${k % 2 ? " par" : ""}"><rect x="${x(a) - 4}" y="${pad / 2}" width="${Math.max(8, x(b) - x(a) + 8)}" height="${H - pad}" class="ep-fondo"/>
      <line x1="${x(a)}" x2="${x(b)}" y1="${y(t.m)}" y2="${y(t.m)}" class="ep-media" style="stroke:${scoreColor(t.m)}"/>
      <polyline points="${t.eps.map((e, j) => `${x(a + j).toFixed(1)},${y(e.v).toFixed(1)}`).join(" ")}" class="ep-linea-g"/>
      ${t.eps.map((e, j) => `<circle cx="${x(a + j).toFixed(1)}" cy="${y(e.v).toFixed(1)}" r="4" style="fill:${scoreColor(e.v)}" data-tip="${esc(tipEp({ ...e, s: t.n }))}"/>`).join("")}
      <text x="${((x(a) + x(b)) / 2).toFixed(1)}" y="${H - 6}" class="ep-txt" text-anchor="middle">T${t.n}</text></g>`).join("")}</svg>`;
  const cifra = (k, v, sub) => `<div class="pgq-c"><small>${k}</small><b>${v}</b>${sub ? `<span>${sub}</span>` : ""}</div>`;
  box.innerHTML = `<div class="ep-pg">
    <div class="pgq-cifras ep-cifras">
      ${cifra("Episodios", fmtInt(c.todos.length), plural(c.T.length, "temporada", "temporadas"))}
      ${cifra("Media en IMDb", fmt1(c.media), c.tendencia ? `${c.tendencia}${c.T.length > 1 ? ` (${c.dif > 0 ? "+" : ""}${fmt1(c.dif)} de la primera a la última)` : ""}` : "")}
      ${c.T.length > 1 ? cifra("Mejor temporada", `T${c.mejorT.n}`, `media ${fmt1(c.mejorT.m)}`) : ""}
      ${cifra("Mejor episodio", fmt1(c.mejor.v), esc(nomEp(c.mejor)))}
      ${c.peor !== c.mejor ? cifra("Peor episodio", fmt1(c.peor.v), esc(nomEp(c.peor))) : ""}
    </div>
    <section><div class="sub">Cada episodio, temporada a temporada</div>
      <div class="ep-rej-w"><table class="ep-rej"><thead><tr><th></th>${c.T.map((t) => `<th>T${t.n}</th>`).join("")}</tr></thead>
        <tbody>${Array.from({ length: maxE }, (_, k) => `<tr><th>E${k + 1}</th>${c.T.map((t) => celda(t, k + 1)).join("")}</tr>`).join("")}</tbody>
        <tfoot><tr><th>Media</th>${c.T.map((t) => `<td><span class="ep-c ep-m" style="background:${scoreColor(t.m)}">${fmt1(t.m)}</span></td>`).join("")}</tr></tfoot></table></div></section>
    <section><div class="sub">Cómo evoluciona</div>${svg}</section>
    <section><div class="sub">Los ${Math.min(10, c.top.length)} mejores episodios</div><ol class="ep-top">${c.top.map((e) => `<li>${enlaceEp(e, `${scoreBadge(e.v)}<span class="ep-n">${esc(nomEp(e))}</span><small>${e.n ? votos(e.n) : ""}</small>`)}</li>`).join("")}</ol></section>
    <p class="dim ep-fuente">Notas de los usuarios de IMDb (datos oficiales, se renuevan cada semana)${d.temporadas.some((t) => t.eps.some((e) => e.t)) ? "; títulos de TMDb" : ""}. ${enlaceSG}</p>
  </div>`;
}

// en la ficha (rápida o página): el resumen por temporadas cuando llegan los datos
async function cargarEpisodios(box, p, o = {}) {
  if (!box) return;
  const sg = urlSeriesGraph(p);
  if (sg) box.innerHTML = episodiosResumenHTML(null, p, o);
  const d = await episodiosDe(p);
  if (!box.isConnected || (o.vivo && !o.vivo())) return;
  box.innerHTML = episodiosResumenHTML(d, p, o);
  if (d && o.alContar) o.alContar(d.temporadas.reduce((s, t) => s + t.eps.length, 0));
}
