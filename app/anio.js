// ---------------------------------------------------------------- Tu año en cine «Calendario» (dic-2026, el usuario eligió la B de 3 propuestas)
// #/estadisticas?t=anio&a=AAAA&m=MES(1-12)&d=AAAA-MM-DD : cabecera, calendario del año, lo que viste ese mes o día, Tus costumbres y Tu AAAA en resumen
const YA_DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];

// Fechas de verdad: la de «La viste el» o, si no hay, el día en que la añadiste, salvo que ese día se añadieran muchas sin fecha (una importación)
function fechasReales(P) {
  const porDia = new Map();
  for (const p of P) if (!p.fechaVisto && p["añadido"]) { const d = String(p["añadido"]).slice(0, 10); porDia.set(d, (porDia.get(d) || 0) + 1); }
  const importados = new Set([...porDia].filter(([, n]) => n >= 8).map(([d]) => d));
  const fecha = (p) => {
    if (p.fechaVisto && precisionFecha(p.fechaVisto)) return String(p.fechaVisto).slice(0, 10);
    const d = String(p["añadido"] || "").slice(0, 10);
    return d && !importados.has(d) ? d : null;
  };
  return { fecha, importados };
}
// fechaVisto puede ser solo "AAAA-MM" o "AAAA": esas van al final de su mes o de su año
const ordenFecha = (f) => (f.length === 10 ? f : f.length === 7 ? f + "-99" : f + "-99-99");
const isoDia = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const diaSem = (iso) => (new Date(iso + "T12:00:00").getDay() + 6) % 7; // 0 = lunes
const esCineLugar = (l) => !!l && (new Set(misCines().map((c) => norm(c.nombre))).has(norm(l)) || /cine|ocine|yelmo|kinepolis|cinesa|odeon|mk2|renoir|verdi|golem|multicine/i.test(l));
const yaPct = (a, b) => (b ? Math.round((100 * a) / b) : 0);

