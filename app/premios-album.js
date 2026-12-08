/* Filora · Premios · Propuesta D «Álbum»: colecciona las ganadoras como cromos. Páginas por década, huecos numerados, sobres y cartas de récord. */
VISTAS_PREMIOS.d = async (v, qs, ctx) => {
  if (!ctx) return abPortada(v);
  const tabs = [["", "El álbum"], ["edicion", "Sobre del año"], ["records", "Cartas de récord"], ["tu", "Logros"]];
  const k = ctx.ver === "historia" ? "" : ctx.ver;
  const R = k === "records" ? ctx.records(alcanceDe(ctx, qs)) : null;
  const n = ctx.ganPrincipal.length, vis = ctx.ganVistas.length;
  v.innerHTML = `<div class="ab" style="--ab-c:${COLOR_PREMIO[ctx.id] || "#8f7cff"}">
    <header class="ab-cab">
      <a class="ab-volver" href="#/premios?d=d">${icon("chevleft")}Mis álbumes</a>
      <div class="ab-tapa-m"><span class="ab-est">${ctx.est()}</span><div><span class="ab-eye">Álbum oficial</span><h1 class="ab-h1">${esc(ctx.nombre)}</h1><p>${ctx.anios[ctx.anios.length - 1]}–${ctx.anios.find((a) => a <= new Date().getFullYear())} · ${ctx.cats.length} colecciones</p></div></div>
      <div class="ab-prog"><b>${vis}<small>/${n}</small></b><span>cromos de «${esc(corto(ctx.principal.n).toLowerCase())}»</span><span class="ab-pb"><i style="width:${n ? (100 * vis) / n : 0}%"></i></span></div>
    </header>
    <nav class="ab-tabs">${tabs.map(([x, l]) => `<a href="${ctx.enlace({ ver: x, rc: "" })}" class="${x === k ? "on" : ""}">${l}</a>`).join("")}</nav>
    <div class="ab-cuerpo">${k === "edicion" ? abSobre(ctx) : k === "records" ? abRecords(ctx, R) : k === "tu" ? abLogros(ctx) : abAlbum(ctx)}</div></div>`;
  despuesPremios(v, ctx, { edades: R && R.personas.length ? R : null });
};

// logros de un premio (los usan la portada y la pestaña Logros)
function abLogrosDe(id, w, mia) {
  const vistos = w.filter(([, t, i]) => mia(i, t)), V = new Set(vistos.map((x) => x[0]));
  const decs = new Map(); for (const [a] of w) { const d = Math.floor(a / 10) * 10; decs.set(d, [...(decs.get(d) || []), a]); }
  const decCompleta = [...decs].filter(([, A]) => A.every((a) => V.has(a))).map(([d]) => d);
  const ult5 = w.slice(-5), ult10 = w.slice(-10);
  const antes1970 = w.filter(([a]) => a < 1970);
  const L = [
    ["Primer cromo", "Ve una ganadora", vistos.length, 1],
    ["Coleccionista", "10 ganadoras", vistos.length, 10],
    ["Media colección", "La mitad de las ganadoras", vistos.length, Math.ceil(w.length / 2)],
    ["Al día", "Las 5 últimas ganadoras", ult5.filter(([, t, i]) => mia(i, t)).length, ult5.length],
    ["Esta década", "Las 10 últimas", ult10.filter(([, t, i]) => mia(i, t)).length, ult10.length],
    ["Arqueólogo", "5 ganadoras de antes de 1970", antes1970.filter(([, t, i]) => mia(i, t)).length, Math.min(5, antes1970.length)],
    ["Década completa", decCompleta.length ? `Completaste los ${decCompleta.map((d) => `${String(d).slice(2)}`).join(", ")}` : "Todas las ganadoras de una década", decCompleta.length ? 1 : 0, 1],
    ["Álbum completo", "Todas las ganadoras", vistos.length, w.length],
  ].filter((x) => x[3] > 0);
  return L.map(([t, d, h, m]) => ({ t, d, h: Math.min(h, m), m, ok: h >= m }));
}

