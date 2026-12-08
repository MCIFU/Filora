/* ============================================================
   Tus premios (#/premios?ver=mios&a=AAAA&m=visto|estreno)
   Una gala por año con solo las películas que has visto: la ganadora es la de mejor nota tuya
   (a igualdad, la de mejor nota de las webs) y las candidatas, las siguientes.
   Año = el año en que la viste (m=visto, por defecto) o el de su estreno (m=estreno).
   ============================================================ */
S.mp_ = { modo: "visto" };
const MP_GENEROS = [["Animación", "Mejor película de animación"], ["Documental", "Mejor documental"], ["Comedia", "Mejor comedia"], ["Terror", "Mejor película de terror"],
  ["Ciencia ficción", "Mejor ciencia ficción"], ["Thriller", "Mejor thriller"], ["Acción", "Mejor película de acción"], ["Romance", "Mejor película romántica"]];
const mpAnio = (p, modo) => (modo === "estreno" ? (p.anio ? String(p.anio) : "") : String(p.fechaVisto || p["añadido"] || "").slice(0, 4));
const mpWebs = (p) => { const w = notasWebDe(p); return w.length ? mean(w.map((x) => x[1])) : null; };
const mpOrden = (a, b) => b.nota - a.nota || (mpWebs(b) ?? 0) - (mpWebs(a) ?? 0) || (a.titulo || "").localeCompare(b.titulo || "", "es");
const mpPaises = (p) => String(p.pais || "").split(/,\s*|\s+y\s+/).map((x) => x.trim()).filter(Boolean);
function mpEnCine(p) {
  const cines = new Set((typeof misCines === "function" ? misCines() : []).map((c) => norm(c.nombre)));
  return !!p.lugar && (cines.has(norm(p.lugar)) || /cine|ocine|yelmo|kinepolis|cinesa|odeon|mk2|renoir|verdi|golem/i.test(p.lugar));
}

// Personas (dirección, interpretación): cuenta la media de tus notas a sus películas del año, con un pequeño extra por repetir
function mpPersonas(L, deQuien) {
  const M = new Map();
  for (const p of L) for (const x of deQuien(p)) {
    const k = norm(x.n); if (!k) continue;
    const e = M.get(k) || { n: x.n, q: x.q, pelis: [] };
    e.q = e.q || x.q; e.pelis.push(p); M.set(k, e);
  }
  return [...M.values()].map((e) => { e.pelis.sort(mpOrden); e.media = mean(e.pelis.map((p) => p.nota)); e.punt = e.media + 0.15 * (e.pelis.length - 1); return e; })
    .sort((a, b) => b.punt - a.punt || b.pelis[0].nota - a.pelis[0].nota);
}

// Las categorías de un año: [{id, n, tipo: "peli"|"persona", items, nota?}]
function mpCategorias(L) {
  const C = [], peli = (id, n, items, extra = {}) => { if (items.length) C.push({ id, n, tipo: "peli", items: items.slice(0, 5), ...extra }); };
  const O = [...L].sort(mpOrden);
  peli("pelicula", "Mejor película", O);
  const dir = mpPersonas(L, (p) => splitDir(p.director).map((n) => ({ n })));
  if (dir.length >= 2) C.push({ id: "direccion", n: "Mejor dirección", tipo: "persona", items: dir.slice(0, 5) });
  const rep = mpPersonas(L, (p) => (p.reparto || []).slice(0, 3));
  if (rep.length >= 2) C.push({ id: "interpretacion", n: "Mejor interpretación", tipo: "persona", items: rep.slice(0, 5), pie: "De los tres primeros del reparto de cada película" });
  const esp = O.filter((p) => mpPaises(p).includes("España"));
  if (esp.length >= 2) peli("espanola", "Mejor película española", esp);
  const intl = O.filter((p) => { const ps = mpPaises(p); return ps.length && !ps.includes("España") && !ps.includes("Estados Unidos"); });
  if (intl.length >= 2) peli("internacional", "Mejor película internacional", intl, { pie: "Ni de España ni de Estados Unidos" });
  const cine = O.filter(mpEnCine);
  if (cine.length >= 2) peli("cine", "Mejor película en el cine", cine);
  for (const [g, n] of MP_GENEROS) { const G = O.filter((p) => (p.generos || []).includes(g)); if (G.length >= 2) peli("g-" + norm(g), n, G); }
  // la crítica y tú
  const conWebs = L.map((p) => ({ p, w: mpWebs(p) })).filter((x) => x.w != null);
  const critica = [...conWebs].sort((a, b) => b.w - a.w).map((x) => x.p);
  if (critica.length >= 2) peli("critica", "Premio de la crítica", critica, { pie: "La que más gustó a las webs (FilmAffinity, IMDb, Letterboxd y SensaCine) de las que viste", nota: "webs" });
  const sorpresa = conWebs.filter((x) => x.p.nota - x.w >= 1).sort((a, b) => (b.p.nota - b.w) - (a.p.nota - a.w)).map((x) => x.p);
  if (sorpresa.length) peli("sorpresa", "La gran sorpresa", sorpresa, { pie: "Le diste mucha más nota que las webs", nota: "dif" });
  const decep = conWebs.filter((x) => x.w - x.p.nota >= 1).sort((a, b) => (b.w - b.p.nota) - (a.w - a.p.nota)).map((x) => x.p);
  if (decep.length) peli("decepcion", "La gran decepción", decep, { pie: "Las webs la ponen mucho mejor que tú", nota: "dif" });
  return C;
}