function datosAnio(P, y) {
  const { fecha } = fechasReales(P);
  const conF = P.map((p) => [p, fecha(p)]).filter(([, f]) => f);
  const L = conF.filter(([, f]) => f.startsWith(String(y))).sort((a, b) => ordenFecha(a[1]).localeCompare(ordenFecha(b[1])));
  const R = resumenAnio(L.map(([p, f]) => ({ ...p, fechaVisto: f })), y);
  R.sinFecha = P.filter((p) => !fecha(p) && String(p["añadido"] || "").startsWith(String(y))).length;
  R.pelis = L.map(([p, f]) => ({ p, f, exacta: f.length === 10 }));
  const EX = R.pelis.filter((x) => x.exacta);
  R.sinDia = R.pelis.filter((x) => x.f.length === 7).length; R.sinMes = R.pelis.filter((x) => x.f.length === 4);
  const conNota = R.pelis.filter(({ p }) => p.nota != null);
  // días y rachas
  const dias = new Map();
  for (const { p, f } of EX) dias.set(f, [...(dias.get(f) || []), p]);
  R.dias = dias;
  const D = [...dias.keys()].sort(), dif = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 864e5);
  let racha = { n: 0 }, cur = { n: 0 };
  for (let i = 0; i < D.length; i++) {
    cur = i && dif(D[i - 1], D[i]) === 1 ? { n: cur.n + 1, desde: cur.desde, hasta: D[i] } : { n: 1, desde: D[i], hasta: D[i] };
    if (cur.n > racha.n) racha = { ...cur };
  }
  R.racha = racha;
  let hueco = { n: 0 };
  for (let i = 1; i < D.length; i++) { const n = dif(D[i - 1], D[i]) - 1; if (n > hueco.n) hueco = { n, desde: D[i - 1], hasta: D[i] }; }
  R.hueco = hueco;
  const semana = (iso) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() - diaSem(iso)); return isoDia(d); };
  const S7 = [...new Set(D.map(semana))].sort();
  let rs = 0, rc = 0;
  for (let i = 0; i < S7.length; i++) { rc = i && dif(S7[i - 1], S7[i]) === 7 ? rc + 1 : 1; rs = Math.max(rs, rc); }
  const hoy = new Date(), enCurso = y === hoy.getFullYear();
  const diasAnio = enCurso ? Math.floor((hoy - new Date(y, 0, 1)) / 864e5) + 1 : (y % 4 === 0 ? 366 : 365);
  const semanasAnio = Math.max(1, Math.ceil(diasAnio / 7));
  R.rachaSem = rs; R.semanasCon = S7.length; R.semanasAnio = semanasAnio;
  R.cadaDias = R.n ? diasAnio / R.n : null; R.porSemana = R.n / semanasAnio; R.diasCon = D.length;
  R.semana = YA_DIAS.map((_, i) => EX.filter(({ f }) => diaSem(f) === i).map(({ p }) => p));
  R.exactas = EX.length;
  R.finde = R.semana[5].length + R.semana[6].length;
  R.dobles = [...dias].filter(([, X]) => X.length >= 2).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  // sitios
  const lug = new Map();
  for (const { p } of R.pelis) if (p.lugar) { const k = String(p.lugar).trim(); lug.set(k, [...(lug.get(k) || []), p]); }
  R.lugares = [...lug].sort((a, b) => b[1].length - a[1].length);
  const notaDe = (X) => { const n = X.filter((p) => p.nota != null).map((p) => p.nota); return n.length ? mean(n) : null; };
  R.notaDe = notaDe;
  R.notaCine = notaDe(R.pelis.filter(({ p }) => esCineLugar(p.lugar)).map(({ p }) => p));
  R.notaCasa = notaDe(R.pelis.filter(({ p }) => p.lugar && !esCineLugar(p.lugar)).map(({ p }) => p));
  // cómo puntúas
  R.hist = Array.from({ length: 11 }, (_, i) => conNota.filter(({ p }) => Math.min(10, Math.floor(p.nota + 1e-9)) === i).length);
  R.altas = conNota.filter(({ p }) => p.nota >= 8).length; R.conNota = conNota.length;
  // directores que descubriste este año (la primera suya que ves cae en este año) y actores que más se repiten
  const primera = new Map();
  for (const [p, f] of [...conF].sort((a, b) => ordenFecha(a[1]).localeCompare(ordenFecha(b[1])))) for (const d of splitDir(p.director)) if (!primera.has(d)) primera.set(d, { p, f });
  const deDir = (d) => R.pelis.filter(({ p }) => splitDir(p.director).includes(d)).map(({ p }) => p);
  R.descubres = [...primera].filter(([, x]) => x.f.startsWith(String(y))).map(([d, x]) => ({ d, ...x, n: deDir(d).length, media: notaDe(deDir(d)) })).sort((a, b) => b.n - a.n || (b.media || 0) - (a.media || 0));
  const act = new Map();
  for (const { p } of R.pelis) for (const a of (p.reparto || []).slice(0, 5)) if (a && a.n) act.set(a.n, [...(act.get(a.n) || []), p]);
  R.actores = [...act].filter(([, X]) => X.length >= 2).sort((a, b) => b[1].length - a[1].length || (notaDe(b[1]) || 0) - (notaDe(a[1]) || 0));
  // épocas
  const conAnio = R.pelis.filter(({ p }) => p.anio);
  R.estrenos = conAnio.filter(({ p }) => p.anio >= y - 1).length; R.conAnio = conAnio.length;
  R.edad = conAnio.length ? mean(conAnio.map(({ p }) => y - p.anio)) : null;
  const dec = new Map();
  for (const { p } of conAnio) { const k = Math.floor(p.anio / 10) * 10; dec.set(k, (dec.get(k) || 0) + 1); }
  R.decadas = [...dec].sort((a, b) => a[0] - b[0]);
  R.antigua = [...conAnio].sort((a, b) => a.p.anio - b.p.anio)[0];
  // tú frente a las webs
  const vs = conNota.map(({ p }) => ({ p, w: typeof mediaFinalWebs === "function" ? mediaFinalWebs(p) : null })).filter((x) => x.w != null).map((x) => ({ ...x, d: x.p.nota - x.w }));
  R.vs = vs; R.vsMedia = vs.length ? mean(vs.map((x) => x.d)) : null;
  R.sorpresa = vs.filter((x) => x.d >= 0.8).sort((a, b) => b.d - a.d)[0];
  R.decepcion = vs.filter((x) => x.d <= -0.8).sort((a, b) => a.d - b.d)[0];
  // año en curso
  if (enCurso) {
    R.ritmo = Math.round((R.n / diasAnio) * (y % 4 === 0 ? 366 : 365));
    const md = isoDia(hoy).slice(5);
    R.pasadoMismaFecha = conF.filter(([, f]) => f.startsWith(String(y - 1)) && f.slice(5) <= md).length;
  }
  return R;
}
function todosLosAnios(P) {
  const { fecha } = fechasReales(P), m = new Map();
  for (const p of P) { const f = fecha(p); if (!f) continue; const a = +f.slice(0, 4); if (a < 1900) continue; const x = m.get(a) || { n: 0, notas: [] }; x.n++; if (p.nota != null) x.notas.push(p.nota); m.set(a, x); }
  return [...m].sort((a, b) => a[0] - b[0]).map(([a, x]) => ({ a, n: x.n, media: x.notas.length ? mean(x.notas) : null }));
}

