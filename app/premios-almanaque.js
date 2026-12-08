/* Filora · Premios · Propuesta B «Almanaque»: el anuario impreso. Papel crema, tinta, serifa, índices con puntos, tablas y notas al margen. */
VISTAS_PREMIOS.b = async (v, qs, ctx) => {
  if (!ctx) return almPortada(v);
  const tabs = [["", "I", "La tabla"], ["historia", "II", "Una categoría"], ["edicion", "III", "La edición"], ["records", "IV", "Datos y cifras"], ["tu", "V", "Tu cuaderno"]];
  const R = ctx.ver === "records" ? ctx.records(alcanceDe(ctx, qs)) : null;
  const ultimo = ctx.anios.find((a) => a <= new Date().getFullYear()) || ctx.anios[0];
  v.innerHTML = `<article class="al-hoja">
    <header class="al-cab">
      <div class="al-cab-l"><a href="#/premios?d=b">Almanaque de los premios</a><span>Edición de ${new Date().getFullYear()}</span></div>
      <h1 class="al-h1">${esc(ctx.nombre)}</h1>
      <p class="al-sub">${esc(ctx.org)} · ${ctx.anios[ctx.anios.length - 1]}–${ultimo} · ${ctx.anios.length} ediciones · ${ctx.cats.length} categorías</p>
      <p class="al-entrada">${esc(ctx.txt)}</p>
    </header>
    <nav class="al-indice">${tabs.map(([k, n, l]) => `<a href="${ctx.enlace({ ver: k, rc: "" })}" class="${k === ctx.ver ? "on" : ""}"><span class="al-num">${n}.</span>${l}</a>`).join("")}</nav>
    <div class="al-cuerpo">${ctx.ver === "historia" ? almHistoria(ctx) : ctx.ver === "edicion" ? almEdicion(ctx) : ctx.ver === "records" ? almRecords(ctx, R) : ctx.ver === "tu" ? almTu(ctx) : almTabla(ctx)}</div>
    <footer class="al-pie">Datos: Wikidata y Wikipedia · Tus notas: Filora · ● vista por ti</footer>
  </article>`;
  despuesPremios(v, ctx, { edades: R && R.personas.length ? R : null });
};

const almPuntos = (izq, der, cls = "") => `<span class="al-fila ${cls}"><span class="al-izq">${izq}</span><span class="al-pts" aria-hidden="true"></span><span class="al-der">${der}</span></span>`;
const almVisto = (si) => (si ? `<span class="al-bola" title="La has visto">●</span>` : "");