// Tu palmarés de todos los años: quién se lleva más premios tuyos
function mpPalmares(porAnio) {
  const D = new Map(), A = new Map(), sumar = (M, e, a) => { const k = norm(e.n); const x = M.get(k) || { n: e.n, q: e.q, anios: [] }; x.anios.push(a); M.set(k, x); };
  for (const [a, C] of porAnio) for (const c of C) {
    if (c.id === "direccion") sumar(D, c.items[0], a);
    if (c.id === "interpretacion") sumar(A, c.items[0], a);
  }
  const top = (M) => [...M.values()].filter((x) => x.anios.length >= 2).sort((a, b) => b.anios.length - a.anios.length).slice(0, 6);
  return { dir: top(D), act: top(A) };
}

function misPremiosHTML(qs) {
  const st = S.mp_;
  const modo = qs.get("m") === "estreno" ? "estreno" : qs.get("m") === "visto" ? "visto" : st.modo;
  st.modo = modo;
  const vistas = (S.db.peliculas || []).filter((p) => p.nota != null);
  const porAnio = new Map();
  for (const p of vistas) { const a = mpAnio(p, modo); if (/^\d{4}$/.test(a)) (porAnio.get(a) || porAnio.set(a, []).get(a)).push(p); }
  const anios = [...porAnio.keys()].filter((a) => porAnio.get(a).length >= 3).sort((a, b) => b - a);
  const link = (c) => { const p = new URLSearchParams({ ver: "mios", m: modo, ...c }); for (const [k, x] of [...p]) if (!x) p.delete(k); return `#/premios?${p}`; };
  const segModo = `<div class="seg mp-modo">${[["visto", "Por el año en que las viste"], ["estreno", "Por su año de estreno"]].map(([k, l]) => `<a href="${link({ m: k })}" class="${modo === k ? "on" : ""}">${l}</a>`).join("")}</div>`;
  const cab = (extra = "") => `<div class="mp-cab"><div><h1 class="h1">Tus premios</h1><p>Una gala por año con solo las películas que has visto: gana la que mejor nota le diste.</p></div>${segModo}</div>${extra}`;
  if (!anios.length) return cab(`<div class="empty"><div class="h2">Aún no hay gala</div>Hace falta un año con al menos 3 películas con nota${modo === "visto" ? " y fecha" : ""}.</div>`);
  const a = anios.includes(qs.get("a")) ? qs.get("a") : anios.includes(st.a) ? st.a : anios[0];
  st.a = a;
  const L = porAnio.get(a), C = mpCategorias(L), i = anios.indexOf(a);
  const todas = new Map(anios.map((x) => [x, mpCategorias(porAnio.get(x))]));
  const pal = mpPalmares(todas);
  const n = (x) => (x.nota === "webs" ? (p) => scoreBadge(Math.round(mpWebs(p) * 10) / 10) : x.nota === "dif" ? (p) => `${scoreBadge(p.nota)}<span class="mp-dif">webs ${fmt1(mpWebs(p))}</span>` : (p) => scoreBadge(p.nota));
  const tarjetaPeli = (c, p, gana) => gana
    ? `<div class="pv-w vista"><a class="pv-w-c" href="#/coleccion?ficha=${encodeURIComponent(p.id)}">${posterHTML(p)}<span class="pv-sello">${estatuilla("laurel")} Ganadora</span></a><b class="pv-w-t"><a href="#/coleccion?ficha=${encodeURIComponent(p.id)}">${esc(p.titulo)}</a></b><span class="pv-obra">${esc([p.anio, splitDir(p.director)[0]].filter(Boolean).join(" · "))}</span><span class="pv-tu mp-tu">${n(c)(p)}</span></div>`
    : `<div class="pv-nc vista"><a class="pv-nc-c" href="#/coleccion?ficha=${encodeURIComponent(p.id)}">${posterHTML(p)}</a><span class="pv-nc-t"><a href="#/coleccion?ficha=${encodeURIComponent(p.id)}">${esc(p.titulo)}</a></span><span class="pv-tu mp-tu">${n(c)(p)}</span></div>`;
  const tarjetaPersona = (e, gana) => { const enl = e.q ? `#/persona?q=${e.q}` : `#/persona?n=${encodeURIComponent(e.n)}`, p = e.pelis[0];
    const obra = `${esc(p.titulo)}${e.pelis.length > 1 ? ` y ${e.pelis.length - 1} más` : ""}`;
    return gana
      ? `<div class="pv-w es-persona vista"><a class="pv-w-c" href="${enl}">${fotoPersona(e)}<span class="pv-sello">${estatuilla("laurel")} Ganador</span></a><b class="pv-w-t"><a href="${enl}">${esc(e.n)}</a></b><span class="pv-obra">${obra}</span><span class="pv-tu mp-tu">${scoreBadge(Math.round(e.media * 10) / 10)}</span></div>`
      : `<div class="pv-nc vista"><a class="pv-nc-c" href="${enl}">${fotoPersona(e, 200)}</a><span class="pv-nc-t"><a href="${enl}">${esc(e.n)}</a></span><span class="pv-nc-s">${obra}</span><span class="pv-tu mp-tu">${scoreBadge(Math.round(e.media * 10) / 10)}</span></div>`; };
  const cat = (c) => `<section class="pv-ha2 mp-cat" id="mp-${c.id}">
    <div class="pv-ha-a"><b class="mp-cat-t">${esc(c.n)}</b><span>${c.items.length > 1 ? `${c.items.length} candidat${c.tipo === "persona" ? "os" : "as"}` : "Sin rival"}</span>${c.pie ? `<span>${esc(c.pie)}</span>` : ""}</div>
    <div class="pv-grid">${c.items.map((x, j) => (c.tipo === "persona" ? tarjetaPersona(x, j === 0) : tarjetaPeli(c, x, j === 0))).join("")}</div></section>`;
  // ganadoras de cada año (Mejor película) en una tira
  const historico = anios.map((x) => { const g = todas.get(x)[0].items[0]; return `<a href="${link({ a: x })}" class="mp-hist ${x === a ? "on" : ""}"><span class="mp-hist-c">${posterHTML(g)}</span><b>${x}</b><span>${esc(g.titulo)}</span></a>`; }).join("");
  const palm = (t, L2) => (L2.length ? `<div class="mp-palm"><div class="sub">${t}</div><ol>${L2.map((x) => `<li><a href="${x.q ? `#/persona?q=${x.q}` : `#/persona?n=${encodeURIComponent(x.n)}`}">${esc(x.n)}</a><span>${x.anios.length} premios · ${x.anios.sort().join(", ")}</span></li>`).join("")}</ol></div>` : "");
  const enCine = L.filter(mpEnCine).length;
  return cab(`
    <nav class="pv-decs mp-anios" aria-label="Año">${anios.map((x) => `<a href="${link({ a: x })}" class="${x === a ? "on" : ""}">${x}<small>${porAnio.get(x).length}</small></a>`).join("")}</nav>
    <div class="pv-hcab"><h2 class="pv-cat-t">Gala ${a}</h2>
      <div class="pv-hres"><span><b>${L.length}</b> películas ${modo === "visto" ? `vistas en ${a}` : `de ${a} vistas`}</span><span><b>${fmt1(mean(L.map((p) => p.nota)))}</b> tu media</span>${modo === "visto" && enCine ? `<span><b>${enCine}</b> en el cine</span>` : ""}<span><b>${C.length}</b> categorías</span></div></div>
    <div class="pv-hist">${C.map(cat).join("")}</div>
    <div class="pv-pag">${anios[i + 1] ? `<a class="btn" href="${link({ a: anios[i + 1] })}">${icon("chevleft")}Gala ${anios[i + 1]}</a>` : "<span></span>"}<span class="dim">${i + 1} de ${anios.length}</span>${i > 0 ? `<a class="btn" href="${link({ a: anios[i - 1] })}">Gala ${anios[i - 1]}${icon("chevright")}</a>` : "<span></span>"}</div>
    <section class="mp-todas">${sectionHead("Tu mejor película de cada año")}<div class="mp-hist-tira">${historico}</div>
      ${pal.dir.length || pal.act.length ? `<div class="mp-palms">${palm("Más premios a la mejor dirección", pal.dir)}${palm("Más premios a la mejor interpretación", pal.act)}</div>` : ""}</section>`);
}