// ---------------------------------------------------------------- piezas
const yaPeliA = (p) => `href="#/coleccion?ficha=${encodeURIComponent(p.id)}"`;
const yaNota = (n) => (n != null ? `<span class="ya-n" style="background:${scoreColor(n)}">${fmt1(n)}</span>` : "");
const yaFechaTxt = (iso, sinDia) => { const d = new Date(iso + "T12:00:00"); return `${sinDia ? "" : YA_DIAS[diaSem(iso)] + " "}${d.getDate()} de ${MESES[d.getMonth()]}`; };
const yaPl = (n, uno, varios) => `${fmtInt(n)} ${n === 1 ? uno : varios}`;
function yaAnios(Y, y) {
  const max = Math.max(1, ...Y.map((x) => x.n));
  return `<nav class="ya-anios" aria-label="Tus años">${Y.map((x) => `<a class="${x.a === y ? "on" : ""}" href="#/estadisticas?t=anio&a=${x.a}" data-tip="${x.a}: ${yaPl(x.n, "película", "películas")}${x.media != null ? ` · media ${fmt1(x.media)}` : ""}">
    <b>${x.n}</b><i style="height:${Math.max(3, Math.round((34 * x.n) / max))}px"></i><span>${x.a}</span></a>`).join("")}</nav>`;
}
function yaAviso(R) {
  if (!R.sinFecha) return "";
  return `<div class="ya-aviso">${icon("calendar")}<p><b>${yaPl(R.sinFecha, "película sin fecha", "películas sin fecha")}</b> no ${R.sinFecha === 1 ? "cuenta" : "cuentan"} en ${R.y}: se añadieron de golpe (una importación) y no se sabe cuándo las viste.</p><a class="btn btn-sm" href="#/coleccion">Ponerles fecha</a></div>`;
}
function yaCabecera(R, A) {
  const cmp = R.pasadoMismaFecha != null ? `${R.n - R.pasadoMismaFecha >= 0 ? "+" : ""}${R.n - R.pasadoMismaFecha} frente a ${R.y - 1} a estas alturas (${R.pasadoMismaFecha})` : A ? `${R.n - A.n >= 0 ? "+" : ""}${R.n - A.n} frente a ${R.y - 1} (${A.n})` : "";
  const c = [[fmtInt(R.n), R.n === 1 ? "película" : "películas", R.ritmo ? `a este ritmo, ${R.ritmo} al acabar el año` : ""],
    [fmtInt(Math.round(R.horas)), "horas", R.horas >= 24 ? `${fmt1(R.horas / 24)} días seguidos` : ""],
    [R.media != null ? fmt1(R.media) : "–", "tu nota media", A && A.media != null && R.media != null ? `${fmt1(A.media)} en ${R.y - 1}` : ""],
    [fmtInt(R.cine), "en el cine", R.cine + R.casa ? `${R.casa} en casa` : ""]];
  return `<section class="ya-cab"><div class="ya-cab-a"><div class="ya-y">${R.y}</div>${cmp ? `<div class="ya-cmp">${cmp}</div>` : ""}</div>
    <div class="ya-cif">${c.map(([v, t, s]) => `<div><b>${v}</b><span>${t}</span>${s ? `<small>${s}</small>` : ""}</div>`).join("")}</div></section>`;
}

