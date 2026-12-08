/* ============================================================
   Filora · Premios: 4 propuestas de diseño (dic-2026, el usuario elegirá una)
   A Gala (premios-gala.js) · B Almanaque (premios-almanaque.js) · C Línea del tiempo (premios-tiempo.js) · D Álbum (premios-album.js)
   Aquí lo común: el selector de propuestas, el resumen de los 9 premios y el contexto de un premio.
   Rutas: #/premios (portada) · ?p=<premio>&ver=historia|edicion|records|tu&c=<categoría>&a=<año>&rc=<alcance> · &d=a|b|c|d|actual
   ============================================================ */
const PREMIOS_PROPS = {
  a: ["Gala", "La ceremonia: escenario, foco y sobre"],
  b: ["Almanaque", "El anuario impreso: índice, tablas y notas"],
  c: ["Línea del tiempo", "Los datos: cronología, gráficos y río de carteles"],
  d: ["Álbum", "Tu colección de cromos: completa las ganadoras"],
  actual: ["La de ahora", "La versión anterior"],
};
const VISTAS_PREMIOS = {}; // a|b|c|d -> (v, qs, ctx|null) ; ctx null = portada
// colores de cada premio (los usan la línea del tiempo y el álbum)
const COLOR_PREMIO = { oscar: "#d9a83a", globo: "#e8c25a", emmy: "#b9a6e8", bafta: "#c9cdd6", cannes: "#e0b04a", cesar: "#a7b4c2", europeo: "#5b8fe0", feroz: "#e5533d", goya: "#c98a4b" };
const ESTATUILLA_DE = (id) => (PREMIOS_ORDEN.some(([k]) => k === id) ? id : "laurel");

function propPremios(qs) {
  const q = qs.get("d");
  if (PREMIOS_PROPS[q]) { try { localStorage.setItem("filora.premios.prop", q); } catch (e) { /* */ } return q; }
  try { const x = localStorage.getItem("filora.premios.prop"); if (PREMIOS_PROPS[x]) return x; } catch (e) { /* */ }
  return "a";
}
function barraPropuestas(prop, qs) {
  const p = new URLSearchParams(qs);
  return `<nav class="pp-props" aria-label="Propuestas de diseño"><span class="pp-props-t">Propuestas</span>${Object.entries(PREMIOS_PROPS).map(([k, [n, d]]) => { p.set("d", k);
    return `<a href="#/premios?${p}" class="${k === prop ? "on" : ""}" title="${esc(d)}">${k === "actual" ? "" : `<b>${k.toUpperCase()}</b>`}${esc(n)}</a>`; }).join("")}</nav>`;
}

// resumen de los 9 (data/premios/extra/resumen.json: ganadora principal de cada año, récords…)
let RESUMEN_PREMIOS = null;
async function resumenPremios() {
  if (!RESUMEN_PREMIOS) RESUMEN_PREMIOS = fetch("data/premios/extra/resumen.json").then((r) => (r.ok ? r.json() : { premios: [] })).then((x) => x.premios || []).catch(() => []);
  return RESUMEN_PREMIOS;
}
// cuántas ganadoras principales de cada premio has visto
function vistasResumen(R) {
  const mia = indiceColeccion();
  return Object.fromEntries(R.map((r) => [r.id, r.w.filter(([, t, i]) => mia(i, t)).length]));
}

