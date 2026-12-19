// Notas de una película en FilmAffinity, Letterboxd, SensaCine y Metacritic, leídas de sus páginas públicas,
// y de TMDb por su API oficial (variable TMDB_KEY). IMDb no deja: su nota sale de sus datos oficiales.
// Cada web se consulta a la vez y con un límite de tiempo; si una falla, se omite.

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Safari/537.36";
const num = (s) => (s == null ? null : +String(s).replace(",", "."));

async function pagina(url, intentos = 2) {
  for (let i = 1; ; i++) {
    try { return await pagina1(url); } catch (e) { if (i >= intentos) throw e; await new Promise((r) => setTimeout(r, 1200)); }
  }
}
async function pagina1(url) {
  const r = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "es-ES,es;q=0.9,en;q=0.8" }, signal: AbortSignal.timeout(7000) });
  if (!r.ok) throw new Error(`${r.status}`);
  return r.text();
}

const desHTML = (t) => t.replace(/<[^>]+>/g, " ").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ");
export function sinopsisFA(h) {
  const m = /itemprop="description"[^>]*>([\s\S]*?)<\//.exec(h) || /<dt>Sinopsis<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/.exec(h);
  if (!m) return null;
  const t = desHTML(m[1]).replace(/\(\s*FILMAFFINITY\s*\)/gi, "").replace(/\s+/g, " ").trim();
  return t || null;
}
export function leerFA(h) {
  const v = /itemprop="ratingValue" content="([\d.,]+)"/.exec(h) || /id="movie-rat-avg"[^>]*>\s*([\d.,]+)/.exec(h);
  const n = /itemprop="ratingCount" content="(\d+)"/.exec(h) || /id="movie-count-rat"[^>]*>[^\d]*([\d.]+)/.exec(h);
  const sinopsis = sinopsisFA(h);
  if (!v) return sinopsis ? { sinopsis } : null;
  return { v: num(v[1]), n: n ? +n[1].replace(/\./g, "") : null, ...(sinopsis ? { sinopsis } : {}) };
}
// aggregateRating del JSON-LD (Metacritic lo trae con el Metascore y el número de críticas)
export function ldRating(h) {
  for (const m of h.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      const d = JSON.parse(m[1]);
      for (const x of Array.isArray(d) ? d : [d]) if (x && x.aggregateRating && x.aggregateRating.ratingValue != null) return x.aggregateRating;
    } catch (e) { /* otro bloque */ }
  }
  return null;
}
export function leerMC(h) {
  const r = ldRating(h);
  if (!r) return null;
  const n = r.reviewCount || r.ratingCount;
  return { v: Math.round(+r.ratingValue), n: n ? +n : null };
}
// TMDb por su API v3 (clave de API corta o token de lectura largo): nota, votos y sinopsis en español
export async function tmdbPeli(tm) {
  const k = (typeof process !== "undefined" && process.env && process.env.TMDB_KEY || "").trim();
  if (!k || !/^(tv:)?\d{1,9}$/.test(String(tm || ""))) return null;
  const u = new URL(/^tv:/.test(tm) ? `https://api.themoviedb.org/3/tv/${String(tm).slice(3)}` : `https://api.themoviedb.org/3/movie/${tm}`);
  u.searchParams.set("language", "es-ES");
  const h = { Accept: "application/json" };
  if (k.length > 40) h.Authorization = `Bearer ${k}`; else u.searchParams.set("api_key", k);
  const r = await fetch(u, { headers: h, signal: AbortSignal.timeout(7000) });
  if (!r.ok) throw new Error(`${r.status}`);
  const d = await r.json(), n = +d.vote_count || 0;
  return { v: n ? Math.round(+d.vote_average * 100) / 100 : null, n: n || null, sinopsis: (d.overview || "").trim() || null };
}
export function leerLB(h) {
  const v = /"ratingValue":([\d.]+)/.exec(h);
  const n = /"ratingCount":(\d+)/.exec(h);
  return v ? { v: Math.round(num(v[1]) * 100) / 100, n: n ? +n[1] : null } : null;
}
export function leerRT(h) {
  const c = /"criticsScore":\{[^}]*?"score":"(\d+)"/.exec(h);
  const p = /"audienceScore":\{[^}]*?"score":"(\d+)"/.exec(h);
  return c || p ? { critica: c ? +c[1] : null, publico: p ? +p[1] : null } : null;
}
export function leerSC(h) {
  // en la cabecera de la ficha: «Medios 3,9 … Usuarios 4,4 …»
  const t = h.slice(0, 400000).replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const m = /\bMedios (\d,\d)\b/.exec(t), u = /\bUsuarios (\d,\d)\b/.exec(t);
  return m || u ? { prensa: m ? num(m[1]) : null, usuarios: u ? num(u[1]) : null } : null;
}