// calendario: una columna por semana, de lunes a domingo
function yaCalendario(R, sel) {
  const y = R.y, ini = new Date(y, 0, 1), off = diaSem(isoDia(ini)), total = y % 4 === 0 ? 366 : 365, hoyIso = todayISO();
  const celdas = [];
  for (let i = 0; i < off; i++) celdas.push(`<i class="ya-k vacia"></i>`);
  for (let i = 0; i < total; i++) {
    const iso = isoDia(new Date(y, 0, 1 + i)), X = R.dias.get(iso) || [], fut = iso > hoyIso;
    const notas = X.filter((p) => p.nota != null).map((p) => p.nota);
    const cls = ["ya-k", X.length && "si", X.length > 1 && "doble", fut && "fut", iso === hoyIso && "hoy", sel.d === iso && "on", +iso.slice(5, 7) % 2 === 0 && "par"].filter(Boolean).join(" ");
    celdas.push(`<i class="${cls}" ${fut ? "" : `data-dia="${iso}"`} ${X.length ? `style="--c:${notas.length ? scoreColor(Math.max(...notas)) : "var(--bombilla)"}"` : ""} data-tip="${esc(yaFechaTxt(iso))}${X.length ? ` · ${esc(X.map((p) => tit(p) + (p.nota != null ? " " + fmt1(p.nota) : "")).join(" · "))}` : fut ? "" : " · nada"}"></i>`);
  }
  const semanas = Math.ceil((off + total) / 7);
  const cab = MESES.map((m, i) => { const col = Math.floor((off + Math.round((new Date(y, i, 1) - ini) / 864e5)) / 7); return `<span style="grid-column:${col + 1}">${m.slice(0, 3)}</span>`; }).join("");
  return `<div class="ya-cal-sc"><div class="ya-cal" style="--sem:${semanas}">
      <div class="ya-cal-m" style="grid-template-columns:repeat(${semanas}, minmax(0, 1fr))">${cab}</div>
      <div class="ya-cal-d">${["L", "", "X", "", "V", "", "D"].map((d) => `<span>${d}</span>`).join("")}</div>
      <div class="ya-cal-g">${celdas.join("")}</div>
    </div></div>
    <div class="ya-cal-ley"><span>Tu nota</span>${[4, 5.5, 6.5, 7.5, 8.5, 9.5].map((n) => `<i style="background:${scoreColor(n)}" data-tip="${fmt1(n)}"></i>`).join("")}<span class="ya-ley-sep"></span><i class="ley-doble"></i><span>más de una ese día</span><span class="ya-ley-sep"></span><span>Toca un día o un mes</span>${R.sinDia + R.sinMes.length ? `<span class="ya-ley-sep"></span><span>${[R.sinDia ? `${yaPl(R.sinDia, "sin día exacto", "sin día exacto")} (en su mes)` : "", R.sinMes.length ? `${R.sinMes.length} solo con el año (en «Sin mes»)` : ""].filter(Boolean).join(" · ")}</span>` : ""}</div>`;
}
// pestañas de meses + lo que viste ese mes (o ese día)
function yaMeses(R, sel) {
  const max = Math.max(1, ...R.meses.map((m) => m.length)), mesTop = R.meses.map((m, i) => [i, m.length]).sort((a, b) => b[1] - a[1])[0][0];
  const hoy = new Date(), futuro = (i) => R.y > hoy.getFullYear() || (R.y === hoy.getFullYear() && i > hoy.getMonth());
  return `<div class="ya-meses" role="tablist">${R.meses.map((m, i) => { const med = R.notaDe(m); return `<button type="button" role="tab" data-mesp="${i}" class="${i === sel.m && !sel.d ? "on" : ""} ${i === mesTop && m.length ? "lider" : ""}" ${futuro(i) ? "disabled" : ""} data-tip="${MESES[i]}: ${yaPl(m.length, "película", "películas")}${med != null ? ` · media ${fmt1(med)}` : ""}">
      <b>${m.length || ""}</b><i style="height:${Math.round((100 * m.length) / max)}%"></i><span>${MESES[i].slice(0, 3)}</span></button>`; }).join("")}${R.sinMes.length ? `<button type="button" role="tab" data-mesp="12" class="ya-sinmes ${sel.m === 12 && !sel.d ? "on" : ""}" data-tip="Las que solo recuerdas que viste en ${R.y}: ${yaPl(R.sinMes.length, "película", "películas")}"><b>${R.sinMes.length}</b><i style="height:${Math.round((100 * R.sinMes.length) / max)}%"></i><span>Sin mes</span></button>` : ""}</div>`;
}
function yaPanel(R, sel) {
  let L, titulo, sub;
  if (sel.d) {
    L = (R.dias.get(sel.d) || []).map((p) => ({ p, f: sel.d }));
    titulo = yaFechaTxt(sel.d);
    sub = L.length ? yaPl(L.length, "película", "películas") : "Ese día no viste nada";
  } else if (sel.m === 12) {
    L = R.sinMes;
    titulo = `En algún momento de ${R.y}`;
    sub = L.length ? `${yaPl(L.length, "película", "películas")} que solo recuerdas que viste ese año · no cuentan en el calendario ni en los meses` : "Ninguna sin mes";
  } else {
    L = R.pelis.filter(({ f }) => +f.slice(5, 7) === sel.m + 1);
    titulo = MESES[sel.m];
    const notas = L.filter(({ p }) => p.nota != null).map(({ p }) => p.nota), cine = L.filter(({ p }) => esCineLugar(p.lugar)).length;
    const mesTop = R.meses.map((m, i) => [i, m.length]).sort((a, b) => b[1] - a[1])[0];
    const sd = L.filter((x) => !x.exacta).length;
    sub = L.length ? [yaPl(L.length, "película", "películas"), sd ? `${sd} sin día exacto` : "", notas.length ? `media ${fmt1(mean(notas))}` : "", cine ? `${cine} en el cine` : "", mesTop[0] === sel.m && R.meses.filter((m) => m.length).length > 1 ? "<em>tu mes más cinéfilo</em>" : ""].filter(Boolean).join(" · ") : "Este mes no viste nada";
  }
  return `<div class="ya-panel-h"><h3>${esc(titulo)}</h3><span>${sub}</span>${sel.d ? `<button type="button" class="btn btn-sm btn-ghost" data-mesp="${+sel.d.slice(5, 7) - 1}">Ver todo ${MESES[+sel.d.slice(5, 7) - 1]}</button>` : ""}</div>
    ${L.length ? `<div class="ya-fila">${L.map(({ p, f }) => `<a class="ya-p" ${yaPeliA(p)} title="${esc(tit(p))}"><span class="ya-c">${posterHTML(p)}${yaNota(p.nota)}${f.length === 10 ? `<span class="ya-d">${+f.slice(8, 10)}</span>` : ""}</span><span class="ya-t">${esc(tit(p))}</span><span class="ya-l">${esc([sel.d ? "" : f.length === 10 ? YA_DIAS[diaSem(f)].slice(0, 3) + " " + +f.slice(8, 10) : f.length === 7 ? "sin día" : "", p.lugar].filter(Boolean).join(" · "))}</span></a>`).join("")}</div>` : ""}`;
}

