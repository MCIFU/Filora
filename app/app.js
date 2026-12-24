/* ============================================================
   Filora · app
   ============================================================ */
"use strict";

// ---------------------------------------------------------------- utilidades
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// (norm se llama decenas de miles de veces con los mismos títulos en cada página: se recuerda el resultado)
const NORM = new Map();
const normSin = (s) => String(s ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const norm = (s) => {
  const k = String(s ?? "");
  let r = NORM.get(k);
  if (r === undefined) { if (NORM.size > 60000) NORM.clear(); NORM.set(k, (r = normSin(k))); }
  return r;
};
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// un formateador por tipo de cifra: toLocaleString con opciones crea uno nuevo en cada llamada (~20 veces más lento)
const NF1 = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const NF2 = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const NF0 = new Intl.NumberFormat("es-ES", { useGrouping: "always" });
const fmt1 = (v) => (v == null ? "–" : NF1.format(Number(v)));
const porEs = new Intl.Collator("es").compare; // orden alfabético: localeCompare(x, "es") crea un comparador en cada comparación
const fmt2 = (v) => NF2.format(Number(v));
const fmtInt = (v) => NF0.format(Math.round(v)).replace(/,/g, ".");
const money = (v) => {
  if (v == null) return "–";
  if (v >= 1e9) return `$${(v / 1e9).toLocaleString("es-ES", { maximumFractionDigits: 2 })} mil M`;
  if (v >= 1e6) return `$${(v / 1e6).toLocaleString("es-ES", { maximumFractionDigits: 1 })} M`;
  return `$${fmtInt(v)}`;
};
// Personalizar · títulos: en español (por defecto) u originales en toda la app (solo lo que se ve; los datos no cambian)
const tit = (x) => (x && typeof prefs === "function" && prefs().titulos === "original" && (x.tituloOriginal || x.original || x.o)) || (x && x.titulo) || "";
const splitDir = (d) => String(d || "").split(" / ").map((x) => x.trim()).filter(Boolean);
const todayISO = () => new Date().toISOString().slice(0, 10);
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const fechaLarga = (iso) => { const d = new Date(iso + "T12:00:00"); return `${d.getDate()} de ${MESES[d.getMonth()]}`; };
const diaSemana = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("es-ES", { weekday: "long" });

const GENEROS = ["Acción", "Aventura", "Animación", "Ciencia ficción", "Comedia", "Crimen", "Drama", "Fantasía", "Terror", "Thriller", "Romance", "Musical", "Bélico", "Western", "Superhéroes", "Misterio", "Biográfico", "Histórico", "Familiar", "Documental"];
const GEN_HUE = { "Acción": 12, "Aventura": 32, "Animación": 190, "Ciencia ficción": 210, "Comedia": 48, "Crimen": 350, "Drama": 260, "Fantasía": 285, "Terror": 0, "Thriller": 225, "Romance": 330, "Musical": 305, "Bélico": 80, "Western": 25, "Superhéroes": 200, "Misterio": 240, "Biográfico": 160, "Histórico": 38, "Familiar": 140, "Documental": 170 };
const GEN_FRASE = { "Acción": "el cine de acción", "Aventura": "las aventuras", "Animación": "la animación", "Ciencia ficción": "la ciencia ficción", "Comedia": "la comedia", "Crimen": "el cine criminal", "Drama": "el drama", "Fantasía": "la fantasía", "Terror": "el terror", "Thriller": "el thriller", "Romance": "el cine romántico", "Musical": "el musical", "Bélico": "el cine bélico", "Western": "el western", "Superhéroes": "los superhéroes", "Misterio": "el misterio", "Biográfico": "los biopics", "Histórico": "el cine histórico", "Familiar": "el cine familiar", "Documental": "el documental" };
const frase = (g) => GEN_FRASE[g] || g.toLowerCase();
const PLATAFORMAS = ["Netflix", "Prime Video", "Disney+", "Max", "Movistar Plus+", "Filmin", "SkyShowtime", "Apple TV+", "RTVE Play", "Atresplayer"];

const ICONS = {
  listadd: '<path d="M3 6h13M3 12h13M3 18h8"/><path d="M18 14v7M14.5 17.5h7"/>',
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
  film: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 3v18M17 3v18M3 7.5h4M3 12h18M3 16.5h4M17 7.5h4M17 16.5h4"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 16v-5M12 16V8M17 16V7"/>',
  chevup: '<path d="M6 15l6-6 6 6"/>',
  chevdown: '<path d="M6 9l6 6 6-6"/>',
  chevleft: '<path d="M15 6l-6 6 6 6"/>',
  chevright: '<path d="M9 6l6 6-6 6"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  calendar: '<rect x="3" y="4.5" width="18" height="16.5" rx="2"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  tv: '<rect x="2.5" y="6" width="19" height="13" rx="2"/><path d="m8 2.5 4 3.5 4-3.5"/>',
  settings: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  check: '<path d="m5 12 5 5L20 7"/>',
  grid: '<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin: '<path d="M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
  ticket: '<path d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z"/><path d="M14 7v10" stroke-dasharray="2 2"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  eyeoff: '<path d="M3 3l18 18M10.6 5.1A9.8 9.8 0 0 1 12 5c5 0 9 4.5 10 7-.4 1-1.2 2.3-2.4 3.5M6.2 6.2C4.2 7.6 2.8 9.6 2 12c1 2.5 5 7 10 7 1.8 0 3.4-.5 4.8-1.3"/>',
  play: '<circle cx="12" cy="12" r="9"/><path d="m10 8.5 5 3.5-5 3.5z"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.4-5.5 6.5-5.5s5.5 2 6.5 5.5"/><path d="M15.5 4.8a3.5 3.5 0 0 1 0 6.4M18 14.8c1.8.8 3 2.6 3.5 5.2"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
};
const icon = (n, fill = false) => `<span class="i"><svg viewBox="0 0 24 24" fill="${fill ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[n] || ""}</svg></span>`;

// color de la nota (Personalizar › Colores): «clasico» rojo → ámbar → verde, «sobrio» gris → dorado, «daltonico» naranja ↔ azul
function scoreColor(n) {
  if (n == null) return "var(--surface-3)";
  const modo = typeof prefs === "function" ? prefs().colNotas : "";
  if (modo === "sobrio") { const t = clamp(n / 10, 0, 1); return `hsl(43 ${Math.round(t ** 1.6 * 82)}% ${Math.round(50 + t * 6)}%)`; }
  if (modo === "daltonico") { const d = clamp(Math.abs(n - 5.5) / 4.5, 0, 1); return `hsl(${n < 5.5 ? 28 : 208} ${Math.round(12 + d * 68)}% ${Math.round(62 - d * 4)}%)`; }
  const h = n < 5 ? (350 + (n / 5) * 54) % 360 : 44 + ((n - 5) / 5) * 102;
  return `hsl(${h.toFixed(0)} ${n < 5 ? 72 : 64}% ${n < 5 ? 60 : 57}%)`;
}
// cómo se ve tu nota (Personalizar › Formas): número, número en círculo, con barra o estrellas (sobre 5)
function scoreBadge(n, cls = "") {
  if (n == null) return `<span class="score none ${cls}">–</span>`;
  const e = typeof prefs === "function" ? prefs().notaEstilo : "";
  if (e === "estrellas") return `<span class="score est ${cls}" style="--c:${scoreColor(n)};--p:${clamp(n * 10, 0, 100)}%" aria-label="${fmtNota(n)}" title="${fmtNota(n)}"><i>★★★★★</i></span>`;
  if (e === "barra") return `<span class="score barra ${cls}" style="--c:${scoreColor(n)};--p:${clamp(n * 10, 0, 100)}%">${fmtNota(n)}<i></i></span>`;
  return `<span class="score ${e === "circulo" ? "circ " : ""}${cls}" style="--c:${scoreColor(n)}">${fmtNota(n)}</span>`;
}
// escala en la que ves y escribes tus notas (Personalizar): por dentro siempre se guardan de 0 a 10 con un decimal
const escalaNota = () => (typeof prefs === "function" && prefs().escala) || "10d";
function fmtNota(n) {
  if (n == null) return "–";
  const e = escalaNota();
  if (e === "10") return String(Math.round(n));
  if (e === "5") return (Math.round(n) / 2).toLocaleString("es-ES", { maximumFractionDigits: 1 });
  return fmt1(n);
}
const rangoNota = () => ({ "10": "0–10", "5": "0–5 (con medias)" }[escalaNota()] || "0–10");
function leerNota(txt) { // lo que escribes, en tu escala → 0–10 con un decimal
  const v = parseFloat(String(txt || "").replace(",", "."));
  if (!isFinite(v)) return null;
  const e = escalaNota();
  if (e === "5") return clamp(Math.round(v * 2), 0, 10);
  if (e === "10") return clamp(Math.round(v), 0, 10);
  return Math.round(clamp(v, 0, 10) * 10) / 10;
}
const notaParaCampo = (n) => (n == null ? "" : escalaNota() === "5" ? String(n / 2).replace(".", ",") : escalaNota() === "10" ? String(Math.round(n)) : String(n).replace(".", ","));
function veredicto(n) {
  if (n == null) return "Sin nota";
  if (n >= 9.5) return "Obra maestra absoluta";
  if (n >= 9) return "Obra maestra";
  if (n >= 8) return "Excelente";
  if (n >= 7) return "Muy buena";
  if (n >= 6) return "Buena";
  if (n >= 5) return "Pasable";
  if (n >= 4) return "Floja";
  if (n >= 2.5) return "Mala";
  return "Horrible";
}
function ring(pct) {
  const r = 10, c = 2 * Math.PI * r;
  return `<svg class="ring" viewBox="0 0 26 26"><circle cx="13" cy="13" r="${r}" fill="none" stroke-width="3" style="stroke:rgba(var(--fg-rgb),.12)"/><circle cx="13" cy="13" r="${r}" fill="none" stroke="${pct >= 75 ? "#3ddc84" : pct >= 55 ? "var(--bombilla)" : "#94867a"}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${(c * pct) / 100} ${c}" transform="rotate(-90 13 13)"/></svg>`;
}
const matchTag = (pct, crit) => { const nv = nivelAfinidad(pct, crit); return `<span class="match nivel-${nv.cls}" data-tip="${nv.txt} · ${pct} % de que te guste">${ring(pct)}${pct}%</span>`; };

function posterHTML(item, big = false) {
  const g = (item.generos || [])[0];
  const h = GEN_HUE[g] ?? 40;
  const ph = `<div class="ph" style="--h:${h}"><b>${esc(tit(item))}</b><span>${esc(item.anio || "")}</span></div>`;
  if (!item.poster) return ph;
  return `<img src="${esc(item.poster)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.outerHTML=this.nextElementSibling.innerHTML"><template>${ph}</template>`;
}

// enlaces a tus webs de referencia
function extLinks(p) {
  const ids = p.ids || {};
  const q = encodeURIComponent(p.titulo);
  const qo = encodeURIComponent(p.tituloOriginal || p.titulo);
  const qy = encodeURIComponent(`${p.tituloOriginal || p.titulo} ${p.anio || ""}`.trim());
  return [
    { n: "FilmAffinity", c: "#1d4d8c", l: "FA", u: ids.filmaffinity ? `https://www.filmaffinity.com/es/film${ids.filmaffinity}.html` : `https://www.filmaffinity.com/es/search.php?stext=${q}` },
    { n: "IMDb", c: "#c9a200", l: "IMDb", u: ids.imdb ? `https://www.imdb.com/es-es/title/${ids.imdb}/` : `https://www.imdb.com/es-es/find/?q=${qy}` },
    { n: "SensaCine", c: "#e30613", l: "SC", u: ids.allocine ? (/^s/.test(ids.allocine) ? `https://www.sensacine.com/series/serie-${ids.allocine.slice(1)}/` : `https://www.sensacine.com/peliculas/pelicula-${ids.allocine}/`) : `https://www.sensacine.com/buscar/?q=${q}` },
    { n: "Letterboxd", c: "#202830", l: "LB", u: ids.letterboxd ? `https://letterboxd.com/film/${ids.letterboxd}/` : `https://letterboxd.com/search/films/${qo}/` },
    { n: "Metacritic", c: "#001b36", l: "MC", u: ids.metacritic ? `https://www.metacritic.com/${ids.metacritic}/` : `https://www.metacritic.com/search/${qo}/?category=${p.serie ? 1 : 2}` },
    { n: "TMDb", c: "#0d253f", l: "TMDb", u: ids.tmdb ? (/^tv:/.test(ids.tmdb) ? `https://www.themoviedb.org/tv/${ids.tmdb.slice(3)}?language=es-ES` : `https://www.themoviedb.org/movie/${ids.tmdb}?language=es-ES`) : `https://www.themoviedb.org/search/${p.serie ? "tv" : "movie"}?query=${qo}&language=es-ES` },
    { n: "JustWatch", c: "#e7b32a", l: "JW", u: `https://www.justwatch.com/es/buscar?q=${q}` },
  ];
}
// Logos oficiales de cada web (app/img/logos); si no hay, la sigla sobre su color.
const LOGOS = { FA: "filmaffinity", IMDb: "imdb", RT: "rottentomatoes", SC: "sensacine", LB: "letterboxd", JW: "justwatch", MC: "metacritic", TMDb: "tmdb" };
const logoWeb = (sigla, color) => LOGOS[sigla]
  ? `<img class="logo logo-img" src="img/logos/${LOGOS[sigla]}.png" alt="" width="30" height="30" loading="lazy">`
  : `<span class="logo" style="background:${color}">${sigla}</span>`;
// sinNotas: sin las 6 webs de notas (la ficha ya las enseña arriba con su nota y su enlace)
const WEBS_NOTA = ["FilmAffinity", "IMDb", "SensaCine", "Letterboxd", "Metacritic", "TMDb"];
const linksHTML = (p, sinNotas) => `<div class="links">${extLinks(p).filter((l) => !sinNotas || !WEBS_NOTA.includes(l.n)).map((l) => `<a class="ext" href="${esc(l.u)}" target="_blank" rel="noopener" title="${esc(l.n)}">${logoWeb(l.l, l.c)}${l.n}</a>`).join("")}</div>`;

// ---------------------------------------------------------------- estado + API
const S = {
  db: null, est: null, cat: null, prof: null,
  coll: { q: "", genre: "", decade: "", country: "", saga: "", min: "", sort: "nota", mode: "grid", limit: 120 },
  recs: { genre: "", era: "", hideSeen: true },
  est_: { mode: "lista", filter: "todos", month: null },
  series: { tipo: "" },
};
try { Object.assign(S.coll, JSON.parse(localStorage.getItem("cine.coll") || "{}"), { limit: 120 }); } catch (e) { /* sin storage */ }
const saveUI = () => { try { localStorage.setItem("cine.coll", JSON.stringify({ mode: S.coll.mode, sort: S.coll.sort })); } catch (e) { /* */ } };

// Versión pública (Netlify): sin servidor, lee JSON estáticos y no permite editar.
// Modo PC (servidor local server.py, también detrás de DeployHub en *.localhost) o web publicada
// *.ts.net: el servidor del PC publicado en tu red privada de Tailscale (móvil incluido)
const STATIC = !/^(localhost|[\w-]+\.localhost|127\.0\.0\.1|\[::1\]|[\w-]+\.[\w-]+\.ts\.net)$/.test(location.hostname) || new URLSearchParams(location.search).has("vitrina");
// Dónde está la API: en Vercel, en la propia web; publicada en otro sitio (DeployHub, otro dominio…), la de Vercel
const API = STATIC && !/(^|\.)vercel\.app$/.test(location.hostname) && !/^(127\.0\.0\.1|\[::1\])$/.test(location.hostname)
  ? "https://filora-umber.vercel.app" : "";
const PIN_KEY = "cine.pin";
const getPin = () => { try { return localStorage.getItem(PIN_KEY) || ""; } catch (e) { return ""; } };
// Cuenta de usuario (web publicada): cada uno guarda su propia colección.
const SES_KEY = "filora.sesion";
const getSes = () => { try { return JSON.parse(localStorage.getItem(SES_KEY) || "null"); } catch (e) { return null; } };
const setSes = (s) => { try { s ? localStorage.setItem(SES_KEY, JSON.stringify(s)) : localStorage.removeItem(SES_KEY); } catch (e) { /* */ } };
const ro = () => STATIC && !getPin() && !getSes() && !(typeof nubeActiva === "function" && nubeActiva()); // solo lectura: web publicada sin cuenta, PIN ni GitHub
const authHeaders = () => { const ses = getSes(); return ses ? { Authorization: `Bearer ${ses.token}` } : getPin() ? { "X-Pin": getPin() } : {}; };
document.documentElement.classList.toggle("ro", ro());
// Búsquedas de solo lectura (IMDb, carteles, taquilla, plataformas, notas)
const API_WEB = API; // en el PC las responde server.py (tools/webs.py), sin Vercel
const STATIC_FILES = { cines: "data/cines_es.json", estrenos: "data/estrenos.json", catalogo: "data/catalogo.json", cartelera: "data/cartelera.json" };
const coleccionVacia = () => ({ peliculas: [], series: [], pendientes: [], borrados: {}, estado: { web: true, privada: true } });

// Los guardados en la web van en fila, uno detrás de otro: el servidor reescribe la colección entera en
// cada cambio y dos a la vez se pisaban (se perdían notas, pendientes y lo completado). La lectura de
// la colección también espera su turno, para no traer una versión anterior a lo que acabas de guardar.
let COLA = Promise.resolve();
function enCola(fn) { const r = COLA.then(fn, fn); COLA = r.catch(() => {}); return r; }
// Cambio al instante en pantalla y guardado por detrás; si falla, se avisa y se recarga lo guardado
function cambiarLocal(col, id, cambios) {
  const L = S.db[col] || [], i = L.findIndex((x) => x.id === id);
  if (i >= 0) L[i] = { ...L[i], ...cambios, mod: modNuevo(L[i]) };
  S.prof = null; S.cartIdx = null;
  return L[i];
}
function enFondo(promesa, error = "No se ha podido guardar") {
  return promesa.catch(async (e) => { toast(`${error}: ${e.message}`, "x"); await refreshDB().catch(() => {}); render._keep = true; render(); });
}
// Países escritos siempre igual: «Estados unidos», «EE. UU.», «USA» o «United States» son «Estados Unidos»
// (si no, Filora los cuenta como países distintos). Igual en server.py pais_bonito.
const PAIS_ALIAS = { eeuu: "Estados Unidos", "ee uu": "Estados Unidos", usa: "Estados Unidos", "united states": "Estados Unidos", "united states of america": "Estados Unidos", "estados unidos de america": "Estados Unidos", "estados unidos de norteamerica": "Estados Unidos",
  uk: "Reino Unido", "united kingdom": "Reino Unido", spain: "España", espana: "España", france: "Francia", germany: "Alemania", italy: "Italia", japan: "Japón", japon: "Japón", "south korea": "Corea del Sur", canada: "Canadá", mexico: "México", "new zealand": "Nueva Zelanda", "paises bajos": "Países Bajos", "republica checa": "República Checa" };
const PAIS_MENORES = new Set(["de", "del", "la", "las", "los", "el", "y", "e"]);
function paisBonito(s) {
  if (Array.isArray(s)) return s.map(paisBonito);
  if (typeof s !== "string" || !s.trim()) return s;
  return s.split(/\s*([,/;])\s*/).map((x, i) => {
    if (i % 2) return x === "," || x === ";" ? ", " : " / ";
    const t = x.trim().replace(/\s+/g, " "), k = t.normalize("NFD").replace(/[\u0300-\u036f.]/g, "").toLowerCase().trim();
    if (PAIS_ALIAS[k]) return PAIS_ALIAS[k];
    return t.split(" ").map((w, j) => {
      if (j && PAIS_MENORES.has(w.toLowerCase())) return w.toLowerCase();
      if (w.length > 3 && w === w.toUpperCase()) w = w.toLowerCase(); // «ESTADOS UNIDOS»
      return w.charAt(0).toUpperCase() + w.slice(1);
    }).join(" ");
  }).join("");
}
// Al cargar la colección: países escritos igual y, si algo se guardó mal (un elemento vacío o sin título, una
// nota que no es un número), que no estropee el resto de la página
function normalizarPaises(db) {
  if (db) {
    for (const col of ["peliculas", "pendientes", "series"]) {
      db[col] = (Array.isArray(db[col]) ? db[col] : []).filter((x) => x && x.titulo);
      for (const x of db[col]) if (x.nota != null && typeof x.nota !== "number") x.nota = x.nota !== "" && Number.isFinite(+x.nota) ? +x.nota : null;
    }
    const pf = db.preferencias;
    if (pf && Array.isArray(pf.cines)) pf.cines = pf.cines.filter((c) => c && c.id != null);
  }
  for (const col of ["peliculas", "pendientes", "series"]) for (const x of (db && db[col]) || []) if (x && x.pais) x.pais = paisBonito(x.pais);
  return db;
}
async function api(path, opts = {}) {
  const method = opts.method || "GET";
  if (STATIC && (method !== "GET" || path === "db") && !opts._enCola) return enCola(() => api(path, { ...opts, _enCola: true }));
  if (STATIC) {
    const method = opts.method || "GET";
    // sin Vercel: la colección se lee y se guarda en tu repositorio privado de GitHub (nube.js)
    if (typeof nubeActiva === "function" && nubeActiva() && !getSes() && ((method === "GET" && path === "db") || (method !== "GET" && path !== "demanda"))) {
      const j = await nubeApi(path, opts);
      if (method !== "GET") datosCambiados();
      return j;
    }
    if (path.startsWith("buscar")) return wikiBuscar(decodeURIComponent(path.split("q=")[1] || ""));
    if (method === "GET" && path === "db") {
      try {
        const r = await fetch(`${API}/api/db`, { cache: "no-store", headers: authHeaders() });
        if (r.ok) { const j = await r.json().catch(() => null); if (j && Array.isArray(j.peliculas)) return j; throw new Error("La API de Filora no responde con datos (¿la web está publicada sin su servidor?)"); }
        if (r.status === 401 && getSes()) { setSes(null); document.documentElement.classList.toggle("ro", ro()); toast("Tu sesión ha caducado. Vuelve a entrar", "user"); return api("db"); }
      } catch (e) { /* sin conexión con la API */ }
      return coleccionVacia(); // las colecciones son privadas: sin cuenta no se publica ninguna
    }
    // cartelera y estrenos: cada actualización del robot vuelve a publicar la web en Vercel (sin caché)
    if (method === "GET") {
      const r = await fetch(STATIC_FILES[path] || `data/${path}.json`, { cache: "no-cache" });
      if (!r.ok) throw new Error(`No encuentro los datos (${r.status})`);
      return r.json();
    }
    if (ro()) throw new Error("Entra con tu cuenta para guardar tus películas");
    const r = await fetch(`${API}/api/${path}`, { method, headers: { "Content-Type": "application/json", ...authHeaders() }, body: opts.body ? JSON.stringify(opts.body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) { setSes(null); try { localStorage.removeItem(PIN_KEY); } catch (e) { /* */ } document.documentElement.classList.toggle("ro", ro()); renderChrome(); }
    if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
    datosCambiados();
    return j;
  }
  const r = await fetch(`${API}/api/${path}`, { headers: { "Content-Type": "application/json" }, ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined });
  // Si /api devuelve una página HTML es que nadie ejecuta server.py (p. ej. DeployHub sirviendo archivos estáticos)
  if (!/json/.test(r.headers.get("content-type") || "")) throw Object.assign(new Error("Responde una página, no el servidor de Filora"), { sinServidor: true });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
  if (opts.method && opts.method !== "GET") datosCambiados();
  return j;
}
async function loadAll() {
  const [db, est, cat, cart] = await Promise.all([api("db"), api("estrenos"), api("catalogo"), api("cartelera").catch(() => ({ cines: [] }))]);
  S.db = normalizarPaises(db); S.est = est; S.cat = cat; S.cartTodo = cart; S.prof = null;
  prefsDeCuenta();
  filtrarCartelera(); avisarDemanda(); cargarDirectores();
  if (!ro()) setTimeout(() => calcularAvisos().catch(() => {}), 2500);
  if (!ro()) setTimeout(completarRecientes, 4000);
  if (typeof completarNotasImdb === "function") setTimeout(completarNotasImdb, 1500);
  if (typeof completarNotasWeb === "function") setTimeout(completarNotasWeb, 8000);
}
// ---------------------------------------------------------------- todo al día, solo
// Cualquier cambio (aquí, en otro dispositivo, en el Excel del PC o al sincronizar) recalcula
// tus gustos, estadísticas y recomendaciones y repinta la sección abierta.
const VISTAS_VIVAS = ["inicio", "estadisticas", "gustos", "recomendaciones", "series", "coleccion", "pendientes", "cartelera", "estrenos"];
function repintarSiToca() {
  clearTimeout(repintarSiToca._t);
  repintarSiToca._t = setTimeout(() => {
    const escribiendo = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if (VISTAS_VIVAS.includes(route().name) && $("#modal").hidden && !escribiendo) { render._keep = true; render(); }
  }, 400);
}
function datosCambiados() { S.prof = null; S.cartIdx = null; repintarSiToca(); }
async function comprobarCambios() {
  if (document.hidden || !S.db || comprobarCambios.ocupado) return;
  comprobarCambios.ocupado = true;
  try {
    const db = await api("db");
    const firma = (d) => `${d.actualizado || ""}|${d.peliculas.length}|${d.series.length}|${d.pendientes.length}|${(d.preferencias && d.preferencias.mod) || ""}`;
    if (firma(db) !== firma(S.db)) {
      for (const col of ["peliculas", "pendientes", "series"]) { // lo que aún se está guardando no desaparece
        const prov = (S.db[col] || []).filter((x) => String(x.id).startsWith("tmp"));
        if (prov.length) db[col] = [...(db[col] || []), ...prov];
      }
      S.db = normalizarPaises(db); if (prefsDeCuenta()) render._keep = true; filtrarCartelera(); renderChrome(); datosCambiados();
    } else S.db.estado = db.estado;
  } catch (e) { /* sin conexión: ya se mirará luego */ } finally { comprobarCambios.ocupado = false; }
}
// al volver a la app y cada poco mientras está abierta (en el PC más a menudo: no gasta nada)
addEventListener("focus", () => setTimeout(comprobarCambios, 300));
document.addEventListener("visibilitychange", () => { if (!document.hidden) setTimeout(comprobarCambios, 300); });
setInterval(comprobarCambios, STATIC ? 120e3 : 15e3);

async function refreshDB() { S.db = normalizarPaises(await api("db")); S.prof = null; S.cartIdx = null; filtrarCartelera(); renderChrome(); if (typeof completarNotasImdb === "function") setTimeout(completarNotasImdb, 1500); }

function toast(msg, ic = "check", enlace = null) {
  const t = $("#toast");
  t.innerHTML = `${icon(ic)}<span>${esc(msg)}</span>`;
  t.classList.toggle("toast-aviso", !!enlace);
  t.onclick = enlace ? () => { t.hidden = true; location.hash = enlace; } : null;
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (t.hidden = true), enlace ? 6000 : 3200);
}

// ---------------------------------------------------------------- perfil de gustos
function profile() {
  if (S.prof) return S.prof;
  const P = S.db.peliculas.filter((p) => p.nota != null);
  const mu = mean(P.map((p) => p.nota));
  const agg = (keys, k) => {
    const m = new Map();
    for (const p of P) for (const key of keys(p)) {
      if (key == null || key === "") continue;
      const o = m.get(key) || { key, n: 0, sum: 0, items: [] };
      o.n++; o.sum += p.nota; o.items.push(p);
      m.set(key, o);
    }
    for (const o of m.values()) { o.mean = o.sum / o.n; o.adj = (o.sum + k * mu) / (o.n + k) - mu; }
    return m;
  };
  DESFASE_WEB = medirDesfaseWebs(S.db.peliculas);
  S.prof = {
    P, mu, N: P.length,
    genres: agg((p) => p.generos || [], 6),
    directors: agg((p) => splitDir(p.director), 2),
    countries: agg((p) => [p.pais], 6),
    decades: agg((p) => (p.anio ? [Math.floor(p.anio / 10) * 10] : []), 6),
    sagas: agg((p) => (p.saga ? [p.saga] : []), 3),
    actores: agg((p) => repartoNombres(p).slice(0, 5), 3),
    pend: perfilPendientes(),
    estreno: cuotaEstrenos(P),
  };
  return S.prof;
}
// nombres del reparto: guardado como [{n,q,p}] en tu colección y como «A, B, C» en cartelera y estrenos
const repartoNombres = (it) => (Array.isArray(it.reparto) ? it.reparto.map((x) => (typeof x === "string" ? x : x && x.n)) : String(it.reparto || "").split(/\s*,\s*/)).filter(Boolean);
// tus pendientes dicen lo que tienes ganas de ver: títulos, directores y géneros que se repiten
function perfilPendientes() {
  const L = (S.db.pendientes || []).filter((w) => !w.serie && !String(w.id || "").startsWith("tmp"));
  const titulos = new Set(), dirs = new Map(), gens = new Map();
  for (const w of L) {
    titulos.add(norm(w.titulo)); if (w.ids && w.ids.imdb) titulos.add(w.ids.imdb);
    for (const d of splitDir(w.director)) dirs.set(d, (dirs.get(d) || 0) + 1);
    for (const g of w.generos || []) gens.set(g, (gens.get(g) || 0) + 1);
  }
  return { n: L.length, titulos, dirs, gens };
}
// qué parte de lo que has visto en los dos últimos años eran estrenos (de ese año o el anterior)
function cuotaEstrenos(P) {
  const hace2 = addDays(todayISO(), -730);
  const R = P.filter((p) => { const f = String(p.fechaVisto || p.añadido || "").slice(0, 10); return f >= hace2 && p.anio; });
  if (R.length < 8) return 0;
  return R.filter((p) => p.anio >= +String(p.fechaVisto || p.añadido).slice(0, 4) - 1).length / R.length;
}
// lo que Filora sabe de ti además del modelo: pendientes, actores y cuánto cine de estreno ves
function senalesTuyas(it, pr) {
  let s = 0; const why = [];
  const P = pr.pend || { n: 0, titulos: new Set(), dirs: new Map(), gens: new Map() };
  const enPend = P.titulos.has(norm(it.titulo || "")) || (it.ids && it.ids.imdb && P.titulos.has(it.ids.imdb)) || P.titulos.has((it.ids || {}).imdb) || it.pend;
  if (enPend) { s += 0.9; why.push("La tienes en pendientes: tienes ganas de verla"); }
  else {
    const d = splitDir(it.director).find((x) => P.dirs.get(x));
    if (d) { s += Math.min(0.45, 0.2 * P.dirs.get(d)); why.push(`Tienes en pendientes ${P.dirs.get(d) === 1 ? "otra" : P.dirs.get(d) + ""} de ${d}`); }
    if (P.n >= 6) { const g = (it.generos || []).map((x) => (P.gens.get(x) || 0) / P.n).sort((x, y) => y - x)[0] || 0; if (g >= 0.25) s += 0.25 * Math.min(1, (g - 0.15) / 0.35); }
  }
  // actores que te suelen gustar (con al menos 2 películas tuyas): ya cuentan en el modelo; aquí, el porqué
  const ac = repartoNombres(it).slice(0, 6).map((n) => pr.actores && pr.actores.get(n)).filter((a) => a && a.n >= 2).sort((x, y) => Math.abs(y.adj) - Math.abs(x.adj));
  if (ac.length) {
    if (ac[0].adj > 0.35) why.push(`Sale ${ac[0].key}: le das una media de ${fmt1(ac[0].mean)} (${ac[0].n} películas)`);
    else if (ac[0].adj < -0.45) why.push(`Sale ${ac[0].key}, que no te suele convencer (media ${fmt1(ac[0].mean)})`);
  }
  // si ves mucho cine de estreno, lo reciente te interesa más
  const hoy = new Date().getFullYear();
  if (pr.estreno >= 0.3 && it.anio && it.anio >= hoy - 1) { const x = 0.4 * Math.min(1, (pr.estreno - 0.2) / 0.4); s += x; if (x >= 0.2) why.push("Ves mucho cine de estreno"); }
  return { s: clamp(s, -0.8, 1.4), why };
}

// ---------------------------------------------------------------- predicción de nota
// Cada película se describe con: tu afinidad con sus géneros, su director y su década
// (cuánto se separan tus notas de tu media, con prudencia si hay pocas) y su nota en IMDb.
// El peso de cada cosa se ajusta a TUS notas (regresión ridge), así que el modelo aprende
// si tú vas con el público o a tu aire. Validado tapando cada película y prediciéndola:
// error medio ±0,68 frente a ±0,99 del modelo anterior y ±1,28 de adivinar tu media.
const notaImdb = (x) => (x && (x.imdbNota || x.imdb)) || null; // [nota, votos]
function afinidades(pr, it) {
  const W = [1, 0.7, 0.5];
  let gs = 0, ws = 0, best = null, worst = null;
  (it.generos || []).forEach((g, i) => {
    const a = pr.genres.get(g);
    if (!a || !a.n) return;
    gs += a.adj * (W[i] || 0.4); ws += W[i] || 0.4;
    if (!best || a.adj > best.adj) best = a;
    if (!worst || a.adj < worst.adj) worst = a;
  });
  let dir = null;
  for (const d of splitDir(it.director)) { const a = pr.directors.get(d); if (a && a.n && (!dir || a.adj > dir.adj)) dir = a; }
  const dec = it.anio ? pr.decades.get(Math.floor(it.anio / 10) * 10) : null;
  const pais = it.pais ? pr.countries.get(it.pais) : null;
  // reparto: media de lo que se separan de tu media los actores que ya conoces (de los 5 primeros)
  const ac = pr.actores ? repartoNombres(it).slice(0, 5).map((n) => pr.actores.get(n)).filter((a) => a && a.n) : [];
  return { g: ws ? gs / ws : 0, d: dir ? dir.adj : 0, e: dec && dec.n ? dec.adj : 0, c: pais && pais.n ? pais.adj : 0, a: ac.length ? mean(ac.map((x) => x.adj)) : 0, ac, best, worst, dir, dec, pais };
}
// consenso de la crítica y el público fuera de IMDb (sobre 10): FilmAffinity, Letterboxd, SensaCine (prensa y usuarios),
// Metacritic (crítica de EE. UU., 0-100) y TMDb
function notasCriticaWebs(it) {
  const w = it.notasWeb || {}, v = [];
  const fa = w.fa || (it.faNota && it.faNota[1] >= 30 ? it.faNota : null); // estrenos y cartelera: nota de FilmAffinity del robot
  if (fa) v.push(["fa", fa[0]]);
  if (w.lb) v.push(["lb", w.lb[0] * 2]);
  if (w.sc) { if (w.sc.prensa != null) v.push(["scp", w.sc.prensa * 2]); if (w.sc.usuarios != null) v.push(["scu", w.sc.usuarios * 2]); }
  if (w.mc && w.mc[0] != null) v.push(["mc", w.mc[0] / 10]);
  if (w.tm && w.tm[0] != null && (w.tm[1] || 0) >= 20) v.push(["tm", w.tm[0]]);
  return v;
}
// Cada web puntúa a su manera: FilmAffinity suele dar ~0,6 menos que la media de las demás. Con todas da igual, pero en
// cartelera y estrenos a menudo solo se sabe la de FilmAffinity y salían «peor» de lo que son. Por eso cada web se
// pasa a la escala de la media de todas (desfase medido con tu colección, DESFASE_WEB; si no, estos de partida).
let DESFASE_WEB = { fa: 0.6 };
function medirDesfaseWebs(P) {
  const d = { fa: 0.6 }, acc = {};
  for (const p of P) {
    const v = notasCriticaWebs(p);
    if (v.length < 4) continue;
    const m = mean(v.map(([, x]) => x));
    for (const [k, x] of v) (acc[k] = acc[k] || []).push(m - x);
  }
  for (const [k, L] of Object.entries(acc)) if (L.length >= 20) d[k] = clamp(mean(L), -1.5, 1.5);
  return d;
}
function notaCritica(it) {
  const v = notasCriticaWebs(it);
  if (!v.length) return null;
  // con 4 o más webs la media ya es la de todas; con menos, cada una corregida a esa escala
  return v.length >= 4 ? mean(v.map(([, x]) => x)) : mean(v.map(([k, x]) => x + (DESFASE_WEB[k] || 0)));
}
// la media tal cual (para los textos: «7,1 en FilmAffinity» tiene que ser lo que pone FilmAffinity)
const notaCriticaBruta = (it) => { const v = notasCriticaWebs(it); return v.length ? mean(v.map(([, x]) => x)) : null; };
const esReciente = (it) => { const a = it.anio || (it.fecha ? +String(it.fecha).slice(0, 4) : 0); return a >= new Date().getFullYear() - 1; };
// cuánto sabe Filora de una película para juzgarla (0–1): crítica, IMDb, director y géneros que conoces
function informacion(pr, it, f, rep = reputacion(it, f)) {
  const r = notaImdb(it);
  const nuevo = esReciente(it); // estrenos: aún no han tenido tiempo de juntar votos ni premios, y eso no es «no saber»
  return clamp(0.25 + (notaCritica(it) != null ? 0.25 : 0) + (r ? (r[1] >= 5000 || nuevo ? 0.2 : 0.12) : it.prestigio ? 0.1 : 0)
    + (f.dir && f.dir.n >= 2 ? 0.15 : f.dir ? 0.08 : rep.dir ? 0.1 : 0) + (f.best ? 0.1 : 0) + (it.anio ? 0.05 : 0)
    + (rep.prensa != null ? 0.1 : 0) + (rep.premios || nuevo ? 0.1 : 0), 0, 1);
}
// ---- reputación fuera de tus notas: crítica profesional, premios de la película y del director
// (app/data/directores.json, de la historia de premios: [ganados, nominaciones] por persona)
let DIRECTORES = null;
function cargarDirectores() {
  if (cargarDirectores.p) return cargarDirectores.p;
  return (cargarDirectores.p = fetch("data/directores.json").then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((j) => {
    DIRECTORES = j; S.prof = null; S.cartIdx = null;
    const escribiendo = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if (Object.keys(j).length && $("#modal").hidden && !escribiendo) { render._keep = true; render(); }
  }));
}
const normPersona = (s) => norm(s).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const FESTIVALES = /Cannes|Venecia|Berl[ií]n|San Sebasti|[ÓO]scar|Goya|BAFTA|Globos? de Oro|Cine Europeo|C[ée]sar|Toronto|Sundance|Feroz|Spirit|Gotham|M[áa]laga|Forqu[ée]|Platino|Gaud[íi]/i;
function reputacion(it, f = null) {
  const out = { r: 0, why: [], prensa: null, premios: 0, dir: null };
  // crítica profesional de FilmAffinity (cada crítico: positiva, neutral o negativa)
  const c = it.faCrit;
  if (c && c[0] + c[1] + c[2] >= 3) {
    const t = c[0] + c[1] + c[2];
    out.prensa = (c[0] - c[2]) / t;
    out.r += 0.9 * out.prensa * Math.min(1, t / 6);
    if (out.prensa >= 0.6) out.why.push(`La crítica profesional la aplaude: ${c[0]} de ${t} críticas positivas`);
    else if (out.prensa <= -0.3) out.why.push(`La crítica profesional no la quiere: ${c[2]} de ${t} críticas negativas`);
  }
  // premios y festivales de la película
  const grandes = (it.premios || []).filter((x) => FESTIVALES.test(x));
  if (grandes.length) {
    let pts = 0;
    for (const x of grandes) {
      const gana = !/^\d{4}: [^:]+: \d+ nominaci/.test(x) && !/Secci[óo]n oficial|Selecci[óo]n oficial/i.test(x);
      const noms = +((x.match(/(\d+) nominaci/) || [])[1] || (gana ? 0 : 1));
      pts += (gana ? 0.35 : 0) + Math.min(0.3, 0.06 * noms + (gana ? 0 : 0.06));
    }
    out.premios = grandes.length;
    out.r += Math.min(1.2, pts);
    out.why.push(`Premiada o nominada en ${[...new Set(grandes.map((x) => x.replace(/^\d{4}: /, "").split(":")[0].replace(/^Festival (Internacional )?de |^Premios? (del |de la |de los )?/, "").replace(/ \(.*\)$/, "")))].slice(0, 3).join(", ")}`);
  }
  // el director: premios y nominaciones de su carrera (pesa menos si ya conoces su cine por tus notas)
  if (DIRECTORES && it.director) {
    let g = 0, n = 0, quien = "";
    for (const d of splitDir(it.director)) { const x = DIRECTORES[normPersona(d)]; if (x && x[0] * 3 + x[1] > g * 3 + n) { [g, n] = x; quien = d; } }
    if (g + n) {
      out.dir = { g, n, quien };
      out.r += Math.min(0.9, 0.25 * g + 0.08 * n) * (f && f.dir && f.dir.n >= 2 ? 0.4 : 1);
      if (g + n >= 2) out.why.push(`${quien}: ${g ? `${g} ${g === 1 ? "premio" : "premios"}${n ? " y " : ""}` : ""}${n ? `${n} ${n === 1 ? "nominación" : "nominaciones"}` : ""} en su carrera`);
    }
  }
  return out;
}
function vectorPrediccion(pr, it, f = afinidades(pr, it)) {
  const r = notaImdb(it), c = notaCritica(it), vm = pr.votosMedia ?? 0;
  // si falta IMDb o las webs, la otra hace de las dos (antes, un estreno sin IMDb perdía la mitad de lo que dice la crítica)
  let q = r ? r[0] - pr.imdbMedia : c != null ? c - pr.criticaMedia : 0;
  const h = r || c != null ? 1 : 0;
  // votos en IMDb: lo reciente aún no ha tenido tiempo de juntarlos, así que no cuenta como «poco conocida»
  let v = r && r[1] ? Math.log10(r[1]) - 5 : vm;
  if (esReciente(it)) v = Math.max(v, vm);
  const wq = c != null ? c - pr.criticaMedia : r ? r[0] - pr.imdbMedia : 0, wh = h;
  return [1, f.g, f.d, f.e, f.c, q, h, v * h, wq, wh, f.a];
}
// perfil sin una película (para entrenar sin que cada una «se vea» a sí misma). Solo cambian sus claves: en vez de copiar
// los mapas enteros (miles de actores × cada película), una capa encima; quien lo recibe solo usa .get()
function sinPelicula(pr, p) {
  const quita = (m, keys, k) => {
    const out = new Map();
    for (const key of keys) {
      const o = m.get(key);
      if (!o) continue;
      const n = o.n - 1, sum = o.sum - p.nota;
      out.set(key, n ? { ...o, n, sum, mean: sum / n, adj: (sum + k * pr.mu) / (n + k) - pr.mu } : { ...o, n: 0, sum: 0, mean: pr.mu, adj: 0 });
    }
    return { get: (k) => (out.has(k) ? out.get(k) : m.get(k)) };
  };
  return { ...pr, genres: quita(pr.genres, p.generos || [], 6), directors: quita(pr.directors, splitDir(p.director), 2),
    decades: quita(pr.decades, p.anio ? [Math.floor(p.anio / 10) * 10] : [], 6), countries: quita(pr.countries, [p.pais], 6),
    actores: pr.actores ? quita(pr.actores, repartoNombres(p).slice(0, 5), 3) : pr.actores };
}
function resolver(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let m = i;
    for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[m][i])) m = j;
    [M[i], M[m]] = [M[m], M[i]];
    for (let j = i + 1; j < n; j++) { const f = M[j][i] / M[i][i]; for (let k = i; k <= n; k++) M[j][k] -= f * M[i][k]; }
  }
  const x = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let t = M[i][n]; for (let k = i + 1; k < n; k++) t -= M[i][k] * x[k]; x[i] = t / M[i][i]; }
  return x;
}
function ridge(X, y, lambda) {
  const k = X[0].length, A = Array.from({ length: k }, () => Array(k).fill(0)), b = Array(k).fill(0);
  X.forEach((x, i) => { for (let a = 0; a < k; a++) { b[a] += x[a] * y[i]; for (let c = 0; c < k; c++) A[a][c] += x[a] * x[c]; } });
  for (let a = 1; a < k; a++) A[a][a] += lambda; // ridge: evita pesos exagerados
  const w = resolver(A, b);
  return w.every(Number.isFinite) ? w : null;
}
// Entrena con tus notas y elige la regularización probándolo (validación cruzada en 5 partes):
// guarda el error medio real (pr.cv) para decir cuánto se fía la predicción y calcular la afinidad.
function entrenarModelo(pr) {
  const conImdb = pr.P.filter((p) => notaImdb(p)), conCrit = pr.P.filter((p) => notaCritica(p) != null);
  pr.imdbMedia = conImdb.length ? mean(conImdb.map((p) => notaImdb(p)[0])) : 7;
  pr.criticaMedia = conCrit.length ? mean(conCrit.map(notaCritica)) : 7;
  pr.votosMedia = conImdb.length ? mean(conImdb.map((p) => notaImdb(p)[1] ? Math.log10(notaImdb(p)[1]) - 5 : 0)) : 0;
  const orden = [...pr.P.map((p) => p.nota)].sort((a, b) => a - b);
  pr.umbral = Math.max(6, orden[Math.floor(orden.length * 0.6)] ?? pr.mu); // «te gusta»: por encima de tu percentil 60
  if (pr.N < 30) { pr.cv = { mae: 1.1, rmse: 1.4 }; return null; } // con pocas notas, pesos fijos
  const X = pr.P.map((p) => vectorPrediccion(sinPelicula(pr, p), p)), y = pr.P.map((p) => p.nota);
  let mejor = null;
  for (const lambda of [1, 3, 10, 30]) {
    let ae = 0, se = 0;
    for (let f = 0; f < 5; f++) {
      const tr = X.map((_, i) => i).filter((i) => i % 5 !== f), te = X.map((_, i) => i).filter((i) => i % 5 === f);
      const w = ridge(tr.map((i) => X[i]), tr.map((i) => y[i]), lambda);
      if (!w) { ae = Infinity; break; }
      for (const i of te) { const e = clamp(X[i].reduce((t, x, j) => t + x * w[j], 0), 0, 10) - y[i]; ae += Math.abs(e); se += e * e; }
    }
    if (!mejor || ae < mejor.ae) mejor = { lambda, ae, mae: ae / X.length, rmse: Math.sqrt(se / X.length) };
  }
  const azar = mean(y.map((v) => Math.abs(v - pr.mu)));
  pr.cv = { mae: mejor.mae, rmse: mejor.rmse, lambda: mejor.lambda, azar };
  // calibración: con lo predicho para cada película SIN haberla visto el modelo (5 partes), se ajusta una curva
  // logística que dice, de verdad, qué parte de las películas con esa predicción te gustaron
  const oof = Array(X.length);
  for (let f = 0; f < 5; f++) {
    const tr = X.map((_, i) => i).filter((i) => i % 5 !== f);
    const w = ridge(tr.map((i) => X[i]), tr.map((i) => y[i]), mejor.lambda);
    if (w) for (let i = f; i < X.length; i += 5) oof[i] = clamp(X[i].reduce((t, x, j) => t + x * w[j], 0), 0, 10);
  }
  const pares = oof.map((pp, i) => [pp - pr.umbral, y[i] >= pr.umbral ? 1 : 0]).filter(([d]) => Number.isFinite(d));
  pr.base = mean(pares.map(([, l]) => l));
  pr.calib = logistica(pares);
  // lo mismo que hará predict con cada película, pero sin haberla visto el modelo: para calibrar la crítica y la mezcla
  pr.oofMix = [];
  if (pr.calib) for (let i = 0; i < X.length; i++) {
    const p = pr.P[i]; if (!Number.isFinite(oof[i])) continue;
    const pp = sinPelicula(pr, p), f = afinidades(pp, p), rep = reputacion(p, f);
    pr.oofMix.push({ pTu: probTu(pr, clamp(oof[i] + (typeof ajusteTest === "function" ? ajusteTest(p, pp).s : 0), 0, 10), informacion(pp, p, f, rep)), q: calidadCritica(p, rep), l: y[i] >= pr.umbral ? 1 : 0 });
  }
  pr.calibMix = new Map();
  if (pr.calib) {
    const sig = (d) => 1 / (1 + Math.exp(-(pr.calib.a + pr.calib.b * d)));
    pr.cv.acierto = mean(pares.map(([d, l]) => Number((sig(d) >= 0.5) === (l === 1))));
    pr.cv.aciertoAzar = Math.max(pr.base, 1 - pr.base); // decir siempre lo más frecuente
    const altas = pares.filter(([d]) => sig(d) >= 0.6);
    pr.cv.precisionAltas = altas.length >= 5 ? mean(altas.map(([, l]) => l)) : null;
  }
  return ridge(X, y, mejor.lambda);
}
// regresión logística de una variable (Newton): P(te gusta) = 1 / (1 + e^-(a + b·d)), d = predicción − tu umbral
function logistica(pares) {
  if (pares.length < 30) return null;
  let a = 0, b = 1;
  for (let it = 0; it < 30; it++) {
    let ga = 0, gb = 0, haa = 0.01, hab = 0, hbb = 0.01;
    for (const [d, l] of pares) {
      const p = 1 / (1 + Math.exp(-(a + b * d))), w = p * (1 - p);
      ga += l - p; gb += (l - p) * d; haa += w; hab += w * d; hbb += w * d * d;
    }
    const det = haa * hbb - hab * hab;
    if (!det) break;
    const da = (hbb * ga - hab * gb) / det, db = (haa * gb - hab * ga) / det;
    a += da; b += db;
    if (Math.abs(da) + Math.abs(db) < 1e-6) break;
  }
  return Number.isFinite(a) && Number.isFinite(b) && b > 0 ? { a, b } : null;
}
// Φ: probabilidad normal acumulada (para pasar de «nota prevista ± error» a «probabilidad de que te guste»)
function phi(z) { const t = 1 / (1 + 0.2316419 * Math.abs(z)); const d = 0.3989423 * Math.exp(-z * z / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; }

// Personalizar · «Nunca me recomiendes»: géneros, países y directores vetados (prefs().vetos).
// Una película vetada sale con un 1 % y «No es para ti», y no aparece en Inicio, Para ti, Por ver ni las listas de recomendaciones.
function vetada(it) {
  const V = (typeof prefs === "function" && prefs().vetos) || {};
  if (!it || !((V.generos || []).length + (V.paises || []).length + (V.directores || []).length)) return null;
  const g = (it.generos || []).find((x) => (V.generos || []).includes(x));
  if (g) return g;
  const pais = norm(Array.isArray(it.pais) ? it.pais.join(",") : it.pais || "");
  const p = (V.paises || []).find((x) => pais && pais.includes(norm(x)));
  if (p) return p;
  const dirs = splitDir(it.director || "").map(norm);
  return (V.directores || []).find((x) => dirs.includes(norm(x))) || null;
}

// predicción de nota + motivos para una película que no has visto
function predict(item) {
  const pr = profile();
  const veto = vetada(item);
  if (veto) return { nota: clamp(pr.mu - 2, 0, 10), pct: 1, pctTu: 1, pctCritica: null, info: 0, critica: notaCritica(item), vetada: veto,
    nivel: { n: 0, txt: "No es para ti", cls: "no" }, why: [`Has pedido que no te recomiende «${veto}» (Personalizar)`] };
  if (pr.modelo === undefined) pr.modelo = entrenarModelo(pr);
  const f = afinidades(pr, item);
  const r = notaImdb(item);
  let s;
  if (pr.modelo) s = vectorPrediccion(pr, item, f).reduce((t, x, i) => t + x * pr.modelo[i], 0);
  else {
    s = pr.mu + 1.5 * f.g + 0.6 * f.d + 0.8 * f.e;
    if (r) s += 0.5 * (r[0] - pr.imdbMedia);
    else if (item.prestigio) s += 0.45 * (item.prestigio - 7.9);
  }
  if (!r && item.prestigio && pr.modelo) s += 0.3 * (item.prestigio - 7.9); // recomendaciones sin dato de IMDb
  // tu test de gustos (test.js): pesa más donde aún tienes pocas notas
  const test = typeof ajusteTest === "function" ? ajusteTest(item, pr) : { s: 0 };
  s += test.s;
  const tuyas = senalesTuyas(item, pr);
  s += tuyas.s;
  const sTu = clamp(s, 0, 10); // «para ti»: solo lo que Filora sabe de ti
  const why = [];
  why.push(...tuyas.why);
  if (test.s >= 0.25) why.push(test.txt);
  if (f.dir && f.dir.adj > 0.3) why.push(`${f.dir.key}: le das una media de ${fmt1(f.dir.mean)} (${f.dir.n} ${f.dir.n === 1 ? "película" : "películas"})`);
  if (r && r[0] >= 8) why.push(`Muy bien valorada en IMDb (${fmt1(r[0])})`);
  if (f.best && f.best.adj > 0.2) why.push(`Te gusta ${frase(f.best.key)} (media ${fmt1(f.best.mean)} en ${f.best.n})`);
  if (f.dir && f.dir.adj < -0.4) why.push(`${f.dir.key} no te ha convencido (media ${fmt1(f.dir.mean)})`);
  if (r && r[0] < 6) why.push(`El público de IMDb la suspende (${fmt1(r[0])})`);
  if (f.worst && f.worst.adj < -0.35 && f.worst !== f.best) why.push(`Ojo: ${frase(f.worst.key)} te suele costar (media ${fmt1(f.worst.mean)})`);
  if (f.pais && f.pais.adj > 0.35 && f.pais.n >= 5) why.push(`El cine de ${f.pais.key} te suele gustar (media ${fmt1(f.pais.mean)})`);
  const crit = notaCritica(item), critTxt = notaCriticaBruta(item);
  const webs = ((w) => [(w.fa || item.faNota) && "FilmAffinity", w.lb && "Letterboxd", w.sc && "SensaCine"].filter(Boolean))(item.notasWeb || {});
  const enWebs = webs.length > 1 ? `${webs.slice(0, -1).join(", ")} y ${webs.at(-1)}` : webs[0];
  if (crit != null && crit >= 7.3) why.push(`${webs.length > 1 ? "La crítica la quiere" : "Muy bien valorada"}: ${fmt1(critTxt)} ${webs.length > 1 ? "de media " : ""}en ${enWebs}`);
  if (crit != null && crit < 5.5) why.push(`${webs.length > 1 ? "La crítica no la quiere" : "Mal valorada"}: ${fmt1(critTxt)} ${webs.length > 1 ? "de media " : ""}en ${enWebs}`);
  if (f.dec && f.dec.adj > 0.45) why.push(`Los años ${String(f.dec.key).slice(2)} son una de tus décadas fuertes`);
  if (item.prestigio >= 8.8 && !(r && r[0] >= 8)) why.push("Imprescindible según crítica y público");
  // te dejas llevar por la crítica: su consenso tira de la predicción (casi la mitad), aunque no conozcas al director
  const wc = pesoCritica(); // Personalizar: cuánto te dejas llevar por la crítica (0,5 = mitad y mitad)
  if (crit != null) s = (1 - 0.9 * wc) * s + 0.9 * wc * (pr.mu + 1.1 * (crit - (pr.criticaMedia || 7)));
  // y la reputación: crítica profesional, premios y festivales de la película y del director
  const rep = reputacion(item, f);
  s += 1.4 * wc * rep.r;
  why.unshift(...rep.why.slice(0, 2));
  // estrenos con poca información: menos confianza, se acercan a tu media
  if (!item.director && !r && !item.prestigio && crit == null && !rep.r) s = pr.mu + (s - pr.mu) * 0.7;
  s = clamp(s, 0, 10);
  // afinidad = mitad «para ti» (probabilidad de que le des al menos tu «me gusta», pr.umbral, según tu modelo
  // y tu test) + mitad «crítica y premios» (lo que dicen las notas de las webs, la prensa y los festivales)
  const info = informacion(pr, item, f, rep);
  const p = probTu(pr, sTu, info);
  const pctTu = clamp(Math.round(100 * p), 2, 98);
  const pc = probCritica(item, rep, pr);
  const pctCritica = pc == null ? null : clamp(Math.round(100 * pc), 2, 98);
  const pct = clamp(Math.round(100 * mezclaPct(pr, p, pc, wc)), 2, 98);
  if (pctCritica != null) why.unshift(`Para ti ${pctTu} % · crítica y premios ${pctCritica} %`);
  return { nota: s, pct, pctTu, pctCritica, info, critica: crit, nivel: nivelAfinidad(pct, crit), why: why.slice(0, 4) };
}
const pesoCritica = () => { const w = typeof prefs === "function" ? prefs().pesoCritica : null; return w == null ? 0.5 : clamp(w / 100, 0, 1); };
const umbralEncantar = () => (typeof prefs === "function" && prefs().encantar) || 70; // «Te van a encantar» desde este %
// La mitad «para ti» (0–1): la nota que Filora cree que le pondrías frente a tu «me gusta» (pr.umbral), calibrada con
// tus notas (lo que pasó de verdad con las películas que predijo sin haberlas visto); con poca información, más cerca de lo habitual
function probTu(pr, sTu, info) {
  let p;
  if (pr.calib) p = 1 / (1 + Math.exp(-(pr.calib.a + pr.calib.b * (sTu - pr.umbral))));
  else p = phi((sTu - pr.umbral) / Math.max(0.6, (pr.cv && pr.cv.rmse) || 1.2));
  const base = pr.base ?? 0.4;
  return base + (p - base) * (0.45 + 0.55 * info);
}
// calidad según la crítica y el público, frente a lo normal de su época, más la reputación (null si no se sabe nada)
function calidadCritica(item, rep) {
  const r = notaImdb(item), c = notaCritica(item), v = [];
  if (c != null) v.push(c);
  if (r && (r[1] || 0) >= 200) v.push(r[0]);
  let q = v.length ? mean(v) : item.prestigio || null;
  if (q == null && !(rep && rep.r)) return null; // sin datos de nadie: solo cuenta lo tuyo
  // cada película frente a lo normal de su época: un clásico «medio» que aún se vota ronda el 7,3 y un
  // estreno normal el 6,4; sin esto, las antiguas copaban las recomendaciones y los estrenos salían bajos
  const a = item.anio || (item.fecha ? +String(item.fecha).slice(0, 4) : null);
  const epoca = !a ? 6.9 : a >= 2015 ? 6.4 : a >= 2000 ? 6.7 : a >= 1980 ? 7.0 : 7.3;
  if (q != null) q = q - epoca + 6.9;
  return (q ?? 7) + 0.5 * ((rep && rep.r) || 0);
}
// La mitad «crítica y premios» (0–1): calidad según las webs (FilmAffinity, Letterboxd, SensaCine, Metacritic, TMDb e IMDb)
// más la reputación (crítica profesional, festivales y premios de la película y de su director): 7,8 → ~80 %
function probCritica(item, rep, pr = null) { return probDeCalidad(calidadCritica(item, rep), pr); }
// Es lo que dice la crítica, igual para todos: NO se ajusta con tu historial (lo que tú haces con la crítica ya lo aprende la
// mitad «para ti»). Antes se ajustaba con tus notas y, como solo ves películas buenas, una crítica buena daba un 40 %.
function probDeCalidad(q, pr) {
  if (q == null) return null;
  return 1 / (1 + Math.exp(-1.6 * (q - 6.9)));
}
const logit = (x) => { const p = clamp(x, 0.01, 0.99); return Math.log(p / (1 - p)); };
// El % final: las dos mitades con el peso de Personalizar (mitad y mitad por defecto) y, con tus notas, ajustado para
// que signifique lo que dice: de cada 10 películas a las que da un 70 %, te gustaron unas 7
function mezclaPct(pr, pTu, pCrit, w) {
  const mezcla = (a, b) => (b == null ? a : (1 - w) * a + w * b);
  const mix = mezcla(pTu, pCrit);
  if (!pr.calibMix || !pr.oofMix || pr.oofMix.length < 60) return mix; // pocas notas: sin ajustar
  const k = Math.round(w * 20) / 20; // una curva por cada peso de la crítica (Personalizar)
  if (!pr.calibMix.has(k)) pr.calibMix.set(k, logistica(pr.oofMix.map((o) => [logit(mezcla(o.pTu, probDeCalidad(o.q, pr))), o.l])));
  const c = pr.calibMix.get(k);
  return c ? 1 / (1 + Math.exp(-(c.a + c.b * logit(mix)))) : mix;
}
// Veredicto en palabras: tiene en cuenta tu probabilidad y, en caso de duda, el consenso de la crítica
function nivelAfinidad(pct, critica = null) {
  const base = Math.round(100 * ((profile().base ?? 0.4)));
  let n = pct >= Math.max(65, base + 25) ? 3 : pct >= Math.max(50, base + 10) ? 2 : pct >= Math.max(30, base - 10) ? 1 : 0;
  if (critica != null && n === 0 && critica >= 7.2) n = 1; // la crítica la avala: no se descarta
  if (critica != null && n === 1 && critica >= 7.6) n = 2; // dudosa para ti pero la crítica la avala
  if (critica != null && n === 2 && critica < 5.5) n = 1;  // te encaja, pero la crítica la suspende
  return [{ n: 0, txt: "No es para ti", cls: "no" }, { n: 1, txt: "Puede gustarte", cls: "quiza" }, { n: 2, txt: "Recomendada", cls: "si" }, { n: 3, txt: "Muy recomendada", cls: "muy" }][n];
}

// ---------------------------------------------------------------- páginas con pestañas
const SUB = {};
function conPestanas(v, ruta, tabs, qs) {
  const t = tabs.some(([k]) => k === qs.get("t")) ? qs.get("t") : tabs[0][0];
  v.innerHTML = `<nav class="pestanas" aria-label="Apartados">${tabs.map(([k, l, ic]) => `<a class="${k === t ? "on" : ""}" href="#/${ruta}${k === tabs[0][0] ? "" : `?t=${k}`}">${icon(ic)}${l}</a>`).join("")}</nav><div id="subv"></div>`;
  SUB[t]($("#subv"), qs);
}
const VIEWS_PESTANAS = {
  cartelera: [["cartelera", "En cines ahora", "ticket"], ["estrenos", "Próximos estrenos", "calendar"]],
  estadisticas: [["resumen", "Tu ficha", "chart"], ["anio", "Tu año en cine", "star"]],
};
// ---------------------------------------------------------------- navegación
const NAV = [
  ["inicio", "Inicio", "home"],
  ["anadir", "Añadir películas", "plus"],
  ["cartelera", "Cartelera y estrenos", "ticket"],
  ["coleccion", "Colección", "film"],
  ["listas", "Listas", "list"],
  ["premios", "Premios", "trophy"],
  ["companias", "Compañías", "layers"],
  ["recomendaciones", "Para ti", "target"],
  ["amigos", "Amigos", "users"],
  ["estadisticas", "Estadísticas", "chart"],
  ["pendientes", "Pendientes", "bookmark"],
  ["ajustes", "Ajustes", "settings"],
  ["personalizar", "Personalizar", "spark"],
];
// Personalizar: secciones del menú que no usas (prefs().ocultos); Inicio, Ajustes y Personalizar siempre están
const NAV_FIJOS = ["inicio", "ajustes", "personalizar"];
const oculta = (k) => !NAV_FIJOS.includes(k) && ((typeof prefs === "function" && prefs().ocultos) || []).includes(k);
const navItems = () => NAV.filter((n) => !(STATIC && n[0] === "ajustes") && !(ro() && n[0] === "anadir") && !oculta(n[0]));
function route() {
  const h = location.hash.replace(/^#\/?/, "");
  const [name, qs] = h.split("?");
  return { name: navItems().some((n) => n[0] === name) || ["persona", "compania", "pelicula", "buscar", "estrenos", "gustos", "anio", "series", "juntos", "test", "perfil", "restablecer"].includes(name) ? name : "inicio", qs: new URLSearchParams(qs || "") };
}
// barra de abajo del móvil; lo que ya está aquí no se repite en «Más»
const tabsMovil = () => (ro() ? { inicio: "Inicio", cartelera: "Cartelera", coleccion: "Colección", listas: "Listas" }
  : { inicio: "Inicio", anadir: "Añadir", cartelera: "Cartelera", coleccion: "Colección" });
function renderChrome() {
  const r = route().name;
  const counts = { coleccion: S.db.peliculas.length, pendientes: S.db.pendientes.length, series: S.db.series.length };
  $("#nav").innerHTML = navItems().map(([k, l, ic]) => `<a href="#/${k}" class="${r === k ? "on" : ""}">${icon(ic)}<span>${l}</span>${counts[k] != null ? `<span class="count">${counts[k]}</span>` : ""}</a>`).join("")
    + `<a href="#" data-more class="nav-more">Más</a>`;
  if (S.salud && typeof marcarSalud === "function") marcarSalud((S.salud.fuentes || []).filter((f) => f.estado === "fallo" && (f.seguidos || 0) >= 2).length);
  const TAB = tabsMovil();
  const enTab = Object.keys(TAB).includes(r);
  document.documentElement.classList.toggle("sub-pagina", !enTab);
  $("#tabbar").innerHTML = NAV.filter((n) => TAB[n[0]] && !oculta(n[0]))
    .map(([k, , ic]) => `<a href="#/${k}" class="${r === k ? "on" : ""}">${icon(ic)}<span>${TAB[k]}</span></a>`).join("")
    + `<a href="#" data-more class="${enTab ? "" : "on"}">${icon("list")}<span>Más</span></a>`;
  const e = S.db.estado || {};
  const hora = e.excel_at ? new Date(e.excel_at).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }) : null;
  if (STATIC) {
    const f = S.db.actualizado ? new Date(S.db.actualizado + (S.db.actualizado.length === 19 ? "Z" : "")).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" }) : "";
    const ses = getSes();
    $("#sideFoot").innerHTML = ses
      ? `<b style="color:var(--gold)">Hola, ${esc(ses.usuario)}</b><br><span class="dim">Tu colección se guarda en tu cuenta y la ves en cualquier dispositivo</span><br><a href="#" data-logout class="dim" style="text-decoration:underline">Salir</a>`
      : ro()
      ? `<b>Tu colección es privada</b><br><span class="dim">Crea una cuenta o entra para verla y editarla</span><br><a href="#" data-login class="dim" style="text-decoration:underline">Entrar</a>`
      : `<b style="color:var(--gold)">Modo edición</b><br><span class="dim">Tus cambios se guardan al momento</span><br><a href="#" data-logout class="dim" style="text-decoration:underline">Salir</a>`;
    const c = $("#cuenta");
    if (c) {
      c.hidden = false;
      c.innerHTML = ses ? `<span class="cuenta-ini">${esc(ses.usuario[0].toUpperCase())}</span>` : icon("user");
      const etiqueta = ses ? `Cuenta de ${ses.usuario}` : getPin() ? "Modo edición" : "Entrar o crear cuenta";
      c.setAttribute("aria-label", etiqueta);
      c.dataset.tip = etiqueta;
      c.classList.toggle("on", !ro());
    }
    return;
  }
  $("#sideFoot").innerHTML = e.excel_error
    ? `<span class="warn">⚠ ${esc(e.excel_error)}</span>`
    : `<b>Guardado en tu PC</b><br><span class="dim">${e.pin || e.github ? (e.sync === "ok" ? `Sincronizado${e.github ? " con GitHub" : " con la web"}${e.sync_at ? ` ${haceRato(e.sync_at)}` : ""}` : esc(e.sync || "Sincronizando…")) : "Sin sincronizar (configúralo en Ajustes)"}</span><br><a href="/api/excel" class="dim">Excel${hora ? ` (${hora})` : ""}</a>`;
}
// «hace un momento», «hace 3 min», «hace 2 h»
function haceRato(iso) {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 1 ? "hace un momento" : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `el ${new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short" })}`;
}
function render() {
  const { name, qs } = route();
  renderChrome();
  const v = $("#view");
  const keep = render._keep;
  render._keep = false;
  const pintar = () => {
    v.ondragstart = v.ondragover = v.ondrop = v.ondragend = null;
    v.onclick = null; // cada página pone el suyo (si no, el de la anterior seguiría escuchando)
    window.__arrancada = true; // index.html: ya no hace falta el aviso de «Filora no termina de arrancar»
    VIEWS[name](v, qs);
    if (qs.get("ficha")) openFilm(qs.get("ficha"));
    if (!keep) window.scrollTo(0, 0);
  };
  // fundido entre páginas (como un cambio de plano) si el navegador lo permite
  pintar();
  if (!keep && render._visto) { v.classList.remove("entra"); void v.offsetWidth; v.classList.add("entra"); }
  render._visto = true;
}