// contexto de un premio: carga, índices y piezas comunes que usan las 4 propuestas
async function ctxPremio(v, qs, prop) {
  let pq = qs.get("p");
  if (!pq) return null;
  if (esPremioQ(pq) && localDeQ(pq)) pq = localDeQ(pq);
  if (esPremioQ(pq) && !S.premios[pq] && !nombreMas(pq)) {
    const fam = await familiaPremio(pq).catch(() => ({ p: pq }));
    if (fam.p !== pq) { const p2 = new URLSearchParams(qs); p2.set("p", fam.p); if (fam.c && !p2.get("c")) p2.set("c", fam.c); location.replace(`#/premios?${p2}`); return "fuera"; }
  }
  const id = PREMIOS_ORDEN.some(([k]) => k === pq) || esPremioQ(pq) ? pq : "oscar";
  const local = !esPremioQ(id);
  const D = await cargarPremio(id);
  if (!D.categorias.length) throw new Error(`Wikidata no tiene ganadores ni candidatos con fecha de «${D.nombre}».`);
  const nombre = local ? PREMIOS_ORDEN.find(([k]) => k === id)[1] : D.nombre;
  const [org, txt] = local ? PREMIOS_INFO[id] : [D.desc || "Premio", "Historia según Wikidata: puede que falten años, categorías o candidatas."];
  const mia = indiceColeccion();
  const cats = D.categorias, principal = cats[0];
  const cat = cats.find((c) => c.id === (qs.get("c") || S.premio_.cat[id])) || principal;
  S.premio_.cat[id] = cat.id; S.premio_.id = id;
  // (fuera los años sueltos muy anteriores al resto, errores de fecha: el Emmy tiene un 1909)
  const anios = Object.keys(D.ediciones).map(Number).filter((a) => a <= new Date().getFullYear() + 1).sort((a, b) => a - b)
    .filter((a, i, L) => L.slice(i + 1, i + 2).every((b) => b - a <= 15) || L.slice(0, i).length > 0).sort((a, b) => b - a);
  const ver = ["historia", "edicion", "records", "tu"].includes(qs.get("ver")) ? qs.get("ver") : "";
  const irA = +qs.get("a") || 0;
  const masCerca = (L, a) => (a && L.length ? L.reduce((m, x) => (Math.abs(x - a) < Math.abs(m - a) ? x : m), L[0]) : 0);
  const enlace = (cambios = {}) => { const p = new URLSearchParams({ p: id, ...(cat.id !== principal.id ? { c: cat.id } : {}), ...(ver ? { ver } : {}), d: prop, ...cambios });
    for (const [k, x] of [...p]) if (x === "" || x == null) p.delete(k); return `#/premios?${p}`; };
  const verPeli = (e) => { const f = peliDe(e) || e; return { f, m: f ? mia(f.i, f.t || f.n) : null }; };
  const ganadorDe = (a, cid) => ((D.ediciones[a] || {})[cid] || []).filter((e) => e.g);
  const candDe = (a, cid) => (D.ediciones[a] || {})[cid] || [];
  const conCat = (cid) => anios.filter((a) => candDe(a, cid).length);
  const ganPrincipal = anios.map((a) => ({ a, e: ganadorDe(a, principal.id)[0] })).filter((x) => x.e);
  const ganVistas = ganPrincipal.filter((x) => verPeli(x.e).m);
  return {
    id, D, local, nombre, org, txt, mia, cats, cat, principal, anios, ver, irA, prop, masCerca, enlace, verPeli, ganadorDe, candDe, conCat, ganPrincipal, ganVistas,
    est: (cls = "") => estatuilla(ESTATUILLA_DE(id)).replace('class="estatuilla"', `class="estatuilla ${cls}"`),
    // piezas
    nombreE: (e) => { const { f, m } = verPeli(e); return e.h ? enlacePersona(e) : enlacePeli(f, m, esc(e.n)); },
    obraE: (e) => { const { f, m } = verPeli(e); return e.h && f && f.t ? enlacePeli(f, m, esc(f.t)) : ""; },
    tuyaE: (e, anio) => { const { f, m } = verPeli(e); return m ? notaChip(m.nota) : afHTML(f, anio); },
    imagenE: (e, cls = "") => { const { f, m } = verPeli(e); return e.h ? `<a class="${cls}" href="#/persona?q=${e.q}">${fotoPersona(e)}</a>` : enlacePeli(f, m, carteL(f), cls); },
    cartelE: (e, cls = "") => { const { f, m } = verPeli(e); return enlacePeli(f, m, carteL(f), cls); },
    vista: (e) => !!(e && verPeli(e).m),
    records: (alcance = "") => recordsPremio(D, alcance),
  };
}
// el año más reciente con la categoría, o el que pide la dirección
const anioPP = (ctx, L) => ctx.masCerca(L, ctx.irA) || L[0];
// lo que tienen en común todas después de pintar: fotos de IMDb, afinidades, pendientes y edades
function despuesPremios(v, ctx, { edades = null } = {}) {
  if (typeof mejorarFotos === "function") mejorarFotos(v);
  const pelisAf = [...new Map([...v.querySelectorAll("[data-af]")].map((el) => [el.dataset.af || el.dataset.aft, { i: el.dataset.af, t: el.dataset.aft }])).values()].slice(0, 200);
  afinidadesPremio(v, pelisAf).then(() => {
    v.querySelectorAll("[data-orden-af]").forEach((ul) => { const pct = (li) => +((li.querySelector(".match") || {}).textContent || "0").replace(/\D/g, ""); [...ul.children].sort((x, y) => pct(y) - pct(x)).forEach((li) => ul.appendChild(li)); });
  });
  v.querySelectorAll("[data-prpend]").forEach((b) => (b.onclick = async (ev) => { ev.preventDefault(); ev.stopPropagation(); b.disabled = true; await addPending({ titulo: b.dataset.prpend }, `Premios · ${ctx ? ctx.nombre : ""}`); }));
  v.querySelectorAll("select[data-ir]").forEach((s) => (s.onchange = () => { location.hash = s.value; }));
  if (edades && ctx) {
    const box = v.querySelector("[data-edades]"); if (!box) return;
    const yo = location.hash;
    nacimientosWD(edades.personas.map((p) => p.q), (h, n) => { if (box.isConnected) box.innerHTML = `<div class="cargando"><span class="bobina"></span>Buscando fechas de nacimiento · ${fmtInt(h)} de ${fmtInt(n)}</div>`; })
      .then((nac) => { if (!box.isConnected || location.hash !== yo) return; box.innerHTML = (box.dataset.edades === "propio" && box._pintar ? box._pintar(nac) : edadesHTML(ctx.D, edades, nac)); if (typeof mejorarFotos === "function") mejorarFotos(box); })
      .catch(() => { if (box.isConnected) box.innerHTML = `<p class="dim">Wikidata no responde ahora: las edades saldrán en otro momento.</p>`; });
  }
}
// «tú y el premio»: lo que cuentan las cuatro en su sección «Tú»
function tuPremio(ctx) {
  const notaDe = (e) => { const m = ctx.verPeli(e).m; return m && m.nota != null ? m.nota : null; };
  const notasG = ctx.ganVistas.map((x) => notaDe(x.e)).filter((x) => x != null);
  const nom = ctx.anios.flatMap((a) => ctx.candDe(a, ctx.principal.id).filter((e) => !e.g));
  const notasN = nom.map(notaDe).filter((x) => x != null);
  const faltan = ctx.ganPrincipal.filter((x) => !ctx.verPeli(x.e).m).map((x) => ({ ...x, f: ctx.verPeli(x.e).f })).filter((x) => x.f);
  // tu favorita de cada año frente a la ganadora (si viste al menos dos candidatas)
  const juicios = ctx.anios.map((a) => {
    const T = ctx.candDe(a, ctx.principal.id).map((e) => ({ e, n: notaDe(e) })).filter((x) => x.n != null);
    if (T.length < 2) return null;
    const top = T.reduce((m, x) => (x.n > m.n ? x : m), T[0]);
    return { a, top, coincide: !!top.e.g || T.some((x) => x.e.g && x.n === top.n), ganadora: ctx.ganadorDe(a, ctx.principal.id)[0] };
  }).filter(Boolean);
  const favorita = ctx.ganVistas.map((x) => ({ ...x, n: notaDe(x.e) })).filter((x) => x.n != null).sort((a, b) => b.n - a.n);
  const porDecada = new Map();
  for (const x of ctx.ganPrincipal) { const d = Math.floor(x.a / 10) * 10, o = porDecada.get(d) || { d, n: 0, v: 0 }; o.n++; if (ctx.verPeli(x.e).m) o.v++; porDecada.set(d, o); }
  return { notasG, notasN, mediaG: notasG.length ? mean(notasG) : null, mediaN: notasN.length ? mean(notasN) : null, faltan, juicios, coinciden: juicios.filter((x) => x.coincide).length, favorita, decadas: [...porDecada.values()].sort((a, b) => b.d - a.d) };
}
// botón de pendientes para una película que te falta
const btnPend = (f, cls = "icon-btn") => (ro() || !f ? "" : `<button class="${cls}" data-prpend="${esc(f.t || f.n)}" title="Guardar en pendientes" aria-label="Guardar en pendientes">${icon("bookmark")}</button>`);
// letras de las propuestas (se cargan solo al entrar en Premios)
function fuentesPremios() { cargarFuentes("fuentesPremios", "family=Playfair+Display:ital,wght@0,500;0,700;0,800;0,900;1,500&family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;0,8..60,700;1,8..60,400&family=IBM+Plex+Mono:wght@400;500;600&family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700;12..96,800"); }

// la entrada de VIEWS.premios para las propuestas
async function premiosPropuesta(v, qs, prop) {
  fuentesPremios();
  const barra = barraPropuestas(prop, qs);
  v.innerHTML = `${barra}<div class="pp pp-${prop}" id="ppCuerpo"><div class="cargando"><span class="bobina"></span>Abriendo el sobre…</div></div>`;
  let ctx = null;
  try { ctx = await ctxPremio(v, qs, prop); } catch (e) { $("#ppCuerpo").innerHTML = `<div class="empty"><div class="h2">${esc(e.message || "No se pudo cargar")}</div>Prueba en un rato.</div>`; return; }
  if (ctx === "fuera" || route().name !== "premios") return;
  const cuerpo = $("#ppCuerpo"); if (!cuerpo) return;
  await VISTAS_PREMIOS[prop](cuerpo, qs, ctx);
}