const limpio = (s, rx) => (s && rx.test(s) ? s : null);

export async function notasExternas({ fa, lb, ac, mc, tm }) {
  fa = limpio(fa, /^\d{3,7}$/); lb = limpio(lb, /^[a-z0-9-]{1,120}$/); ac = limpio(ac, /^s?\d{2,10}$/); // «s…»: serie de SensaCine
  mc = limpio(mc, /^(movie|tv)\/[a-z0-9-]{1,120}$/); tm = limpio(tm, /^(tv:)?\d{1,9}$/); // series: «tv/…» y «tv:…»
  const tareas = {
    fa: fa && pagina(`https://www.filmaffinity.com/es/film${fa}.html`).then(leerFA),
    lb: lb && pagina(`https://letterboxd.com/film/${lb}/`).then(leerLB),
    sc: ac && pagina(/^s/.test(ac) ? `https://www.sensacine.com/series/serie-${ac.slice(1)}/` : `https://www.sensacine.com/peliculas/pelicula-${ac}/`).then(leerSC),
    mc: mc && pagina(`https://www.metacritic.com/${mc}/`).then(leerMC),
    tm: tm && process.env.TMDB_KEY && tmdbPeli(tm),
  };
  const out = {};
  await Promise.all(Object.entries(tareas).map(async ([k, t]) => {
    if (!t) return;
    try { const v = await t; if (v) out[k] = v; } catch (e) { /* esa web no responde: se omite */ }
  }));
  out.completo = Object.entries(tareas).every(([k, t]) => !t || out[k]);
  if (!process.env.TMDB_KEY) out.sinTmdb = true; // sin clave: la app no reintenta TMDb
  // la sinopsis en español va aparte: la de FilmAffinity y, si no, la de TMDb
  const sinopsis = (out.fa && out.fa.sinopsis) || (out.tm && out.tm.sinopsis) || null;
  if (out.fa) { delete out.fa.sinopsis; if (out.fa.v == null) delete out.fa; }
  if (out.tm) { delete out.tm.sinopsis; if (out.tm.v == null) delete out.tm; }
  if (sinopsis) out.sinopsis = sinopsis;
  return out;
}

// Póster desde el buscador público de IMDb (sin clave). Con id IMDb es exacto; si no, busca
// por título y se queda con la película del año más cercano. Devuelve { poster, imdb } o {}.
export function elegirPosterImdb(d, { imdb, anio } = {}) {
  const pelis = (d || []).filter((x) => x.i && x.i.imageUrl && /^tt/.test(x.id || "") && (!x.qid || /movie|tvMovie|short|video/i.test(x.qid)));
  const m = (imdb && pelis.find((x) => x.id === imdb)) || (!imdb && pelis.find((x) => !anio || !x.y || Math.abs(x.y - anio) <= 1));
  if (!m) return {};
  return { poster: m.i.imageUrl.replace(/\._V1_.*\.jpg$/, "._V1_SX342.jpg"), imdb: m.id };
}
export async function posterImdb({ imdb, titulo, anio } = {}) {
  const q = imdb && /^tt\d+$/.test(imdb) ? imdb : String(titulo || "").trim().toLowerCase().slice(0, 80);
  if (!q) return {};
  const r = await fetch(`https://v3.sg.media-imdb.com/suggestion/x/${encodeURIComponent(q)}.json`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(5000) });
  if (!r.ok) return {};
  return elegirPosterImdb((await r.json()).d, { imdb: imdb && /^tt\d+$/.test(imdb) ? imdb : null, anio: anio ? +anio : null });
}