// ---------------------------------------------------------------- componentes
// ---------------------------------------------------------------- nota final
// Mitad tu nota y mitad la media de las webs, todas sobre 10 (Letterboxd y SensaCine, que van
// sobre 5, se multiplican por 2; de SensaCine, la media de prensa y usuarios).
// UNA sola fórmula para la nota de las webs (dic-2026): la carátula, la ficha rápida, la página y la nota final salen de
// aquí. Formato «n» (el de /api/notas y /api/notasweb): {imdb:{v,n}, fa:{v,n}, lb:{v,n}, sc:{prensa,usuarios}, mc:{v,n}, tm:{v,n}}.
const tmVale = (t) => t && t.v != null && (t.n || 0) >= 20; // TMDb cuenta con al menos 20 votos
function websDeN(n) {
  const out = [];
  if (!n) return out;
  if (n.imdb && n.imdb.v != null) out.push(["IMDb", n.imdb.v]);
  if (n.fa && n.fa.v != null) out.push(["FilmAffinity", n.fa.v]);
  if (n.lb && n.lb.v != null) out.push(["Letterboxd", n.lb.v * 2]);
  if (n.sc) { const v = [n.sc.prensa, n.sc.usuarios].filter((x) => x != null); if (v.length) out.push(["SensaCine", mean(v) * 2]); }
  if (n.mc && n.mc.v != null) out.push(["Metacritic", n.mc.v / 10]);
  if (tmVale(n.tm)) out.push(["TMDb", n.tm.v]);
  return out;
}
// las notas guardadas en tu colección (p.notasWeb + IMDb), en formato «n»
function nDePeli(p) {
  const w = p.notasWeb || {}, i = notaImdb(p), par = (x) => (x && x[0] != null ? { v: x[0], n: x[1] } : null);
  const n = { t: w.t ? Date.parse(w.t + (w.t.length === 10 ? "T00:00" : "")) || 0 : 0 };
  if (i) n.imdb = { v: i[0], n: i[1] };
  const fa = par(w.fa) || (p.faNota && p.faNota[1] >= 30 ? par(p.faNota) : null);
  if (fa) n.fa = fa;
  for (const k of ["lb", "mc", "tm"]) if (par(w[k])) n[k] = par(w[k]);
  if (w.sc) n.sc = w.sc;
  if (w.mcTbd && !n.mc) n.mcTbd = true; // ficha en Metacritic sin Metascore todavía
  return n;
}
function notasWebDe(p) { return websDeN(nDePeli(p)); }
// Personalizar: cuánto pesa tu nota (pesoTu, %) y cuánto cada web (websFinal: 0 = no cuenta, 1 normal, 2 doble)
const WEBS_FINAL = ["IMDb", "FilmAffinity", "Letterboxd", "SensaCine", "Metacritic", "TMDb"];
// media de las webs sobre 10 con los pesos de Personalizar: {v (redondeada), x (exacta), n (webs que cuentan)}
function mediaWebs(n) {
  const W = (typeof prefs === "function" && prefs().websFinal) || {};
  let s = 0, k = 0, c = 0;
  for (const [web, v] of websDeN(n)) { const w = W[web] ?? 1; if (!w) continue; s += w * v; k += w; c++; }
  return k ? { v: Math.round((s / k) * 10) / 10, x: s / k, n: c } : null;
}
function mediaFinalWebs(p) { const m = mediaWebs(nDePeli(p)); return m ? m.x : null; }
function notaFinal(p) {
  if (p.nota == null) return null;
  const m = mediaFinalWebs(p), t = ((typeof prefs === "function" && prefs().pesoTu) ?? 50) / 100;
  return m != null ? Math.round((t * p.nota + (1 - t) * m) * 10) / 10 : p.nota;
}
const desgloseFinal = (p) => { const W = (typeof prefs === "function" && prefs().websFinal) || {}; return [`Tú ${fmtNota(p.nota)}`, ...notasWebDe(p).filter(([n]) => (W[n] ?? 1) > 0).map(([n, v]) => `${n} ${fmt1(v)}${W[n] === 2 ? " (×2)" : ""}`)].join(" · "); };