async function almPortada(v) {
  v.innerHTML = `<div class="cargando"><span class="bobina"></span>Imprimiendo el almanaque…</div>`;
  const R = await resumenPremios(), vis = vistasResumen(R), mia = indiceColeccion();
  const nom = (id) => PREMIOS_ORDEN.find(([k]) => k === id)[1];
  const tot = R.reduce((s, r) => s + r.cand, 0), totW = R.reduce((s, r) => s + r.w.length, 0), totV = R.reduce((s, r) => s + vis[r.id], 0);
  const masAntiguo = R.slice().sort((a, b) => a.desde - b.desde)[0], masPeli = R.filter((r) => r.topPeli).sort((a, b) => b.topPeli.g - a.topPeli.g)[0], masPers = R.filter((r) => r.topPersona).sort((a, b) => b.topPersona.g - a.topPersona.g)[0];
  v.innerHTML = `<article class="al-hoja al-portada">
    <header class="al-cab al-cab-p"><div class="al-cab-l"><span>Filora</span><span>Edición de ${new Date().getFullYear()}</span></div>
      <h1 class="al-h1">Almanaque de los premios</h1>
      <p class="al-sub">Nueve certámenes · ${fmtInt(tot)} candidaturas · ${fmtInt(totW)} ganadoras del premio mayor, de las que has visto ${fmtInt(totV)}</p></header>
    <section class="al-sec"><h2 class="al-h2">Índice</h2>
      <ol class="al-toc">${R.map((r, i) => { const ult = r.w[r.w.length - 1];
        return `<li><a href="#/premios?p=${r.id}&d=b">${almPuntos(`<span class="al-num">${i + 1}.</span><b>${esc(nom(r.id))}</b> <small>desde ${r.desde}</small>`, `${vis[r.id]}/${r.w.length} <small>vistas</small>`)}</a>
          <p class="al-toc-d">${r.ed} ediciones, ${r.cats} categorías. ${esc(r.principal)}${ult ? `: la última, <i>${esc(ult[1])}</i> (${ult[0]})${almVisto(mia(ult[2], ult[1]))}` : ""}.</p></li>`; }).join("")}
        <li><a href="#/premios?ver=mios&d=b">${almPuntos(`<span class="al-num">10.</span><b>Tus premios</b>`, "tu gala de cada año")}</a></li>
        <li><a href="#/premios?ver=todos&d=b">${almPuntos(`<span class="al-num">11.</span><b>Otros premios</b>`, "Berlín, Venecia, Sundance…")}</a></li></ol></section>
    <section class="al-sec al-dos"><div>
      <h2 class="al-h2">Efemérides</h2>
      <p class="al-p"><span class="al-cap">E</span>l más antiguo de los nueve es el ${esc(nom(masAntiguo.id))}, que se entrega desde ${masAntiguo.desde}.
      ${masPeli ? `La película más premiada en una sola noche es <i>${esc(masPeli.topPeli.t)}</i>, con ${masPeli.topPeli.g} premios ${esc(deNombre(nom(masPeli.id)))} en ${masPeli.topPeli.a}.` : ""}
      ${masPers ? `Y la persona que más veces ha subido a recogerlo es ${esc(masPers.topPersona.n)}: ${masPers.topPersona.g} ${esc(nom(masPers.id))} de ${masPers.topPersona.c} candidaturas.` : ""}</p></div>
      <div><h2 class="al-h2">Las más premiadas</h2><table class="al-tab"><tbody>${R.filter((r) => r.topPeli).map((r) => `<tr><td>${esc(nom(r.id))}</td><td><i>${enlacePeli({ q: r.topPeli.q, i: r.topPeli.i, t: r.topPeli.t }, mia(r.topPeli.i, r.topPeli.t), esc(r.topPeli.t))}</i>${almVisto(mia(r.topPeli.i, r.topPeli.t))}</td><td class="n">${r.topPeli.g}</td></tr>`).join("")}</tbody></table></div></section>
    <section class="al-sec"><h2 class="al-h2">Quién más ha ganado</h2><table class="al-tab al-tab-l"><thead><tr><th>Premio</th><th>Persona</th><th class="n">Premios</th><th class="n">Candidaturas</th></tr></thead><tbody>${R.filter((r) => r.topPersona).map((r) => `<tr><td>${esc(nom(r.id))}</td><td><a href="#/persona?q=${r.topPersona.q}">${esc(r.topPersona.n)}</a></td><td class="n">${r.topPersona.g}</td><td class="n">${r.topPersona.c}</td></tr>`).join("")}</tbody></table></section>
  </article>`;
  despuesPremios(v, null);
}
const deNombre = (n) => (/^[ÓO]scar|^Goya|^César|^Globo|^BAFTA|^Emmy|^Feroz/.test(n) ? `del ${n}` : `de ${n}`);

// I. La tabla: años × categorías principales, una década cada vez
function almTabla(ctx) {
  const cols = ctx.cats.slice(0, 6), L = ctx.anios;
  const a0 = anioPP(ctx, L), dec = Math.floor(a0 / 10) * 10;
  const decs = [...new Set(L.map((a) => Math.floor(a / 10) * 10))];
  const celda = (a, c) => { const G = ctx.ganadorDe(a, c.id); if (!G.length) return `<td class="al-v">—</td>`;
    return `<td>${G.slice(0, 2).map((e) => `<span class="al-c">${ctx.nombreE(e)}${almVisto(ctx.vista(e))}${e.h && ctx.obraE(e) ? `<small>${ctx.obraE(e)}</small>` : ""}</span>`).join("")}</td>`; };
  return `<p class="al-p al-intro">Las ${cols.length} categorías principales, década a década. Toca un año para ver su edición entera o el nombre de una categoría para toda su historia.</p>
    <nav class="al-decs">${decs.map((d) => `<a href="${ctx.enlace({ ver: "", a: L.find((x) => Math.floor(x / 10) * 10 === d) })}" class="${d === dec ? "on" : ""}">${d}</a>`).join("")}</nav>
    <div class="al-tabla-w"><table class="al-tab al-matriz"><thead><tr><th>Año</th>${cols.map((c) => `<th><a href="${ctx.enlace({ ver: "historia", c: c.id, a: "" })}">${esc(corto(c.n))}</a></th>`).join("")}</tr></thead>
      <tbody>${L.filter((a) => Math.floor(a / 10) * 10 === dec && cols.some((c) => ctx.ganadorDe(a, c.id).length)).map((a) => `<tr><th><a href="${ctx.enlace({ ver: "edicion", a })}">${a}</a></th>${cols.map((c) => celda(a, c)).join("")}</tr>`).join("")}</tbody></table></div>`;
}