// ---------------------------------------------------------------- Tus costumbres
function yaCostumbres(R) {
  const tira = (desde, n) => { // los días de la racha como casillas
    if (!desde || n < 2) return "";
    return `<div class="ya-tira">${Array.from({ length: Math.min(n, 21) }, (_, i) => { const d = new Date(desde + "T12:00:00"); d.setDate(d.getDate() + i); const X = R.dias.get(isoDia(d)) || []; const nt = X.filter((p) => p.nota != null).map((p) => p.nota); return `<i style="background:${nt.length ? scoreColor(Math.max(...nt)) : "var(--bombilla)"}" data-tip="${esc(yaFechaTxt(isoDia(d)))} · ${esc(X.map((p) => tit(p)).join(" · "))}"></i>`; }).join("")}</div>`;
  };
  const maxS = Math.max(1, ...R.semana.map((x) => x.length)), topS = R.semana.map((x, i) => [i, x.length]).sort((a, b) => b[1] - a[1])[0][0];
  const total = R.cine + R.casa;
  const maxH = Math.max(1, ...R.hist), modaH = R.hist.indexOf(maxH);
  const tarjeta = (k, b, t, extra) => `<div class="ya-h"><div class="ya-h-k">${k}</div><b>${b}</b><span>${t}</span>${extra || ""}</div>`;
  const ritmo = R.cadaDias ? (R.cadaDias < 1.5 ? `${fmt1(R.n / Math.max(1, R.diasCon))} por cada día que ves cine` : `una cada ${fmt1(R.cadaDias)} días`) : "";
  return `<section class="section ya-cos"><h2 class="h2">Tus costumbres</h2>
    <div class="ya-cos-g">
      ${tarjeta("Ritmo", fmt1(R.porSemana), "películas por semana", `<small>${ritmo}${R.diasCon ? ` · viste algo ${yaPl(R.diasCon, "día", "días")}` : ""}</small>`)}
      ${tarjeta("Racha", yaPl(R.racha.n || 0, "día", "días"), R.racha.n > 1 ? "seguidos viendo algo" : "sin rachas todavía", `${R.racha.n > 1 ? `<small>del ${yaFechaTxt(R.racha.desde, 1)} al ${yaFechaTxt(R.racha.hasta, 1)}</small>` : ""}${tira(R.racha.desde, R.racha.n)}`)}
      ${tarjeta("Constancia", `${R.semanasCon}<i>/${R.semanasAnio}</i>`, "semanas con alguna película", `<div class="ya-barra"><i style="width:${yaPct(R.semanasCon, R.semanasAnio)}%"></i></div><small>${[R.rachaSem > 1 ? `${R.rachaSem} seguidas como mucho` : "", R.hueco.n >= 7 ? `el parón más largo: ${R.hueco.n} días, hasta el ${yaFechaTxt(R.hueco.hasta, 1)}` : ""].filter(Boolean).join(" · ")}</small>`)}
      ${tarjeta("Maratones", fmtInt(R.dobles.length), R.dobles.length === 1 ? "día con más de una" : "días con más de una", R.dobles[0] ? `<small>el récord: ${R.dobles[0][1].length} el ${yaFechaTxt(R.dobles[0][0], 1)}</small><div class="ya-mini">${R.dobles[0][1].slice(0, 4).map((p) => `<a ${yaPeliA(p)} class="ya-mini-c" title="${esc(tit(p))}">${posterHTML(p)}</a>`).join("")}</div>` : "")}
      <div class="ya-h ya-h2"><div class="ya-h-k">Qué día</div><b>${YA_DIAS[topS]}</b><span>es tu día de cine · ${yaPct(R.finde, R.exactas)} % en fin de semana</span>
        <div class="ya-vbar">${R.semana.map((X, i) => { const m = R.notaDe(X); return `<div class="${i === topS ? "lider" : ""}" data-tip="${YA_DIAS[i]}: ${yaPl(X.length, "película", "películas")}${m != null ? ` · media ${fmt1(m)}` : ""}"><em>${X.length || ""}</em><i style="height:${Math.round((100 * X.length) / maxS)}%"></i><span>${YA_DIAS[i].slice(0, 1).toUpperCase()}</span></div>`; }).join("")}</div></div>
      <div class="ya-h ya-h2"><div class="ya-h-k">Dónde</div><b>${R.lugares[0] ? esc(R.lugares[0][0]) : "—"}</b><span>${R.lugares[0] ? `tu sala: ${yaPl(R.lugares[0][1].length, "película", "películas")}` : "apunta dónde ves cada película"}</span>
        ${total ? `<div class="ya-split"><i class="cine" style="flex:${R.cine || 0.0001}"><b>${R.cine ? `Cine ${yaPct(R.cine, total)} %` : ""}</b></i><i class="casa" style="flex:${R.casa || 0.0001}"><b>${R.casa ? `Casa ${yaPct(R.casa, total)} %` : ""}</b></i></div>
        ${R.notaCine != null && R.notaCasa != null ? `<small>En el cine les pones ${fmt1(R.notaCine)} de media; en casa, ${fmt1(R.notaCasa)}.</small>` : ""}` : ""}
        <ol class="ya-lug">${R.lugares.slice(0, 5).map(([l, X]) => `<li><span>${esc(l)}</span><i class="${esCineLugar(l) ? "cine" : ""}" style="width:${yaPct(X.length, R.lugares[0][1].length)}%"></i><b>${X.length}</b></li>`).join("")}</ol></div>
      <div class="ya-h ya-h2"><div class="ya-h-k">Cómo puntúas</div><b>${R.media != null ? fmt1(R.media) : "–"}</b><span>de media · lo más habitual, un ${modaH}${R.conNota ? ` · ${yaPct(R.altas, R.conNota)} % de 8 o más` : ""}</span>
        <div class="ya-vbar ya-hist">${R.hist.map((n, i) => `<div data-tip="${i === 10 ? "10" : `de ${i} a ${i},9`}: ${yaPl(n, "película", "películas")}"><em>${n || ""}</em><i style="height:${Math.round((100 * n) / maxH)}%;background:${scoreColor(i + 0.5)}"></i><span>${i}</span></div>`).join("")}</div>
        ${R.vsMedia != null ? `<small>Frente a las webs: ${Math.abs(R.vsMedia) < 0.25 ? "puntúas casi igual que la crítica" : `${R.vsMedia > 0 ? "+" : ""}${fmt1(R.vsMedia)} de media, ${R.vsMedia > 0 ? "más generoso" : "más exigente"} que la crítica`}.</small>` : ""}</div>
    </div></section>`;
}