// ---------------------------------------------------------------- personalización (se guarda en este navegador)
// filas de Inicio (inicio.js); prefs().inicio2 guarda las elegidas y su orden
const SECCIONES_INICIO = [
  ["hoy", "Tus 5 películas para hoy"], ["mes", "Tu mes y apuntar lo que viste"], ["cines", "Hoy en tus cines"], ["avisos", "Ya puedes ver (pendientes y novedades)"],
  ["encantar", "Te van a encantar en tus plataformas"], ["sigue", "Sigue con… (directores a medias)"], ["pronto", "Se estrenan pronto y te interesan"],
  ["ultimas", "Lo último que has visto"], ["amigos", "Tus amigos: lo que te recomiendan y lo último que han visto"], ["taldia", "Tal día como hoy"], ["premios", "Temporada de premios"], ["estrenos", "Todos los próximos estrenos"],
];
const ACENTOS = { coral: "#ff6b4a", rojo: "#e5383b", ambar: "#f2a33a", verde: "#2fa36b", azul: "#3d7ff5", violeta: "#8f7cff", rosa: "#e75fa0" };
const ACENTOS2 = { violeta: "#8f7cff", lavanda: "#b8a9ff", cian: "#3cc8e6", dorado: "#e0b04a", verde: "#4cc38a", rosa: "#f07ab8", blanco: "#e9e6f5" };
// temas completos (Personalizar › Aspecto): cada uno con su versión oscura y/o clara; «proyector» es el de siempre (styles.css)
const PALETAS = {
  proyector: { n: "Proyector", d: "Noche añil y coral, el de siempre", ac: "#ff6b4a" },
  negra: { n: "Sala negra", d: "Negro puro: gasta menos batería en pantallas OLED", ac: "#ff6b4a",
    oscuro: { sala: "#000000", "sala-2": "#0b0b0e", butaca: "#141418", "butaca-2": "#1f1f25", "surface-3": "#2b2b33", papel: "#f2f2f5", "papel-2": "#bdbdc8", "papel-3": "#8f8f9c", tinta: "#0b0b0e", bombilla: "#8f7cff", salida: "#3ddc84", cartel: "#141418", hoja: "#0b0b0e", sombra: "#000" } },
  papel: { n: "Papel", d: "Crema y tinta marrón; de noche, sepia", ac: "#b5482a",
    claro: { sala: "#f4ecdc", "sala-2": "#ebe0ca", butaca: "#fbf6ea", "butaca-2": "#e4d6bb", "surface-3": "#d8c6a4", papel: "#3b2a1c", "papel-2": "#5e4632", "papel-3": "#7a6450", tinta: "#fbf6ea", bombilla: "#8a5a2b", salida: "#4f7a2a", cartel: "#e4d6bb", hoja: "#fbf6ea", sombra: "rgba(60, 40, 20, .35)" },
    oscuro: { sala: "#1d1711", "sala-2": "#261e16", butaca: "#30261c", "butaca-2": "#3d3024", "surface-3": "#4c3c2d", papel: "#f1e6d2", "papel-2": "#cdbb9f", "papel-3": "#a89478", tinta: "#1d1711", bombilla: "#d9a35b", salida: "#8fbf5a", cartel: "#30261c", hoja: "#261e16", sombra: "#000" } },
  noir: { n: "Noir", d: "Grises y un solo color", ac: "#e23b3b",
    oscuro: { sala: "#121212", "sala-2": "#1a1a1a", butaca: "#232323", "butaca-2": "#2e2e2e", "surface-3": "#3a3a3a", papel: "#ededed", "papel-2": "#bdbdbd", "papel-3": "#949494", tinta: "#121212", bombilla: "#d6d6d6", salida: "#e9e9e9", cartel: "#232323", hoja: "#1a1a1a", sombra: "#000" },
    claro: { sala: "#f3f3f1", "sala-2": "#e8e8e5", butaca: "#ffffff", "butaca-2": "#dcdcd8", "surface-3": "#cfcfca", papel: "#161616", "papel-2": "#3d3d3d", "papel-3": "#5c5c5c", tinta: "#fafafa", bombilla: "#2e2e2e", salida: "#2c2c2c", cartel: "#dcdcd8", hoja: "#ffffff", sombra: "rgba(0, 0, 0, .3)" } },
  technicolor: { n: "Technicolor", d: "Saturado: azul de medianoche, rojo y amarillo", ac: "#ff2e63",
    oscuro: { sala: "#0f1a2e", "sala-2": "#15233d", butaca: "#1d2f50", "butaca-2": "#263c64", "surface-3": "#304a78", papel: "#fff4e0", "papel-2": "#f0d9b5", "papel-3": "#c9b28d", tinta: "#0f1a2e", bombilla: "#ffc93c", salida: "#2ee6a6", cartel: "#1d2f50", hoja: "#15233d", sombra: "#000" } },
  neon: { n: "Neón", d: "Cian y magenta sobre negro", ac: "#ff2bd6",
    oscuro: { sala: "#07070f", "sala-2": "#0e0e1c", butaca: "#15152a", "butaca-2": "#1f1f3a", "surface-3": "#2a2a4d", papel: "#e8fbff", "papel-2": "#a9d8e6", "papel-3": "#7aa9b8", tinta: "#07070f", bombilla: "#22e4ff", salida: "#39ff88", cartel: "#15152a", hoja: "#0e0e1c", sombra: "#000" } },
};
// parejas de letras: títulos (display), créditos (estrecha) y texto; las que no son las de siempre se cargan al elegirlas
const FUENTES = {
  proyector: { n: "Proyector", d: "Montserrat · Sofia Sans · Instrument Sans" },
  clasica: { n: "Clásica", d: "Fraunces y Libre Franklin", display: '"Fraunces", Georgia, serif', creditos: '"Libre Franklin", Arial, sans-serif', texto: '"Libre Franklin", system-ui, sans-serif',
    url: "family=Fraunces:opsz,wght@9..144,500;9..144,700;9..144,800&family=Libre+Franklin:ital,wght@0,400;0,500;0,600;0,700;1,400" },
  cartelera: { n: "Cartelera", d: "Bebas Neue, Oswald e Inter", display: '"Bebas Neue", Impact, sans-serif', creditos: '"Oswald", "Arial Narrow", sans-serif', texto: '"Inter", system-ui, sans-serif',
    url: "family=Bebas+Neue&family=Oswald:wght@400;500;600&family=Inter:ital,wght@0,400;0,500;0,600;0,700;1,400" },
  maquina: { n: "Máquina de escribir", d: "Courier Prime, como un guion", display: '"Courier Prime", "Courier New", monospace', creditos: '"Courier Prime", "Courier New", monospace', texto: '"Courier Prime", "Courier New", monospace',
    url: "family=Courier+Prime:ital,wght@0,400;0,700;1,400" },
  editorial: { n: "Editorial", d: "Playfair Display y Source Serif", display: '"Playfair Display", Georgia, serif', creditos: '"Source Sans 3", Arial, sans-serif', texto: '"Source Serif 4", Georgia, serif',
    url: "family=Playfair+Display:wght@600;700;800&family=Source+Sans+3:wght@400;500;600&family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;1,8..60,400" },
  facil: { n: "Lectura fácil", d: "Atkinson Hyperlegible en todo", display: '"Atkinson Hyperlegible", Verdana, sans-serif', creditos: '"Atkinson Hyperlegible", Verdana, sans-serif', texto: '"Atkinson Hyperlegible", Verdana, sans-serif',
    url: "family=Atkinson+Hyperlegible:ital,wght@0,400;0,700;1,400" },
};
// letra para sinopsis, reseñas y biografías (aparte del resto)
const LECTURAS = { "": { n: "La del texto" }, serif: { n: "Source Serif", f: '"Source Serif 4", Georgia, serif', url: "family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;1,8..60,400" },
  literata: { n: "Literata", f: '"Literata", Georgia, serif', url: "family=Literata:ital,opsz,wght@0,7..72,400;0,7..72,600;1,7..72,400" }, facil: { n: "Atkinson", f: '"Atkinson Hyperlegible", Verdana, sans-serif', url: "family=Atkinson+Hyperlegible:ital,wght@0,400;0,700;1,400" } };