async function abPortada(v) {
  v.innerHTML = `<div class="cargando"><span class="bobina"></span>Abriendo los álbumes…</div>`;
  const R = await resumenPremios(), vis = vistasResumen(R), mia = indiceColeccion();
  const nom = (id) => PREMIOS_ORDEN.find(([k]) => k === id)[1];
  const totW = R.reduce((s, r) => s + r.w.length, 0), totV = R.reduce((s, r) => s + vis[r.id], 0);
  const logros = R.flatMap((r) => abLogrosDe(r.id, r.w, mia).map((x) => ({ ...x, r })));
  const hechos = logros.filter((x) => x.ok), cerca = logros.filter((x) => !x.ok && x.h > 0).sort((a, b) => b.h / b.m - a.h / a.m).slice(0, 4);
  // el próximo cromo: la ganadora más reciente que te falta de cada premio
  const proximos = R.map((r) => ({ r, w: r.w.slice().reverse().find(([, t, i]) => !mia(i, t)) })).filter((x) => x.w).slice(0, 9);
  v.innerHTML = `<div class="ab ab-port">
    <header class="ab-cab ab-cab-p"><div><span class="ab-eye">Tu colección</span><h1 class="ab-h1">Álbumes de premios</h1>
      <p>Cada ganadora que ves es un cromo. Completa décadas, consigue logros y llena los nueve álbumes.</p></div>
      <div class="ab-prog"><b>${fmtInt(totV)}<small>/${fmtInt(totW)}</small></b><span>cromos en total · ${hechos.length} logros</span><span class="ab-pb"><i style="width:${totW ? (100 * totV) / totW : 0}%"></i></span></div></header>
    <section class="ab-estante">${R.map((r) => { const p = r.w.length ? (100 * vis[r.id]) / r.w.length : 0, ult = r.w.slice(-3).reverse();
      return `<a class="ab-tapa" href="#/premios?p=${r.id}&d=d" style="--ab-c:${COLOR_PREMIO[r.id]}"><span class="ab-tapa-cromos">${ult.map(([a, t, i, pp]) => `<span class="ab-mini ${mia(i, t) ? "" : "falta"}">${carteL({ p: pp, i, t })}</span>`).join("")}</span>
        <span class="ab-tapa-est">${estatuilla(r.id)}</span><b>${esc(nom(r.id))}</b><small>${r.desde}–${r.hasta}</small>
        <span class="ab-pb"><i style="width:${p.toFixed(1)}%"></i></span><span class="ab-tapa-n">${vis[r.id]} / ${r.w.length}</span></a>`; }).join("")}
      <a class="ab-tapa ab-tapa-otro" href="#/premios?ver=mios&d=d"><span class="ab-tapa-est">${estatuilla("laurel")}</span><b>Tus premios</b><small>Tu gala de cada año</small></a>
      <a class="ab-tapa ab-tapa-otro" href="#/premios?ver=todos&d=d"><span class="ab-tapa-est">${estatuilla("laurel")}</span><b>Más premios</b><small>Berlín, Venecia, Sundance…</small></a></section>
    ${proximos.length ? `<section class="ab-sec"><h2 class="ab-h2">Tus próximos cromos</h2><p class="ab-sub">La ganadora más reciente que te falta de cada álbum.</p>
      <div class="ab-fila">${proximos.map(({ r, w: [a, t, i, p, q] }) => { const f = { q, i, p, t };
        return `<div class="ab-cromo falta" style="--ab-c:${COLOR_PREMIO[r.id]}">${enlacePeli(f, null, carteL(f), "ab-cromo-i")}<span class="ab-cromo-n">${esc(nom(r.id))} ${a}</span><b>${esc(t)}</b><span class="ab-cromo-x">${afHTML(f, a)}${btnPend(f, "ab-pend")}</span></div>`; }).join("")}</div></section>` : ""}
    <section class="ab-sec ab-dos"><div><h2 class="ab-h2">Logros conseguidos · ${hechos.length}</h2>${hechos.length ? `<ul class="ab-logros">${hechos.slice(-10).reverse().map((x) => abLogro(x, nom(x.r.id))).join("")}</ul>` : `<p class="ab-sub">Todavía ninguno: ve una ganadora de cualquier premio.</p>`}</div>
      <div><h2 class="ab-h2">Casi lo tienes</h2><ul class="ab-logros">${cerca.map((x) => abLogro(x, nom(x.r.id))).join("") || `<p class="ab-sub">—</p>`}</ul></div></section></div>`;
  despuesPremios(v, null);
}
const abLogro = (x, premio = "") => `<li class="ab-logro ${x.ok ? "ok" : ""}"><span class="ab-medalla">${x.ok ? icon("check") : `${Math.round((100 * x.h) / x.m)}%`}</span><span><b>${esc(x.t)}</b>${premio ? ` <em>${esc(premio)}</em>` : ""}<small>${esc(x.d)}${x.ok ? "" : ` · ${x.h}/${x.m}`}</small></span></li>`;