// ---------------------------------------------------------------- Tu AAAA en resumen
function yaResumen(R) {
  const rank = (L, titulo, fmt, vacio) => `<div class="ya-rk"><div class="sub">${titulo}</div>${L.length ? `<ol>${L.slice(0, 5).map(([k, X]) => { const m = R.notaDe(X); return `<li><span>${fmt ? fmt(k) : esc(k)}</span><em>${m != null ? fmt1(m) : ""}</em><b>${X.length}</b></li>`; }).join("")}</ol>` : `<p class="dim">${vacio}</p>`}</div>`;
  const persona = (d) => `<a href="#/persona?n=${encodeURIComponent(d)}">${esc(d)}</a>`;
  const dato = (x, k, txt, cls = "") => (x ? `<a class="ya-dato ${cls}" ${yaPeliA(x)}><span class="ya-dato-c">${posterHTML(x)}</span><span><small>${k}</small><b>${esc(tit(x))}</b><em>${txt}</em></span></a>` : "");
  const maxD = Math.max(1, ...R.decadas.map(([, n]) => n));
  const top = R.top.slice(0, 5), repiten = R.descubres.filter((d) => d.n >= 2).length;
  return `<section class="section ya-res"><h2 class="h2">Tu ${R.y} en resumen</h2>
    ${top.length ? `<div class="sub">Tus ${top.length} mejores</div><div class="ya-top5">${top.map((p, i) => `<a ${yaPeliA(p)} class="ya-top-p"><span class="ya-c">${posterHTML(p)}${yaNota(p.nota)}<em>${i + 1}</em></span><span class="ya-t">${esc(tit(p))}</span><span class="ya-l">${esc([p.anio, splitDir(p.director)[0]].filter(Boolean).join(" · "))}</span></a>`).join("")}</div>` : ""}
    <div class="ya-rks">
      ${rank(R.directores, "Directores", persona, "—")}
      ${rank(R.actores, "Actores y actrices", persona, "Ninguno repite este año.")}
      ${rank(R.generos, "Géneros", (g) => `<a href="#/coleccion?genre=${encodeURIComponent(g)}">${esc(g)}</a>`, "—")}
      ${rank(R.paises, "Países", null, "—")}
    </div>
    <div class="ya-datos">
      ${dato(R.sorpresa && R.sorpresa.p, "La gran sorpresa", R.sorpresa ? `Tú ${fmt1(R.sorpresa.p.nota)} · las webs ${fmt1(R.sorpresa.w)}` : "", "sube")}
      ${dato(R.decepcion && R.decepcion.p, "La gran decepción", R.decepcion ? `Tú ${fmt1(R.decepcion.p.nota)} · las webs ${fmt1(R.decepcion.w)}` : "", "baja")}
      ${R.peor && R.peor.id !== (R.mejor || {}).id ? dato(R.peor, "La que menos te gustó", `Tu nota: ${fmt1(R.peor.nota)}`) : ""}
      ${dato(R.taquilla, "La más taquillera", R.taquilla ? money(R.taquilla.taquilla.mundial) : "")}
      ${dato(R.larga, "La más larga", R.larga ? durTxt(R.larga.duracion) : "")}
      ${R.antigua ? dato(R.antigua.p, "La más antigua", `de ${R.antigua.p.anio}`) : ""}
    </div>
    <div class="ya-res2">
      ${R.descubres.length ? `<div><div class="sub">Directores que descubriste</div><p class="dim">${yaPl(R.descubres.length, "director nuevo", "directores nuevos")} para ti este año${repiten ? `; de ${repiten} ya viste más de una` : ""}.</p>
        <div class="ya-desc">${R.descubres.slice(0, 6).map((d) => `<a href="#/persona?n=${encodeURIComponent(d.d)}"><span class="ya-mini-c">${posterHTML(d.p)}</span><span><b>${esc(d.d)}</b><small>${yaPl(d.n, "película", "películas")}${d.media != null ? ` · media ${fmt1(d.media)}` : ""}</small></span></a>`).join("")}</div></div>` : ""}
      ${R.decadas.length ? `<div><div class="sub">De qué época</div><p class="dim">${yaPct(R.estrenos, R.conAnio)} % eran estrenos (de ${R.y - 1} o ${R.y})${R.edad != null ? ` y, de media, lo que viste tenía ${Math.round(R.edad)} años` : ""}.</p>
        <div class="ya-vbar ya-dec">${R.decadas.map(([d, n]) => `<div data-tip="Años ${String(d).slice(2)}: ${yaPl(n, "película", "películas")}"><em>${n}</em><i style="height:${Math.round((100 * n) / maxD)}%"></i><span>${String(d).slice(2)}</span></div>`).join("")}</div></div>` : ""}
    </div>
    <p class="ya-mas"><a class="btn" href="#/premios?ver=mios&a=${R.y}">${icon("trophy")}Tus premios de ${R.y}</a></p>
  </section>`;
}