// Buscador de IMDb: entiende títulos en español aunque no sean exactos ("crepusculo amanecer parte 2").
export function limpiarImdb(d) {
  return (d || []).filter((x) => /^tt/.test(x.id || "") && (!x.qid || /movie|tvMovie|short|video/i.test(x.qid))).slice(0, 8).map((x) => ({
    imdb: x.id, titulo: x.l, anio: x.y || null, reparto: x.s || "",
    poster: x.i && x.i.imageUrl ? x.i.imageUrl.replace(/\._V1_.*\.jpg$/, "._V1_SX342.jpg") : null,
  }));
}
const OFICIOS = { Director: "Dirección", Actor: "Actor", Actress: "Actriz", Writer: "Guion", Producer: "Producción", Composer: "Música", Cinematographer: "Fotografía", Editor: "Montaje" };
export function personasImdb(d) {
  return (d || []).filter((x) => /^nm/.test(x.id || "")).slice(0, 8).map((x) => {
    const [oficio, ...obra] = String(x.s || "").split(", ");
    return { imdb: x.id, nombre: x.l, desc: [OFICIOS[oficio] || oficio, obra.join(", ")].filter(Boolean).join(" · "),
      foto: x.i && x.i.imageUrl ? x.i.imageUrl.replace(/\._V1_.*\.jpg$/, "._V1_UX240.jpg") : null };
  });
}
async function sugerenciasImdb(q) {
  q = String(q || "").trim().toLowerCase().slice(0, 80);
  if (q.length < 2) return [];
  const r = await fetch(`https://v3.sg.media-imdb.com/suggestion/x/${encodeURIComponent(q)}.json`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(5000) });
  return r.ok ? (await r.json()).d || [] : [];
}
export async function buscarImdb(q) { return limpiarImdb(await sugerenciasImdb(q)); }
// películas y personas a la vez (buscador de la web)
export function seriesImdb(d) {
  return (d || []).filter((x) => /^tt/.test(x.id || "") && /tvSeries|tvMiniSeries/.test(x.qid || "")).slice(0, 8).map((x) => ({
    imdb: x.id, titulo: x.l, anios: String(x.yr || x.y || "").replace("-", "–"), tipo: /Mini/.test(x.qid) ? "Miniserie" : "Serie", reparto: x.s || "",
    poster: x.i && x.i.imageUrl ? x.i.imageUrl.replace(/\._V1_.*\.jpg$/, "._V1_SX342.jpg") : null,
  }));
}
export async function buscarTodoImdb(q) { const d = await sugerenciasImdb(q); return { pelis: limpiarImdb(d), personas: personasImdb(d), series: seriesImdb(d) }; }

// Taquilla y presupuesto desde Box Office Mojo (mismo lector que tools/taquilla.py).
export function leerTaquilla(h) {
  const decod = (s) => s.replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
  const t = decod(h.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
  const num = (rx) => { const m = rx.exec(t); return m ? +m[1].replace(/[^\d]/g, "") : null; };
  const out = {
    // formato nuevo de Box Office Mojo (dic-2026): «Worldwide (all releases) $X Domestic (20.5%) $Y … Budget: $Z»
    domestica: num(/All Releases Domestic (?:\( ?[\d.<–-]+% ?\) )?(\$[\d,]+)/) ?? num(/Worldwide \(all releases\) \$[\d,]+ Domestic (?:\( ?[\d.<–-]+% ?\) )?(\$[\d,]+)/),
    internacional: num(/International (?:\( ?[\d.<–-]+% ?\) )?(\$[\d,]+)/),
    mundial: num(/Worldwide \(all releases\) (\$[\d,]+)/) ?? num(/Worldwide (\$[\d,]+)/),
    apertura: num(/Domestic Opening (\$[\d,]+)/),
    presupuesto: num(/Budget:? (\$[\d,]+)/),
  };
  const r = Object.fromEntries(Object.entries(out).filter(([, v]) => v));
  // países: tablas «Región | # Releases | Lifetime Gross | Rank» → {país en inglés: total} (sin «Domestic»)
  const celdas = (f) => [...f.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((m) => decod(m[1].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim());
  const paises = {};
  for (const [, tabla] of h.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/g)) {
    const filas = [...tabla.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => m[1]);
    const cab = filas.length ? celdas(filas[0]) : [];
    // antiguo: una tabla por región «Región | # Releases | Lifetime Gross | Rank»; nuevo: una sola «Area | Region | # Releases | Lifetime Gross | …»
    const iG = cab.slice(1, 4).join("|") === "# Releases|Lifetime Gross|Rank" ? 2 : cab[0] === "Area" ? cab.indexOf("Lifetime Gross") : -1;
    if (iG < 0) continue;
    for (const f of filas.slice(1)) { const c = celdas(f); if (c.length > iG && c[iG].includes("$") && c[0] !== "Domestic") paises[c[0]] = +c[iG].replace(/[^\d]/g, ""); }
  }
  if (Object.keys(r).length) r.paises = paises;
  return r;
}
export async function taquillaImdb(imdb) {
  if (!/^tt\d+$/.test(imdb || "")) return {};
  const r = await fetch(`https://www.boxofficemojo.com/title/${imdb}/`, { headers: { "User-Agent": UA, "Accept-Language": "en-US" }, signal: AbortSignal.timeout(8000) });
  return r.ok ? leerTaquilla(await r.text()) : {};
}