// el cromo de una ganadora: vista a todo color con tu nota; si falta, en gris con su número, tu % y pendientes
function abCromo(ctx, a, e, num, extra = "") {
  const vista = ctx.vista(e), { f, m } = ctx.verPeli(e);
  return `<div class="ab-cromo ${vista ? "" : "falta"} ${e.h ? "persona" : ""} ${a === ctx.irA ? "ab-ir" : ""}">
    ${ctx.imagenE(e, "ab-cromo-i")}<span class="ab-num">${num}</span>${vista && m && m.nota != null ? `<span class="ab-pegat" style="--c:${scoreColor(m.nota)}">${fmt1(m.nota)}</span>` : ""}
    <span class="ab-cromo-n">${a}${extra}</span><b>${ctx.nombreE(e)}</b>${ctx.obraE(e) ? `<small>${ctx.obraE(e)}</small>` : ""}
    ${vista ? "" : `<span class="ab-cromo-x">${afHTML(f, a)}${btnPend(f, "ab-pend")}</span>`}</div>`;
}
// El álbum: una página por década con los huecos numerados
function abAlbum(ctx) {
  const c = ctx.cat, L = ctx.conCat(c.id).slice().reverse(); // de antiguo a reciente: el número del cromo
  const num = new Map(L.map((a, i) => [a, i + 1]));
  const a0 = ctx.masCerca(L, ctx.irA) || L[L.length - 1], dec = Math.floor(a0 / 10) * 10;
  const decs = [...new Set(L.map((a) => Math.floor(a / 10) * 10))];
  const vistasDe = (A) => A.filter((a) => ctx.ganadorDe(a, c.id).some(ctx.vista)).length;
  const pag = L.filter((a) => Math.floor(a / 10) * 10 === dec);
  const iDec = decs.indexOf(dec), ant = decs[iDec - 1], sig = decs[iDec + 1];
  const irDec = (d) => ctx.enlace({ ver: "", a: L.filter((x) => Math.floor(x / 10) * 10 === d).pop() });
  return `<div class="ab-catsel"><select class="select ab-sel" data-ir aria-label="Colección">${ctx.cats.map((x) => `<option value="${ctx.enlace({ ver: "", c: x.id, a: "" })}" ${x.id === c.id ? "selected" : ""}>${esc(corto(x.n))}</option>`).join("")}</select>
      <span class="ab-sub">${vistasDe(L)} de ${L.length} cromos</span></div>
    <nav class="ab-decs">${decs.map((d) => { const A = L.filter((x) => Math.floor(x / 10) * 10 === d), h = vistasDe(A);
      return `<a href="${irDec(d)}" class="${d === dec ? "on" : ""} ${h === A.length ? "llena" : ""}"><b>${String(d).slice(2)}s</b><span class="ab-pb"><i style="width:${(100 * h) / A.length}%"></i></span></a>`; }).join("")}</nav>
    <section class="ab-pagina"><header><span>Página ${iDec + 1}</span><h2 class="ab-h2">Los años ${dec}</h2><span>${vistasDe(pag)}/${pag.length}${vistasDe(pag) === pag.length ? " · ¡completa!" : ""}</span></header>
      <div class="ab-huecos">${pag.map((a) => { const G = ctx.ganadorDe(a, c.id);
        return G.length ? abCromo(ctx, a, G[0], num.get(a), G.length > 1 ? ` · ex aequo` : "") : `<div class="ab-cromo vacio"><span class="ab-num">${num.get(a)}</span><span class="ab-cromo-n">${a}</span><b>Sin ganador</b></div>`; }).join("")}</div>
      <footer>${ant != null ? `<a class="ab-hoja" href="${irDec(ant)}">${icon("chevleft")}Los ${ant}</a>` : "<span></span>"}${sig != null ? `<a class="ab-hoja" href="${irDec(sig)}">Los ${sig}${icon("chevright")}</a>` : "<span></span>"}</footer></section>`;
}
// Sobre del año: todas las categorías, la principal brillante
function abSobre(ctx) {
  const a = anioPP(ctx, ctx.anios), i = ctx.anios.indexOf(a), ant = ctx.anios[i + 1], sig = ctx.anios[i - 1];
  const cats = ctx.cats.filter((c) => ctx.ganadorDe(a, c.id).length);
  const tiene = cats.filter((c) => ctx.ganadorDe(a, c.id).some(ctx.vista)).length;
  return `<div class="ab-sobre-cab">${ant ? `<a class="ab-hoja" href="${ctx.enlace({ ver: "edicion", a: ant })}">${icon("chevleft")}${ant}</a>` : "<span></span>"}
      <div class="ab-sobre"><span class="ab-eye">Sobre</span><b>${a}</b><span>${cats.length} cromos · tienes ${tiene}</span><select class="select ab-sel" data-ir aria-label="Año">${ctx.anios.map((x) => `<option value="${ctx.enlace({ ver: "edicion", a: x })}" ${x === a ? "selected" : ""}>${x}</option>`).join("")}</select></div>
      ${sig ? `<a class="ab-hoja" href="${ctx.enlace({ ver: "edicion", a: sig })}">${sig}${icon("chevright")}</a>` : "<span></span>"}</div>
    <div class="ab-huecos ab-del-sobre">${cats.map((c, k) => { const e = ctx.ganadorDe(a, c.id)[0];
      return `<div class="ab-del ${k === 0 ? "brillo" : ""}"><span class="ab-del-c"><a href="${ctx.enlace({ ver: "", c: c.id, a })}">${esc(corto(c.n))}</a></span>${abCromo(ctx, a, e, k + 1)}</div>`; }).join("")}</div>`;
}
// Cartas de récord: estilo «cartas de comparar» con sus cifras
function abRecords(ctx, R) {
  const OF = oficiosPremio(ctx.D), alc = R.alcance;
  const carta = (x, pos, titulo) => `<article class="ab-carta ${pos === 1 ? "oro" : pos === 2 ? "plata" : pos === 3 ? "bronce" : ""}"><header><span class="ab-carta-pos">${pos}</span><span>${titulo}</span></header>
      <a class="ab-carta-f" href="#/persona?q=${x.q}">${fotoPersona(x)}</a><b class="ab-carta-n"><a href="#/persona?q=${x.q}">${esc(x.n)}</a></b>
      <dl><div><dt>Premios</dt><dd>${x.g}</dd></div><div><dt>Candidaturas</dt><dd>${x.c}</dd></div><div><dt>Acierto</dt><dd>${Math.round((100 * x.g) / (x.c || 1))}%</dd></div><div><dt>Años</dt><dd>${rangoAnios(x)}</dd></div>
        <div><dt>Mejor noche</dt><dd>${x.mejorEd[1] || 0}</dd></div><div><dt>Racha</dt><dd>${x.rachaC.n}</dd></div></dl></article>`;
  const cartaP = (x, pos) => { const m = ctx.mia(x.i, x.t);
    return `<article class="ab-carta peli ${pos === 1 ? "oro" : pos === 2 ? "plata" : pos === 3 ? "bronce" : ""}"><header><span class="ab-carta-pos">${pos}</span><span>${x.anio}</span></header>
      ${enlacePeli(x, m, carteL(x), "ab-carta-f")}<b class="ab-carta-n">${enlacePeli(x, m, esc(x.t))}</b>
      <dl><div><dt>Premios</dt><dd>${x.g}</dd></div><div><dt>Candidaturas</dt><dd>${x.n}</dd></div><div><dt>Tu nota</dt><dd>${m ? fmt1(m.nota) : "—"}</dd></div></dl></article>`; };
  const esp = [R.perfectos[0] && ["Nunca perdió", R.perfectos[0], `${R.perfectos[0].c} de ${R.perfectos[0].c}`], R.unaEdicion[0] && ["En una noche", R.unaEdicion[0], `${R.unaEdicion[0].mejorEd[1]} en ${R.unaEdicion[0].mejorEd[0]}`],
    R.masEspero[0] && ["La espera", R.masEspero[0], `${R.masEspero[0].antes} derrotas antes de ${R.masEspero[0].primeraG}`], R.sinGanar[0] && ["Sin suerte", R.sinGanar[0], `${R.sinGanar[0].c} candidaturas, ningún premio`],
    R.largas[0] && ["Carrera más larga", R.largas[0], `${R.largas[0].primera}–${R.largas[0].ultima}`]].filter(Boolean);
  return `<div class="ab-alc">${[["", "Todo"], ...OF.map(([k, l]) => ["of:" + k, l])].map(([k, l]) => `<a href="${ctx.enlace({ ver: "records", rc: k })}" class="${k === alc ? "on" : ""}">${esc(l)}</a>`).join("")}
      <select class="select ab-sel" data-ir aria-label="Una categoría"><option value="${ctx.enlace({ ver: "records", rc: "" })}">Una categoría…</option>${ctx.cats.map((c) => `<option value="${ctx.enlace({ ver: "records", rc: c.id })}" ${c.id === alc ? "selected" : ""}>${esc(corto(c.n))}</option>`).join("")}</select></div>
    ${R.masPremios.length ? `<section class="ab-sec"><h2 class="ab-h2">Los más premiados</h2><div class="ab-cartas">${R.masPremios.slice(0, 8).map((x, i) => carta(x, i + 1, "Más premios")).join("")}</div></section>` : ""}
    ${esp.length ? `<section class="ab-sec"><h2 class="ab-h2">Cromos especiales</h2><div class="ab-esp">${esp.map(([t, x, d]) => `<a class="ab-espc" href="#/persona?q=${x.q}">${fotoPersona(x)}<span><em>${t}</em><b>${esc(x.n)}</b><small>${d}</small></span></a>`).join("")}</div></section>` : ""}
    ${R.pelisPremios.length ? `<section class="ab-sec"><h2 class="ab-h2">Las películas más premiadas</h2><div class="ab-cartas">${R.pelisPremios.slice(0, 8).map((x, i) => cartaP(x, i + 1)).join("")}</div></section>` : ""}
    ${R.personas.length ? `<section class="ab-sec"><h2 class="ab-h2">Edades</h2><div class="ab-edades" data-edades><div class="cargando"><span class="bobina"></span>Buscando fechas de nacimiento…</div></div></section>` : ""}`;
}
// Logros de este premio y el siguiente cromo que conseguir
function abLogros(ctx) {
  const w = ctx.ganPrincipal.slice().reverse().map((x) => { const f = ctx.verPeli(x.e).f || x.e; return [x.a, f.t || f.n || x.e.n, f.i, f.p, f.q]; });
  const L = abLogrosDe(ctx.id, w, ctx.mia), T = tuPremio(ctx);
  const sig = T.faltan.slice(0, 40);
  return `<div class="ab-dos"><section><h2 class="ab-h2">Logros · ${L.filter((x) => x.ok).length} de ${L.length}</h2><ul class="ab-logros">${L.map((x) => abLogro(x)).join("")}</ul></section>
      <section><h2 class="ab-h2">Tu colección en cifras</h2><dl class="ab-cifras">
        <div><dt>Cromos</dt><dd>${ctx.ganVistas.length}/${ctx.ganPrincipal.length}</dd></div>
        ${T.mediaG != null ? `<div><dt>Tu media a las ganadoras</dt><dd>${fmt1(T.mediaG)}</dd></div>` : ""}
        ${T.mediaN != null ? `<div><dt>A las que perdieron</dt><dd>${fmt1(T.mediaN)}</dd></div>` : ""}
        ${T.juicios.length ? `<div><dt>Coincides con el jurado</dt><dd>${T.coinciden}/${T.juicios.length}</dd></div>` : ""}
        ${T.favorita[0] ? `<div><dt>Tu cromo favorito</dt><dd>${esc((ctx.verPeli(T.favorita[0].e).f || {}).t || T.favorita[0].e.n)} · ${fmt1(T.favorita[0].n)}</dd></div>` : ""}</dl></section></div>
    ${sig.length ? `<section class="ab-sec"><h2 class="ab-h2">Los cromos que te faltan</h2><p class="ab-sub">Ordenados por lo que te pueden gustar: el primero es el siguiente que conseguir.</p>
      <div class="ab-huecos" data-orden-af>${sig.map((x) => { const f = x.f; return `<div class="ab-cromo falta">${ctx.cartelE(x.e, "ab-cromo-i")}<span class="ab-cromo-n">${x.a}</span><b>${enlacePeli(f, null, esc(f.t || f.n))}</b><span class="ab-cromo-x">${afHTML(f, x.a)}${btnPend(f, "ab-pend")}</span></div>`; }).join("")}</div></section>` : ""}`;
}