const GEN_HUE_BASE = { ...GEN_HUE };
const PREF_BASE = { inicio2: ["hoy", "mes", "cines", "avisos", "encantar", "sigue", "pronto", "amigos", "ultimas", "taldia", "premios"], acento: "coral", texto: 100, densidad: "comoda", notaTarjeta: "final" };
// lo que forma «una apariencia» (se puede guardar con nombre y cambiar de una a otra)
const APARIENCIA = ["tema", "paleta", "acento", "acento2", "colNotas", "genHue", "fichaTinte", "contraste", "fuentes", "mayus", "lectura", "interlineado", "anchoTexto", "cifras",
  "esquinas", "notaEstilo", "bordeCartel", "anim", "grano", "cabecera", "fondoInicio", "texto", "densidad", "cartas"];
function prefs() {
  if (!prefs.v) { try { prefs.v = { ...PREF_BASE, ...JSON.parse(localStorage.getItem("filora.prefs") || "{}") }; } catch (e) { prefs.v = { ...PREF_BASE }; } }
  // dic-2026: secciones nuevas de Inicio; a quien ya tenía su orden se le añaden en su sitio (sin tocar lo demás)
  if (!prefs.v.inicioV2) {
    const L = [...prefs.v.inicio2];
    for (const k of ["mes", "sigue", "pronto", "taldia", "premios"]) {
      if (L.includes(k)) continue;
      const base = PREF_BASE.inicio2, ant = base.slice(0, base.indexOf(k)).reverse().find((x) => L.includes(x));
      L.splice(ant ? L.indexOf(ant) + 1 : 0, 0, k);
    }
    prefs.v = { ...prefs.v, inicio2: L, inicioV2: 1 };
  }
  // dic-2026: fila de tus amigos (antes de «Lo último que has visto»)
  if (!prefs.v.inicioV3) {
    const L = [...prefs.v.inicio2];
    if (!L.includes("amigos")) L.splice(L.includes("ultimas") ? L.indexOf("ultimas") : L.length, 0, "amigos");
    prefs.v = { ...prefs.v, inicio2: L, inicioV3: 1 };
  }
  return prefs.v;
}
const temaGuardado = () => { try { const t = localStorage.getItem("filora.tema"); return t === "light" || t === "dark" ? t : ""; } catch (e) { return ""; } };
function guardarTema(t) { try { t ? localStorage.setItem("filora.tema", t) : localStorage.removeItem("filora.tema"); } catch (e) { /* */ } }
function guardarPrefs(cambios, { sinSubir = false, t = null } = {}) {
  prefs.v = { ...prefs(), ...cambios, t: t || new Date().toISOString() };
  try { localStorage.setItem("filora.prefs", JSON.stringify(prefs.v)); } catch (e) { /* */ }
  aplicarPrefs();
  if (!sinSubir) subirPrefs();
}
const hexRgb = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || "").trim()); if (!m) return null; const n = parseInt(m[1], 16); return `${n >> 16}, ${(n >> 8) & 255}, ${n & 255}`; };
const TOKENS_PALETA = ["sala", "sala-2", "butaca", "butaca-2", "surface-3", "papel", "papel-2", "papel-3", "tinta", "bombilla", "salida", "cartel", "hoja", "sombra", "fg-rgb", "bg-rgb", "acento-rgb", "linea", "linea-2"];
// el tema que toca de verdad: el que elegiste (o el del sistema) si el tema de colores lo tiene; si no, el que tenga
function esquemaPaleta(p = prefs()) {
  const quiere = temaGuardado() || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
  const pal = PALETAS[p.paleta];
  if (!pal || (!pal.oscuro && !pal.claro)) return { quiere, es: quiere, tokens: null, pal: PALETAS.proyector };
  const es = (quiere === "light" ? pal.claro : pal.oscuro) ? quiere : pal.oscuro ? "dark" : "light";
  return { quiere, es, tokens: es === "light" ? pal.claro : pal.oscuro, pal };
}
function cargarFuentes(id, q) {
  let l = document.getElementById(id);
  if (!q) { if (l) l.remove(); return; }
  const href = `https://fonts.googleapis.com/css2?${q}&display=swap`;
  if (!l) { l = document.createElement("link"); l.id = id; l.rel = "stylesheet"; document.head.appendChild(l); }
  if (l.getAttribute("href") !== href) l.href = href;
}
function aplicarPrefs() {
  const p = prefs(), r = document.documentElement, st = r.style;
  // tema de colores (con su versión clara u oscura) y el tema claro/oscuro que toca
  const E = esquemaPaleta(p), T = E.tokens;
  for (const k of TOKENS_PALETA) st.removeProperty("--" + k);
  if (T) {
    for (const [k, x] of Object.entries(T)) st.setProperty("--" + k, x);
    st.setProperty("--fg-rgb", hexRgb(T.papel)); st.setProperty("--bg-rgb", hexRgb(T.sala)); st.setProperty("--acento-rgb", hexRgb(T.bombilla));
    st.setProperty("--linea", `rgba(${hexRgb(T.papel)}, ${E.es === "light" ? ".14" : ".13"})`); st.setProperty("--linea-2", `rgba(${hexRgb(T.papel)}, .28)`);
  }
  if (E.es !== E.quiere || temaGuardado()) r.dataset.theme = E.es; else delete r.dataset.theme;
  r.dataset.paleta = PALETAS[p.paleta] ? p.paleta : "proyector";
  // acentos: el del tema de colores, uno de la lista o uno libre (#rrggbb)
  const ac = p.acento === "auto" ? E.pal.ac : ACENTOS[p.acento] || (hexRgb(p.acento) ? p.acento : ACENTOS.coral);
  st.setProperty("--telon", ac); st.setProperty("--telon-2", ac); st.setProperty("--telon-rgb", hexRgb(ac));
  const ac2 = ACENTOS2[p.acento2] || (hexRgb(p.acento2) ? p.acento2 : null);
  if (ac2) { st.setProperty("--bombilla", ac2); st.setProperty("--acento-rgb", hexRgb(ac2)); }
  // color de cada género (barras, huecos sin cartel)
  Object.assign(GEN_HUE, GEN_HUE_BASE, p.genHue || {});
  // letras
  const F = FUENTES[p.fuentes] || FUENTES.proyector, L = LECTURAS[p.lectura] || LECTURAS[""];
  for (const k of ["display", "creditos", "texto"]) F[k] ? st.setProperty("--" + k, F[k]) : st.removeProperty("--" + k);
  cargarFuentes("fuentesExtra", F.url); cargarFuentes("fuentesLectura", L.url && L.url !== F.url ? L.url : null);
  L.f ? st.setProperty("--lectura", L.f) : st.removeProperty("--lectura");
  r.dataset.fuentes = FUENTES[p.fuentes] ? p.fuentes : "proyector";
  st.setProperty("--lh", { junto: "1.42", amplio: "1.78" }[p.interlineado] || "1.55");
  const ancho = { estrecho: "60ch", ancho: "none" }[p.anchoTexto];
  ancho ? st.setProperty("--ancho-lectura", ancho) : st.removeProperty("--ancho-lectura");
  r.style.zoom = p.texto && p.texto !== 100 ? String(p.texto / 100) : "";
  // clases de html: cada opción de forma y detalle
  const cl = { denso: p.densidad === "compacta", "cart-peq": p.cartas === "peq", "cart-gra": p.cartas === "gra", contraste: !!p.contraste, "sin-mayus": p.mayus === "no",
    lectura: !!(L.f || p.interlineado || p.anchoTexto), "cifras-normales": p.cifras === "normal", redondo: p.esquinas === "redondas", "cartel-filo": p.bordeCartel === "filo",
    "cartel-sombra": p.bordeCartel === "sombra", "anim-red": p.anim === "red", "anim-no": p.anim === "no", grano: !!p.grano, "top-oculta": p.cabecera === "oculta" };
  for (const [k, x] of Object.entries(cl)) r.classList.toggle(k, x);
  const C = { ...CARTA_BASE, ...(p.carta || {}) };
  for (const k of Object.keys(CARTA_BASE)) r.classList.toggle("sin-" + k, !C[k]);
  // barra del navegador y el icono de la pestaña con tus colores
  const fondo = T ? T.sala : E.es === "light" ? "#f5f3fb" : "#13102e";
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => { m.content = fondo; });
  const b2 = ac2 || (T ? T.bombilla : "#8f7cff");
  const ico = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='-14 -14 128 128'><rect x='-14' y='-14' width='128' height='128' rx='${p.esquinas === "redondas" ? 40 : 24}' fill='${fondo}'/><path fill='${ac}' d='M0 0H82.0L67.4 14.6H14.6V85.4L0 100Z M14.6 38.2H61.8L47.2 52.8H14.6Z'/><path fill='${b2}' d='M91.0 9.0L100 0V100H23.6L32.6 91.0H91.0Z'/></svg>`;
  const li = document.querySelector('link[rel="icon"]');
  if (li) li.href = "data:image/svg+xml," + encodeURIComponent(ico);
}
// qué enseña cada carátula (Personalizar): tu % de afinidad, la nota de las webs, dónde verla, año y director, tu nota
const CARTA_BASE = { pct: true, webs: true, logos: true, sub: true, nota: true };
// la ficha que se abre al tocar una película: «rapida» (ventana, por defecto) o «pagina» (la página completa)
const fichaPagina = () => prefs().ficha === "pagina";
function hrefPaginaPeli(p) { const i = (p && p.ids) || {}; return i.wikidata ? `#/pelicula?q=${i.wikidata}&pagina=1` : i.imdb ? `#/pelicula?imdb=${i.imdb}&pagina=1` : null; }
// apariencias con nombre («Noche», «Día»…): guardan solo lo de APARIENCIA (y el tema claro/oscuro)
function aparienciaActual() {
  const p = prefs(), d = {};
  for (const k of APARIENCIA) if (k !== "tema" && p[k] !== undefined) d[k] = p[k];
  d.tema = temaGuardado();
  return d;
}
function ponerApariencia(d) {
  const limpio = {};
  for (const k of APARIENCIA) if (k !== "tema") limpio[k] = d[k];
  guardarTema(d.tema || "");
  guardarPrefs({ ...limpio, temaSinc: d.tema || "" });
}
// Personalizar va con tu cuenta (preferencias.personalizar {t, d}) si lo dejas marcado: gana la más reciente
const PREFS_LOCALES = ["t", "sinc", "inicioV2", "inicioV3"];
const prefsSinc = () => prefs().sinc !== false;
function prefsParaSubir() { const d = { ...prefs(), temaSinc: temaGuardado() }; for (const k of PREFS_LOCALES) delete d[k]; return d; }
function subirPrefs() {
  if (!prefsSinc() || typeof ro !== "function" || ro() || !S.db) return;
  clearTimeout(subirPrefs._t);
  subirPrefs._t = setTimeout(() => {
    const pc = { t: prefs().t || new Date().toISOString(), d: prefsParaSubir() };
    S.db.preferencias = { ...(S.db.preferencias || {}), personalizar: pc };
    api("preferencias", { method: "PUT", body: { personalizar: pc } }).then((x) => { if (x && x.mod && S.db) S.db.preferencias = { ...S.db.preferencias, mod: x.mod }; }).catch(() => {});
  }, 800);
}
// al cargar tu colección: si la de tu cuenta es más nueva, se usa; si la de aquí es más nueva, se sube
function prefsDeCuenta() {
  if (!prefsSinc() || typeof ro !== "function" || ro() || !S.db) return false;
  const pc = (S.db.preferencias || {}).personalizar, loc = prefs().t || "";
  if (pc && pc.d && (pc.t || "") > loc) {
    const d = { ...pc.d };
    guardarTema(d.temaSinc || "");
    prefs.v = null;
    const quedan = Object.fromEntries(PREFS_LOCALES.filter((k) => k !== "t").map((k) => [k, prefs()[k]]));
    prefs.v = { ...PREF_BASE, ...d, ...quedan, t: pc.t };
    try { localStorage.setItem("filora.prefs", JSON.stringify(prefs.v)); } catch (e) { /* */ }
    aplicarPrefs();
    return true;
  }
  if (loc && (!pc || loc > (pc.t || ""))) subirPrefs();
  return false;
}
// tinte de la ficha con el color de su cartel (Personalizar › Colores): un tono plano, sin degradado
const TINTES = new Map();
function tintarFichas(root = document) {
  if (!prefs().fichaTinte) return;
  root.querySelectorAll(".fd:not([data-tinte])").forEach((fd) => {
    fd.dataset.tinte = "1";
    const img = fd.querySelector(".fd-cartel-img img");
    const caja = fd.closest(".sheet") || fd.closest(".pg") || fd;
    const poner = (c) => { if (c && caja.isConnected) { caja.style.setProperty("--tinte", c); caja.classList.add("tinte"); } };
    if (!img || !img.src) return;
    if (TINTES.has(img.src)) return poner(TINTES.get(img.src));
    const im = new Image();
    im.crossOrigin = "anonymous"; im.referrerPolicy = "no-referrer";
    im.onload = () => {
      try {
        const cv = document.createElement("canvas"); cv.width = 24; cv.height = 36;
        const cx = cv.getContext("2d"); cx.drawImage(im, 0, 0, 24, 36);
        const px = cx.getImageData(0, 0, 24, 36).data;
        let R = 0, G = 0, Bl = 0, W = 0;
        for (let i = 0; i < px.length; i += 4) { // pesan más los píxeles con color (no el negro ni el blanco)
          const r = px[i], g = px[i + 1], b = px[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), w = 0.05 + (mx - mn) / 255 * (mx > 30 && mn < 235 ? 1 : 0.1);
          R += r * w; G += g * w; Bl += b * w; W += w;
        }
        const c = `rgb(${Math.round(R / W)}, ${Math.round(G / W)}, ${Math.round(Bl / W)})`;
        TINTES.set(img.src, c); poner(c);
      } catch (e) { TINTES.set(img.src, null); } // el servidor del cartel no deja leerlo: sin tinte
    };
    im.onerror = () => TINTES.set(img.src, null);
    im.src = img.src;
  });
}
// cabecera que se esconde al bajar y vuelve al subir (Personalizar › Detalles)
(function cabeceraOculta() {
  let y0 = 0;
  addEventListener("scroll", () => {
    const y = window.scrollY, top = document.querySelector(".top");
    if (!top) return;
    if (!document.documentElement.classList.contains("top-oculta")) { top.classList.remove("escondida"); return; }
    if (Math.abs(y - y0) < 6) return;
    top.classList.toggle("escondida", y > y0 && y > 120);
    y0 = y;
  }, { passive: true });
})();
aplicarPrefs();