// ---------------------------------------------------------------- la vista
SUB.anio = (v, qs) => {
  const P = S.db.peliculas, Y = todosLosAnios(P);
  if (!Y.length) { v.innerHTML = `<div class="empty"><div class="h2">Aún no hay películas con fecha</div>Cuando registres películas con el día en que las viste, aquí tendrás tu calendario y tu resumen de cada año.</div>`; return; }
  const anios = Y.map((x) => x.a);
  const y = anios.includes(+qs.get("a")) ? +qs.get("a") : anios[anios.length - 1];
  const R = datosAnio(P, y), A = anios.includes(y - 1) ? datosAnio(P, y - 1) : null;
  const conMes = R.pelis.filter((x) => x.f.length >= 7), ultMes = conMes.length ? +conMes[conMes.length - 1].f.slice(5, 7) - 1 : R.sinMes.length ? 12 : 0;
  const dq = qs.get("d") || "";
  const sel = { m: qs.get("m") ? Math.min(R.sinMes.length ? 12 : 11, Math.max(0, +qs.get("m") - 1)) : ultMes, d: /^\d{4}-\d\d-\d\d$/.test(dq) && dq.startsWith(String(y)) ? dq : null };
  if (sel.d) sel.m = +sel.d.slice(5, 7) - 1;
  v.innerHTML = `<div class="ya">
    <div class="ya-top">${yaAnios(Y, y)}<button class="btn" id="anCompartir">${icon("upload")}Compartir mi ${y}</button></div>
    ${yaCabecera(R, A)}
    ${yaAviso(R)}
    ${R.n ? `<section class="ya-cal-w">
      ${yaCalendario(R, sel)}
      ${yaMeses(R, sel)}
      <div class="ya-panel" id="yaPanel">${yaPanel(R, sel)}</div>
    </section>
    ${yaCostumbres(R)}
    ${yaResumen(R)}` : `<div class="empty">En ${y} todavía no has apuntado ninguna película con fecha.</div>`}
  </div>`;
  const comp = v.querySelector("#anCompartir");
  comp.onclick = async () => { comp.disabled = true; try { await compartirAnio(R); } catch (e) { toast(`No se pudo crear la imagen: ${e.message}`, "x"); } comp.disabled = false; };
  const raiz = v.querySelector(".ya"), panel = raiz.querySelector("#yaPanel");
  if (!panel) return;
  // elegir un día o un mes: se pinta el panel y se apunta en la dirección (sin repintar la página)
  const elegir = (s) => {
    raiz.querySelectorAll(".ya-k.on, .ya-meses [data-mesp].on").forEach((x) => x.classList.remove("on"));
    if (s.d) raiz.querySelector(`.ya-k[data-dia="${s.d}"]`)?.classList.add("on");
    else raiz.querySelector(`.ya-meses [data-mesp="${s.m}"]`)?.classList.add("on");
    panel.innerHTML = yaPanel(R, s);
    history.replaceState(null, "", `#/estadisticas?t=anio&a=${y}&${s.d ? `d=${s.d}` : `m=${s.m + 1}`}`);
  };
  raiz.onclick = (e) => {
    const d = e.target.closest("[data-dia]"), m = e.target.closest("[data-mesp]");
    if (d) elegir(d.classList.contains("on") ? { m: +d.dataset.dia.slice(5, 7) - 1 } : { d: d.dataset.dia, m: +d.dataset.dia.slice(5, 7) - 1 });
    else if (m && !m.disabled) elegir({ m: +m.dataset.mesp });
    else return;
    if (innerWidth < 900) panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };
};