// II. Una categoría: entradas de almanaque con tu nota al margen
function almHistoria(ctx) {
  const c = ctx.cat, L = ctx.conCat(c.id), a0 = anioPP(ctx, L), dec = Math.floor(a0 / 10) * 10;
  const decs = [...new Set(L.map((a) => Math.floor(a / 10) * 10))];
  const vistas = L.filter((a) => ctx.ganadorDe(a, c.id).some(ctx.vista)).length;
  return `<div class="al-catcab"><select class="select al-sel" data-ir aria-label="Categoría">${ctx.cats.map((x) => `<option value="${ctx.enlace({ ver: "historia", c: x.id, a: "" })}" ${x.id === c.id ? "selected" : ""}>${esc(corto(x.n))}</option>`).join("")}</select>
      <span class="al-meta">${L.length} años · desde ${L[L.length - 1]} · has visto ${vistas} ganador${c.persona ? "es" : "as"}</span></div>
    <nav class="al-decs">${decs.map((d) => `<a href="${ctx.enlace({ ver: "historia", a: L.find((x) => Math.floor(x / 10) * 10 === d) })}" class="${d === dec ? "on" : ""}">${d}</a>`).join("")}</nav>
    <div class="al-entradas">${L.filter((a) => Math.floor(a / 10) * 10 === dec).map((a) => { const T = ctx.candDe(a, c.id), G = T.filter((e) => e.g), N = T.filter((e) => !e.g);
      const margen = G.map((e) => ctx.tuyaE(e, a)).join("");
      return `<div class="al-ent ${a === ctx.irA ? "al-ir" : ""}"><span class="al-ano">${a}</span>
        <p class="al-p">${G.length ? G.map((e) => `<b>${ctx.nombreE(e)}</b>${ctx.obraE(e) ? `, por <i>${ctx.obraE(e)}</i>` : ""}${almVisto(ctx.vista(e))}`).join(" y ") : "<i>Desierto o sin dato.</i>"}${N.length ? `. <span class="al-cand">Candidat${c.persona ? "os" : "as"}: ${N.map((e) => `${ctx.nombreE(e)}${ctx.obraE(e) ? ` (<i>${ctx.obraE(e)}</i>)` : ""}${almVisto(ctx.vista(e))}`).join("; ")}.</span>` : "."}</p>
        <span class="al-margen">${margen}</span></div>`; }).join("")}</div>`;
}

// III. La edición: programa impreso a dos columnas
function almEdicion(ctx) {
  const a = anioPP(ctx, ctx.anios), i = ctx.anios.indexOf(a), ant = ctx.anios[i + 1], sig = ctx.anios[i - 1];
  const cats = ctx.cats.filter((c) => ctx.candDe(a, c.id).length);
  const total = cats.reduce((s, c) => s + ctx.candDe(a, c.id).length, 0);
  // la más nominada de la noche
  const porPeli = new Map();
  for (const c of cats) for (const e of ctx.candDe(a, c.id)) { const f = peliDe(e); if (!f || !f.q) continue; const o = porPeli.get(f.q) || { f, n: 0, g: 0 }; o.n++; if (e.g) o.g++; porPeli.set(f.q, o); }
  const top = [...porPeli.values()].sort((x, y) => y.g - x.g || y.n - x.n).slice(0, 5);
  return `<div class="al-ed-nav">${ant ? `<a href="${ctx.enlace({ ver: "edicion", a: ant })}">${icon("chevleft")}${ant}</a>` : "<span></span>"}
      <div><span class="al-meta">${ctx.anios.length - i}.ª edición</span><b class="al-ed-a">${a}</b><select class="select al-sel" data-ir aria-label="Año">${ctx.anios.map((x) => `<option value="${ctx.enlace({ ver: "edicion", a: x })}" ${x === a ? "selected" : ""}>${x}</option>`).join("")}</select></div>
      ${sig ? `<a href="${ctx.enlace({ ver: "edicion", a: sig })}">${sig}${icon("chevright")}</a>` : "<span></span>"}</div>
    <p class="al-p al-intro">${cats.length} categorías y ${total} candidaturas.${top.length ? ` La noche fue de <i>${enlacePeli(top[0].f, ctx.mia(top[0].f.i, top[0].f.t), esc(top[0].f.t || top[0].f.n))}</i>, con ${top[0].g} premio${top[0].g === 1 ? "" : "s"} de ${top[0].n} candidaturas.` : ""}</p>
    ${top.length > 1 ? `<table class="al-tab al-tab-l al-noche"><thead><tr><th>Película</th><th class="n">Premios</th><th class="n">Candidaturas</th></tr></thead><tbody>${top.map((x) => `<tr><td><i>${enlacePeli(x.f, ctx.mia(x.f.i, x.f.t), esc(x.f.t || x.f.n))}</i>${almVisto(ctx.mia(x.f.i, x.f.t))}</td><td class="n">${x.g}</td><td class="n">${x.n}</td></tr>`).join("")}</tbody></table>` : ""}
    <div class="al-programa">${cats.map((c) => { const L = ctx.candDe(a, c.id), G = L.filter((e) => e.g), N = L.filter((e) => !e.g);
      return `<section class="al-pr"><h3><a href="${ctx.enlace({ ver: "historia", c: c.id, a })}">${esc(corto(c.n))}</a></h3>
        ${G.map((e) => `<p class="al-pr-g">${ctx.nombreE(e)}${ctx.obraE(e) ? ` <i>${ctx.obraE(e)}</i>` : ""}${almVisto(ctx.vista(e))}</p>`).join("") || `<p class="al-v">Sin dato</p>`}
        ${N.length ? `<p class="al-pr-n">${N.map((e) => `${ctx.nombreE(e)}${ctx.obraE(e) ? ` <i>${ctx.obraE(e)}</i>` : ""}${almVisto(ctx.vista(e))}`).join(" · ")}</p>` : ""}</section>`; }).join("")}</div>`;
}