function pcard(p, opts = {}) {
  if (opts.final && prefs().notaTarjeta === "tuya") opts = { ...opts, final: false };
  return `<div class="pcard" data-open="${esc(p.id || "")}" ${opts.cat != null ? `data-cat="${opts.cat}"` : ""}>
    <div class="frame" ${opts.final && p.nota != null ? `data-tip="Nota final · ${esc(desgloseFinal(p))}"` : ""}>${posterHTML(p)}${opts.dinero != null ? `<span class="pc-dinero" title="${esc(opts.dineroTip || "")}">${esc(opts.dinero)}</span>${opts.puesto ? `<span class="pc-puesto">${opts.puesto}</span>` : ""}` : opts.match != null ? matchTag(opts.match) : scoreBadge(opts.final ? notaFinal(p) : p.nota)}${p.favorita ? `<span class="fav">${icon("star", true)}</span>` : ""}</div>
    <div class="meta"><div class="t">${esc(tit(p))}</div><div class="s">${esc([p.anio, splitDir(p.director)[0]].filter(Boolean).join(" · "))}</div></div>
  </div>`;
}
function sectionHead(t, link, linkText = "Ver todo") {
  return `<div class="section-head"><h2 class="h2">${t}</h2>${link ? `<a href="${link}">${linkText}</a>` : ""}</div>`;
}