// IV. Datos y cifras: tablas numeradas con barras finas y «¿Sabías que…?»
function almRecords(ctx, R) {
  const OF = oficiosPremio(ctx.D), alc = R.alcance;
  let n = 0;
  const tabla = (t, L, val, det, nombre) => { if (!L.length) return ""; n++; const max = val(L[0]) || 1;
    return `<section class="al-dato"><h3><span class="al-num">Tabla ${n}.</span> ${t}</h3><table class="al-tab al-tab-l"><tbody>${L.slice(0, 10).map((x, i) => `<tr><td class="al-pos">${i + 1}</td><td>${nombre(x)}<small>${det(x)}</small></td><td class="al-barra"><i style="width:${Math.round((100 * val(x)) / max)}%"></i></td><td class="n">${val(x)}</td></tr>`).join("")}</tbody></table></section>`; };
  const nomP = (x) => `<a href="#/persona?q=${x.q}">${esc(x.n)}</a>`, nomF = (x) => `<i>${enlacePeli(x, ctx.mia(x.i, x.t), esc(x.t))}</i>${almVisto(ctx.mia(x.i, x.t))}`;
  const gan = R.personas.filter((x) => x.g).length, P1 = R.perfectos[0], UE = R.unaEdicion[0], LA = R.largas[0], ES = R.masEspero[0], RG = R.rachaG[0];
  const sabias = [
    gan ? `${Math.round((100 * R.aLaPrimera.length) / gan)} de cada 100 ganadores lo consiguieron en su primera candidatura.` : "",
    P1 ? `${nomP(P1)} fue candidato ${P1.c} veces y ganó las ${P1.c}.` : "",
    UE ? `${nomP(UE)} se llevó ${UE.mejorEd[1]} en una sola noche, la de ${UE.mejorEd[0]}.` : "",
    ES ? `${nomP(ES)} perdió ${ES.antes} veces antes de ganar por fin en ${ES.primeraG}.` : "",
    RG ? `${nomP(RG)} ganó ${RG.rachaG.n} ediciones seguidas a partir de ${RG.rachaG.desde}.` : "",
    LA && LA.ultima > LA.primera ? `Entre la primera y la última candidatura de ${nomP(LA)} pasaron ${LA.ultima - LA.primera} años (${LA.primera}–${LA.ultima}).` : "",
  ].filter(Boolean);
  return `<div class="al-alc"><span class="al-meta">Contar:</span>${[["", "Todo"], ...OF.map(([k, l]) => ["of:" + k, l])].map(([k, l]) => `<a href="${ctx.enlace({ ver: "records", rc: k })}" class="${k === alc ? "on" : ""}">${esc(l)}</a>`).join("")}
      <select class="select al-sel" data-ir aria-label="Una categoría"><option value="${ctx.enlace({ ver: "records", rc: "" })}">o una categoría…</option>${ctx.cats.map((c) => `<option value="${ctx.enlace({ ver: "records", rc: c.id })}" ${c.id === alc ? "selected" : ""}>${esc(corto(c.n))}</option>`).join("")}</select></div>
    <p class="al-p al-intro">${fmtInt(R.candidaturas)} candidaturas y ${fmtInt(R.premios)} premios en ${R.anios.length} ediciones; ${fmtInt(R.personas.length)} personas y ${fmtInt(R.pelis.length)} películas.</p>
    ${sabias.length ? `<aside class="al-sabias"><h3>¿Sabías que…?</h3><ol>${sabias.map((s) => `<li>${s}</li>`).join("")}</ol></aside>` : ""}
    <div class="al-datos">
      ${tabla("Más premios", R.masPremios, (x) => x.g, (x) => ` · ${x.c} candidaturas · ${rangoAnios(x)}`, nomP)}
      ${tabla("Más candidaturas", R.masCandidaturas, (x) => x.c, (x) => ` · ${x.g} premios`, nomP)}
      ${tabla("Nunca ganaron", R.sinGanar, (x) => x.c, (x) => ` · ${rangoAnios(x)}`, nomP)}
      ${tabla("Los que más esperaron", R.masEspero, (x) => x.antes, (x) => ` · ganó en ${x.primeraG}`, nomP)}
      ${tabla("Películas más premiadas", R.pelisPremios, (x) => x.g, (x) => ` · ${x.anio} · ${x.n} candidaturas`, nomF)}
      ${tabla("Películas con más candidaturas", R.pelisCand, (x) => x.n, (x) => ` · ${x.anio} · ${x.g} premios`, nomF)}
      ${tabla("Candidaturas sin premio", R.pelisSin, (x) => x.n, (x) => ` · ${x.anio}`, nomF)}
    </div>
    ${R.personas.length ? `<section class="al-sec"><h2 class="al-h2">Edades</h2><div class="al-edades" data-edades><div class="cargando"><span class="bobina"></span>Consultando las fechas de nacimiento…</div></div></section>` : ""}`;
}

// V. Tu cuaderno: lista para tachar, por décadas
function almTu(ctx) {
  const T = tuPremio(ctx), c = ctx.principal;
  const porDec = new Map(); for (const x of ctx.ganPrincipal) { const d = Math.floor(x.a / 10) * 10; porDec.set(d, [...(porDec.get(d) || []), x]); }
  const nomE = (e) => { const f = ctx.verPeli(e).f || e; return esc(f.t || f.n || e.n); };
  return `<p class="al-p al-intro"><span class="al-cap">H</span>as visto <b>${ctx.ganVistas.length}</b> de las ${ctx.ganPrincipal.length} ganadoras de «${esc(corto(c.n).toLowerCase())}».
      ${T.mediaG != null ? ` Les pones de media un <b>${fmt1(T.mediaG)}</b>${T.mediaN != null ? `, y a las candidatas que no ganaron, un ${fmt1(T.mediaN)}` : ""}.` : ""}
      ${T.juicios.length ? ` En los ${T.juicios.length} años en que viste al menos dos candidatas coincides con el jurado en ${T.coinciden}.` : ""}
      ${T.favorita[0] ? ` Tu favorita: <i>${nomE(T.favorita[0].e)}</i> (${T.favorita[0].a}), con un ${fmt1(T.favorita[0].n)}.` : ""}</p>
    ${T.juicios.filter((x) => !x.coincide).length ? `<aside class="al-sabias"><h3>Tu voto particular</h3><ol>${T.juicios.filter((x) => !x.coincide).slice(0, 8).map((x) => `<li>${x.a}: ganó <i>${x.ganadora ? nomE(x.ganadora) : "—"}</i>; tú habrías elegido <i>${nomE(x.top.e)}</i> ${notaChip(x.top.n)}</li>`).join("")}</ol></aside>` : ""}
    <div class="al-cuaderno">${[...porDec].map(([d, L]) => `<section><h3>${d} <small>${L.filter((x) => ctx.vista(x.e)).length}/${L.length}</small></h3><ul>${L.map((x) => { const { f, m } = ctx.verPeli(x.e);
      return `<li class="${m ? "hecho" : ""}">${almPuntos(`<span class="al-check">${m ? "☑" : "☐"}</span><span class="al-ano-c">${x.a}</span> <i>${enlacePeli(f, m, nomE(x.e))}</i>`, m ? notaChip(m.nota) : `${afHTML(f, x.a)}${btnPend(f, "al-pend")}`)}</li>`; }).join("")}</ul></section>`).join("")}</div>`;
}