// ================================================================ VISTAS
const VIEWS = {};

// ---------------------------------------------------------------- «La viste el»: día exacto, solo mes y año, o solo el año
// fechaVisto puede ser "AAAA-MM-DD", "AAAA-MM" o "AAAA" (dic-2026, el usuario no siempre recuerda el día)
const precisionFecha = (f) => { const s = String(f || ""); return /^\d{4}-\d\d-\d\d/.test(s) ? "dia" : /^\d{4}-\d\d$/.test(s) ? "mes" : /^\d{4}$/.test(s) ? "anio" : null; };
function fechaVistaTxt(f, prefijo) { // «Vista el 3 de marzo de 2026» · «Vista en marzo de 2026» · «Vista en 2026»
  const s = String(f || ""), m = precisionFecha(s);
  if (!m) return "";
  const txt = m === "dia" ? new Date(s.slice(0, 10) + "T12:00").toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" }) : m === "mes" ? `${MESES[+s.slice(5, 7) - 1]} de ${s.slice(0, 4)}` : s;
  return prefijo ? `${prefijo} ${m === "dia" ? "el" : "en"} ${txt}` : txt;
}
function fechaVistaHTML({ id = "", name = "", valor = "", max = todayISO() } = {}) {
  const m = precisionFecha(valor) || (valor === "" ? "dia" : "dia"), s = String(valor || "");
  const anio = s.slice(0, 4) || todayISO().slice(0, 4), mes = m === "dia" || m === "mes" ? +s.slice(5, 7) : +todayISO().slice(5, 7);
  return `<div class="fv" data-fv data-modo="${m}">
    <div class="fv-modo" role="group" aria-label="Cuánto recuerdas">${[["dia", "Día"], ["mes", "Mes"], ["anio", "Solo año"]].map(([k, t]) => `<button type="button" data-fvm="${k}" class="${k === m ? "on" : ""}" aria-pressed="${k === m}">${t}</button>`).join("")}</div>
    <input class="input fv-dia" type="date" ${id ? `id="${id}"` : ""} ${name ? `name="${name}"` : ""} value="${m === "dia" ? esc(s.slice(0, 10)) : ""}" max="${max}">
    <select class="select fv-m" aria-label="Mes">${MESES.map((x, i) => `<option value="${i + 1}" ${i + 1 === mes ? "selected" : ""}>${x}</option>`).join("")}</select>
    <input class="input fv-a" type="number" inputmode="numeric" min="1900" max="${max.slice(0, 4)}" value="${esc(anio)}" aria-label="Año">
  </div>`;
}
function leerFechaVista(root) {
  const w = root && (root.matches?.("[data-fv]") ? root : root.querySelector("[data-fv]"));
  if (!w) return null;
  const modo = w.dataset.modo, a = parseInt(w.querySelector(".fv-a").value, 10);
  if (modo === "dia") return w.querySelector(".fv-dia").value || null;
  if (!(a >= 1900 && a <= 2100)) return null;
  return modo === "mes" ? `${a}-${String(w.querySelector(".fv-m").value).padStart(2, "0")}` : String(a);
}
function ponerFechaVista(root, valor) {
  const w = root && (root.matches?.("[data-fv]") ? root : root.querySelector("[data-fv]"));
  if (!w) return;
  const s = String(valor || ""), m = precisionFecha(s) || "dia";
  w.dataset.modo = m;
  w.querySelectorAll("[data-fvm]").forEach((b) => { b.classList.toggle("on", b.dataset.fvm === m); b.setAttribute("aria-pressed", b.dataset.fvm === m); });
  w.querySelector(".fv-dia").value = m === "dia" ? s.slice(0, 10) : "";
  if (s) w.querySelector(".fv-a").value = s.slice(0, 4);
  if (m !== "anio" && s.length >= 7) w.querySelector(".fv-m").value = String(+s.slice(5, 7));
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-fvm]");
  if (!b) return;
  const w = b.closest("[data-fv]"), antes = w.dataset.modo, d = w.querySelector(".fv-dia").value;
  if (antes === "dia" && d) { w.querySelector(".fv-a").value = d.slice(0, 4); w.querySelector(".fv-m").value = String(+d.slice(5, 7)); }
  if (b.dataset.fvm === "dia" && !d && antes !== "dia") { // de mes/año a día: el día 1 de ese mes, para que solo haya que cambiar el día
    const a = w.querySelector(".fv-a").value, m = antes === "mes" ? w.querySelector(".fv-m").value : "1";
    if (a) w.querySelector(".fv-dia").value = `${a}-${String(m).padStart(2, "0")}-01`;
  }
  w.dataset.modo = b.dataset.fvm;
  w.querySelectorAll("[data-fvm]").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); });
  (w.querySelector(b.dataset.fvm === "dia" ? ".fv-dia" : b.dataset.fvm === "mes" ? ".fv-m" : ".fv-a") || {}).focus?.();
});
