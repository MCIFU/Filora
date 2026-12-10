// ---------------------------------------------------------------- Tu año en cine: tres propuestas (A Diario · B Calendario · C Capítulos)
// dic-2026, el usuario quiere verlas antes de elegir. &v=a|b|c|actual en #/estadisticas?t=anio. La «actual» es SUB.anio de colecciones.js.
const SUB_ANIO_ACTUAL = SUB.anio;
const YA_DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];

// Fechas de verdad: la de «La viste el» o, si no hay, el día en que la añadiste, salvo que ese día se añadieran muchas de golpe (una importación)
function fechasReales(P) {
  const porDia = new Map();
  for (const p of P) if (!p.fechaVisto && p["añadido"]) { const d = String(p["añadido"]).slice(0, 10); porDia.set(d, (porDia.get(d) || 0) + 1); }
  const importados = new Set([...porDia].filter(([, n]) => n >= 8).map(([d]) => d));
  const fecha = (p) => {
    if (p.fechaVisto) return String(p.fechaVisto).slice(0, 10);
    const d = String(p["añadido"] || "").slice(0, 10);
    return d && !importados.has(d) ? d : null;
  };
  return { fecha, importados };
}
const isoDia = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const diaSem = (iso) => (new Date(iso + "T12:00:00").getDay() + 6) % 7; // 0 = lunes

function datosAnio(P, y) {
  const { fecha, importados } = fechasReales(P);
  const conF = P.map((p) => [p, fecha(p)]).filter(([, f]) => f);
  const L = conF.filter(([, f]) => f.startsWith(String(y))).sort((a, b) => a[1].localeCompare(b[1]));
  const sinFecha = P.filter((p) => !fecha(p) && String(p["añadido"] || "").startsWith(String(y))).length;
  const R = resumenAnio(L.map(([p]) => ({ ...p, fechaVisto: fecha(p) })), y);
  R.fecha = fecha; R.sinFecha = sinFecha; R.importados = importados;
  R.pelis = L.map(([p, f]) => ({ p, f }));
  // días
  const dias = new Map();
  for (const { p, f } of R.pelis) dias.set(f, [...(dias.get(f) || []), p]);
  R.dias = dias;
  // racha de días seguidos y semanas seguidas
  const D = [...dias.keys()].sort();
  let racha = { n: 0 }, cur = { n: 0 };
  for (let i = 0; i < D.length; i++) {
    const seguido = i && (new Date(D[i] + "T12:00:00") - new Date(D[i - 1] + "T12:00:00")) / 864e5 === 1;
    cur = seguido ? { n: cur.n + 1, desde: cur.desde, hasta: D[i] } : { n: 1, desde: D[i], hasta: D[i] };
    if (cur.n > racha.n) racha = { ...cur };
  }
  R.racha = racha;
  const semana = (iso) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() - diaSem(iso)); return isoDia(d); };
  const S7 = [...new Set(D.map(semana))].sort();
  let rs = 0, rc = 0;
  for (let i = 0; i < S7.length; i++) { rc = i && (new Date(S7[i]) - new Date(S7[i - 1])) / 864e5 === 7 ? rc + 1 : 1; rs = Math.max(rs, rc); }
  R.rachaSem = rs;
  R.semSin = Math.max(0, (y === new Date().getFullYear() ? Math.ceil((Date.now() - new Date(y, 0, 1)) / 6048e5) : 52) - S7.length);
  R.semana = YA_DIAS.map((_, i) => R.pelis.filter(({ f }) => diaSem(f) === i).length);
  R.dobles = [...dias].filter(([, X]) => X.length >= 2).sort((a, b) => b[1].length - a[1].length);
  // sitios
  const lug = new Map();
  for (const { p } of R.pelis) if (p.lugar) { const k = String(p.lugar).trim(); lug.set(k, [...(lug.get(k) || []), p]); }
  R.lugares = [...lug].sort((a, b) => b[1].length - a[1].length);
  // directores que descubriste este año: la primera suya que ves cae en este año
  const primera = new Map();
  for (const [p, f] of [...conF].sort((a, b) => a[1].localeCompare(b[1]))) for (const d of splitDir(p.director)) if (!primera.has(d)) primera.set(d, { p, f });
  R.descubres = [...primera].filter(([, x]) => x.f.startsWith(String(y))).map(([d, x]) => ({ d, ...x, n: R.pelis.filter(({ p }) => splitDir(p.director).includes(d)).length, media: mean(R.pelis.filter(({ p }) => splitDir(p.director).includes(d) && p.nota != null).map(({ p }) => p.nota)) }))
    .sort((a, b) => b.n - a.n || b.media - a.media);
  // estrenos frente a clásicos
  const conAnio = R.pelis.filter(({ p }) => p.anio);
  R.estrenos = conAnio.filter(({ p }) => p.anio >= y - 1).length;
  R.edad = conAnio.length ? mean(conAnio.map(({ p }) => y - p.anio)) : null;
  R.decadas = [...conAnio.reduce((m, { p }) => m.set(Math.floor(p.anio / 10) * 10, (m.get(Math.floor(p.anio / 10) * 10) || 0) + 1), new Map())].sort((a, b) => a[0] - b[0]);
  // tú frente a las webs
  const vs = R.pelis.filter(({ p }) => p.nota != null).map(({ p }) => ({ p, w: typeof mediaFinalWebs === "function" ? mediaFinalWebs(p) : null })).filter((x) => x.w != null).map((x) => ({ ...x, d: x.p.nota - x.w }));
  R.vs = vs;
  R.sorpresa = [...vs].sort((a, b) => b.d - a.d)[0];
  R.decepcion = [...vs].sort((a, b) => a.d - b.d)[0];
  R.vsMedia = vs.length ? mean(vs.map((x) => x.d)) : null;
  // año en curso: ritmo y el año pasado a la misma fecha
  const hoy = new Date();
  if (y === hoy.getFullYear()) {
    const dia = Math.max(1, Math.floor((hoy - new Date(y, 0, 1)) / 864e5) + 1), total = (y % 4 === 0 ? 366 : 365);
    R.ritmo = Math.round((R.n / dia) * total);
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

// piezas comunes
const yaHref = (y, v) => `#/estadisticas?t=anio&a=${y}&v=${v}`;
const yaPeliA = (p) => `href="#/coleccion?ficha=${encodeURIComponent(p.id)}"`;
const yaNota = (n) => (n != null ? `<span class="ya-n" style="background:${scoreColor(n)}">${fmt1(n)}</span>` : "");
const yaFechaTxt = (iso) => { const d = new Date(iso + "T12:00:00"); return `${YA_DIAS[diaSem(iso)]} ${d.getDate()} de ${MESES[d.getMonth()]}`; };
function yaSelector(y, v) {
  const O = [["a", "A · Diario"], ["b", "B · Calendario"], ["c", "C · Capítulos"], ["actual", "La de ahora"]];
  return `<div class="ya-prop"><span>Propuestas</span>${O.map(([k, t]) => `<a class="chip ${k === v ? "on" : ""}" href="${yaHref(y, k)}">${t}</a>`).join("")}</div>`;
}
function yaAnios(Y, y, v) {
  const max = Math.max(1, ...Y.map((x) => x.n));
  return `<nav class="ya-anios" aria-label="Tus años">${Y.map((x) => `<a class="${x.a === y ? "on" : ""}" href="${yaHref(x.a, v)}" title="${x.a}: ${x.n} películas${x.media != null ? ` · media ${fmt1(x.media)}` : ""}">
    <b>${x.n}</b><i style="height:${Math.max(3, Math.round((34 * x.n) / max))}px"></i><span>${x.a}</span></a>`).join("")}</nav>`;
}
function yaAviso(R) {
  if (!R.sinFecha) return "";
  return `<div class="ya-aviso">${icon("calendar")}<p><b>${R.sinFecha} ${R.sinFecha === 1 ? "película" : "películas"} sin fecha</b> no cuentan en ${R.y}: se añadieron de golpe (una importación) y no se sabe cuándo las viste.</p><a class="btn btn-sm" href="#/coleccion">Ponerles fecha</a></div>`;
}
const yaCifras = (R) => {
  const c = [[R.n, R.n === 1 ? "película" : "películas"], [Math.round(R.horas), "horas"], [R.media != null ? fmt1(R.media) : "–", "tu media"]];
  if (R.cine + R.casa) c.push([R.cine, "en el cine"]);
  if (R.ritmo) c.push([R.ritmo, "a este ritmo, al acabar el año"]);
  return c;
};
const yaComparaPasado = (R) => (R.pasadoMismaFecha != null ? `${R.n >= R.pasadoMismaFecha ? "+" : ""}${R.n - R.pasadoMismaFecha} frente a ${R.y - 1} a estas alturas (${R.pasadoMismaFecha})` : "");
const yaRank = (L, titulo, fmt) => (L.length ? `<div class="an-rank"><div class="sub">${titulo}</div><ol>${L.slice(0, 5).map(([k, X]) => `<li><span>${fmt ? fmt(k) : esc(k)}</span><b>${X.length}</b></li>`).join("")}</ol></div>` : "");
const yaDir = (d) => `<a href="#/persona?n=${encodeURIComponent(d)}">${esc(d)}</a>`;
function yaVsHTML(R) {
  if (!R.sorpresa) return "";
  const caja = (x, t, cls) => `<a class="ya-vs-p ${cls}" ${yaPeliA(x.p)}><span class="ya-vs-c">${posterHTML(x.p)}</span><span><small>${t}</small><b>${esc(tit(x.p))}</b><em>Tú ${fmt1(x.p.nota)} · webs ${fmt1(x.w)} · ${x.d >= 0 ? "+" : ""}${fmt1(x.d)}</em></span></a>`;
  return `<div class="ya-vs">${caja(R.sorpresa, "La gran sorpresa", "sube")}${R.decepcion && R.decepcion.d < 0 ? caja(R.decepcion, "La gran decepción", "baja") : ""}
    <p class="ya-vs-t">De media le pones a lo que ves <b>${R.vsMedia >= 0 ? "+" : ""}${fmt1(R.vsMedia)}</b> frente a las webs: ${Math.abs(R.vsMedia) < 0.25 ? "piensas como la crítica" : R.vsMedia > 0 ? "más generoso que la crítica" : "más exigente que la crítica"}. <a href="#/premios?ver=mios&a=${R.y}">Tus premios de ${R.y}</a></p></div>`;
}

// ---------------------------------------------------------------- A · Diario: el año como una cinta, de enero a diciembre, con los hitos donde ocurrieron
function anioDiario(R, A) {
  // hitos por fecha
  const hitos = new Map(), pon = (f, h) => hitos.set(f, [...(hitos.get(f) || []), h]);
  if (R.racha.n >= 3) pon(R.racha.desde, `Empieza tu racha más larga: ${R.racha.n} días seguidos`);
  if (R.mejor) { const x = R.pelis.find(({ p }) => p.id === R.mejor.id); if (x) pon(x.f, `Tu mejor nota del año: ${fmt1(R.mejor.nota)}`); }
  for (const d of R.descubres.filter((x) => x.n >= 2).slice(0, 6)) pon(d.f, `Primera de ${d.d} que ves · luego ${d.n - 1} más`);
  for (const [f, X] of R.dobles.slice(0, 4)) if (X.length >= 2) pon(f, `${X.length === 2 ? "Doble" : X.length === 3 ? "Triple" : X.length + "×"} sesión`);
  if (R.pelis.length >= 100) pon(R.pelis[99].f, "La número 100 del año");
  else if (R.pelis.length >= 50) pon(R.pelis[49].f, "La número 50 del año");
  const meses = R.meses.map((_, i) => R.pelis.filter(({ f }) => +f.slice(5, 7) === i + 1)).map((L, i) => [i, L]).filter(([, L]) => L.length);
  const maxMes = Math.max(...meses.map(([, L]) => L.length));
  const cifras = yaCifras(R);
  return `
  <section class="ya-cab">
    <div class="ya-cab-a"><div class="ya-y">${R.y}</div>${R.pasadoMismaFecha != null ? `<div class="ya-cmp">${yaComparaPasado(R)}</div>` : A ? `<div class="ya-cmp">${R.n - A.n >= 0 ? "+" : ""}${R.n - A.n} que en ${R.y - 1}</div>` : ""}</div>
    <div class="ya-cif">${cifras.map(([v, t]) => `<div><b>${v}</b><span>${t}</span></div>`).join("")}</div>
  </section>
  ${yaAviso(R)}
  <section class="ya-cinta">${meses.map(([i, L]) => {
    const notas = L.filter(({ p }) => p.nota != null).map(({ p }) => p.nota), cine = L.filter(({ p }) => esCineLugar(p.lugar)).length;
    return `<div class="ya-mes"><div class="ya-mes-h"><h3>${MESES[i]}</h3><span>${L.length} ${L.length === 1 ? "película" : "películas"}${notas.length ? ` · media ${fmt1(mean(notas))}` : ""}${cine ? ` · ${cine} en el cine` : ""}${L.length === maxMes && meses.length > 1 ? ` · <em>tu mes más cinéfilo</em>` : ""}</span></div>
      <div class="ya-fila">${L.map(({ p, f }) => `${(hitos.get(f) || []).splice(0).map((h) => `<div class="ya-hito"><span>${+f.slice(8, 10)} ${MESES[i].slice(0, 3)}</span>${esc(h)}</div>`).join("")}<a class="ya-p" ${yaPeliA(p)} title="${esc(tit(p))}${p.lugar ? " · " + esc(p.lugar) : ""}"><span class="ya-c">${posterHTML(p)}${yaNota(p.nota)}<span class="ya-d">${+f.slice(8, 10)}</span></span><span class="ya-t">${esc(tit(p))}</span><span class="ya-l">${esc(p.lugar || "")}</span></a>`).join("")}</div></div>`;
  }).join("")}</section>
  <section class="section ya-fin"><h2 class="h2">Tu ${R.y} en resumen</h2>
    ${R.top.length >= 3 ? `<div class="posters">${R.top.map((p) => pcard(p)).join("")}</div>` : ""}
    <div class="an-rankings">${yaRank(R.directores, "Directores", yaDir)}${yaRank(R.generos, "Géneros")}${yaRank(R.lugares, "Dónde")}${yaRank(R.paises, "Países")}</div>
    ${yaVsHTML(R)}
  </section>`;
}
const esCineLugar = (l) => !!l && (new Set(misCines().map((c) => norm(c.nombre))).has(norm(l)) || /cine|ocine|yelmo|kinepolis|cinesa|odeon|mk2|renoir|verdi|golem/i.test(l));

// ---------------------------------------------------------------- B · Calendario: el año de un vistazo (cuadrícula de días) y tus hábitos
function anioCalendario(R) {
  const y = R.y, ini = new Date(y, 0, 1), off = diaSem(isoDia(ini)), total = y % 4 === 0 ? 366 : 365;
  const hoyIso = todayISO();
  const celdas = [];
  for (let i = 0; i < off; i++) celdas.push(`<i class="ya-k vacia"></i>`);
  for (let i = 0; i < total; i++) {
    const d = new Date(y, 0, 1 + i), iso = isoDia(d), X = R.dias.get(iso) || [];
    const notas = X.filter((p) => p.nota != null).map((p) => p.nota);
    celdas.push(`<i class="ya-k ${X.length ? "si" : ""} ${iso > hoyIso ? "fut" : ""} ${X.length > 1 ? "doble" : ""}" data-dia="${iso}" ${X.length ? `style="--c:${notas.length ? scoreColor(Math.max(...notas)) : "var(--bombilla)"}"` : ""} data-tip="${esc(yaFechaTxt(iso))}${X.length ? ` · ${X.map((p) => tit(p)).join(" · ")}` : " · nada"}"></i>`);
  }
  const semanas = Math.ceil((off + total) / 7);
  const mesesCab = MESES.map((m, i) => { const d = new Date(y, i, 1), col = Math.floor((off + Math.round((d - ini) / 864e5)) / 7); return `<span style="grid-column:${col + 1}">${m.slice(0, 3)}</span>`; }).join("");
  const maxS = Math.max(1, ...R.semana);
  const flojo = R.meses.map((m, i) => [i, m.length]).filter(([i]) => y < new Date().getFullYear() || i <= new Date().getMonth()).sort((a, b) => a[1] - b[1])[0];
  const mesSel = R.pelis.length ? +R.pelis[R.pelis.length - 1].f.slice(5, 7) - 1 : 0;
  const tarjeta = (b, t, s) => `<div class="ya-h"><b>${b}</b><span>${t}</span>${s ? `<small>${s}</small>` : ""}</div>`;
  return `
  <section class="ya-cab ya-cab-b">
    <div class="ya-cab-a"><div class="ya-y">${y}</div>${R.pasadoMismaFecha != null ? `<div class="ya-cmp">${yaComparaPasado(R)}</div>` : ""}</div>
    <div class="ya-cif">${yaCifras(R).map(([v, t]) => `<div><b>${v}</b><span>${t}</span></div>`).join("")}</div>
  </section>
  ${yaAviso(R)}
  <section class="ya-cal-w">
    <div class="ya-cal-izq">
      <div class="ya-cal" style="--sem:${semanas}">
        <div class="ya-cal-m" style="grid-template-columns:repeat(${semanas}, 1fr)">${mesesCab}</div>
        <div class="ya-cal-d">${["L", "", "X", "", "V", "", "D"].map((d) => `<span>${d}</span>`).join("")}</div>
        <div class="ya-cal-g">${celdas.join("")}</div>
      </div>
      <div class="ya-cal-ley"><span>Menos nota</span>${[4, 5.5, 6.5, 7.5, 8.5, 9.5].map((n) => `<i style="background:${scoreColor(n)}"></i>`).join("")}<span>Más nota</span><i class="ya-k doble si" style="--c:var(--papel-3)"></i><span>Más de una ese día</span></div>
      <div class="ya-meses-b">${R.meses.map((m, i) => `<button type="button" data-mesp="${i}" class="${i === mesSel ? "on" : ""}" ${m.length ? "" : "disabled"}><b>${m.length || ""}</b><i style="height:${Math.round((100 * m.length) / Math.max(1, ...R.meses.map((x) => x.length)))}%;background:${m.length ? scoreColor(mean(m.filter((p) => p.nota != null).map((p) => p.nota)) || 6) : "transparent"}"></i><span>${MESES[i].slice(0, 3)}</span></button>`).join("")}</div>
    </div>
    <aside class="ya-panel" id="yaPanel"></aside>
  </section>
  <section class="section"><h2 class="h2">Tus costumbres</h2>
    <div class="ya-habitos">
      ${tarjeta(R.racha.n || 0, `${R.racha.n === 1 ? "día" : "días seguidos"} · tu mejor racha`, R.racha.n > 1 ? `del ${yaFechaTxt(R.racha.desde)} al ${yaFechaTxt(R.racha.hasta)}` : "")}
      ${tarjeta(R.rachaSem, "semanas seguidas viendo algo", R.semSin ? `${R.semSin} semanas sin ver nada` : "ni una semana sin cine")}
      ${tarjeta(R.dobles.length, R.dobles.length === 1 ? "día con doble sesión" : "días con más de una", R.dobles[0] ? `el récord: ${R.dobles[0][1].length} el ${yaFechaTxt(R.dobles[0][0])}` : "")}
      ${flojo ? tarjeta(flojo[1], `en ${MESES[flojo[0]]}, tu mes más flojo`, "") : ""}
      <div class="ya-h ya-sem"><span>Qué día ves cine</span><div>${R.semana.map((n, i) => `<p><i style="width:${Math.round((100 * n) / maxS)}%"></i><span>${YA_DIAS[i].slice(0, 3)}</span><b>${n}</b></p>`).join("")}</div></div>
      ${R.lugares.length ? `<div class="ya-h ya-sem"><span>Dónde</span><div>${R.lugares.slice(0, 6).map(([l, X]) => `<p><i style="width:${Math.round((100 * X.length) / R.lugares[0][1].length)}%"></i><span>${esc(l)}</span><b>${X.length}</b></p>`).join("")}</div></div>` : ""}
    </div>
  </section>
  <section class="section">${yaVsHTML(R)}</section>`;
}
function panelCalendario(R, sel) {
  let L, titulo;
  if (sel.dia) { L = (R.dias.get(sel.dia) || []).map((p) => ({ p, f: sel.dia })); titulo = yaFechaTxt(sel.dia); }
  else { L = R.pelis.filter(({ f }) => +f.slice(5, 7) === sel.mes + 1); titulo = MESES[sel.mes]; }
  const notas = L.filter(({ p }) => p.nota != null).map(({ p }) => p.nota);
  return `<div class="ya-panel-h"><h3>${esc(titulo)}</h3><span>${L.length ? `${L.length} ${L.length === 1 ? "película" : "películas"}${notas.length ? ` · media ${fmt1(mean(notas))}` : ""}` : "Ese día no viste nada"}</span></div>
    <div class="ya-panel-l">${L.map(({ p, f }) => `<a class="ya-pl" ${yaPeliA(p)}><span class="ya-pl-c">${posterHTML(p)}</span><span class="ya-pl-x"><b>${esc(tit(p))}</b><small>${esc([sel.dia ? "" : yaFechaTxt(f), p.lugar].filter(Boolean).join(" · "))}</small></span>${yaNota(p.nota)}</a>`).join("")}</div>`;
}

// ---------------------------------------------------------------- C · Capítulos: un resumen contado por pantallas grandes
function anioCapitulos(R, A) {
  const mesTop = R.meses.map((m, i) => [i, m]).sort((a, b) => b[1].length - a[1].length)[0];
  const maxMes = Math.max(1, ...R.meses.map((m) => m.length));
  const caps = [];
  caps.push(`<div class="ya-cap-k">Capítulo 1 · El año</div><h2 class="ya-cap-t">Viste <b>${R.n}</b> ${R.n === 1 ? "película" : "películas"}.</h2>
    <p class="ya-cap-s">${Math.round(R.horas)} horas delante de la pantalla${R.horas >= 24 ? `, ${fmt1(R.horas / 24)} días seguidos sin parar` : ""}. Tu nota media, ${R.media != null ? fmt1(R.media) : "–"}${A && A.media != null && R.media != null ? `, ${R.media >= A.media ? "más generoso" : "más exigente"} que en ${R.y - 1}` : ""}.${R.ritmo ? ` A este ritmo acabarás el año con ${R.ritmo}.` : ""}</p>`);
  if (mesTop && mesTop[1].length) caps.push(`<div class="ya-cap-k">Capítulo 2 · Tu mes</div><h2 class="ya-cap-t">Tu mes fue <b>${MESES[mesTop[0]]}</b>.</h2>
    <p class="ya-cap-s">${mesTop[1].length} películas${R.racha.n >= 3 ? ` y tu mejor racha: ${R.racha.n} días seguidos, desde el ${yaFechaTxt(R.racha.desde)}` : ""}.</p>
    <div class="ya-cap-meses">${R.meses.map((m, i) => `<div class="${i === mesTop[0] ? "on" : ""}"><b>${m.length || ""}</b><i style="height:${Math.round((100 * m.length) / maxMes)}%"></i><span>${MESES[i].slice(0, 3)}</span></div>`).join("")}</div>`);
  if (R.descubres.length) caps.push(`<div class="ya-cap-k">Capítulo 3 · Descubrimientos</div><h2 class="ya-cap-t">Te estrenaste con <b>${R.descubres.length}</b> ${R.descubres.length === 1 ? "director" : "directores"}.</h2>
    <p class="ya-cap-s">Los que más te engancharon:</p><div class="ya-cap-dir">${R.descubres.slice(0, 4).map((d) => `<a href="#/persona?n=${encodeURIComponent(d.d)}"><span class="ya-cap-c">${posterHTML(d.p)}</span><b>${esc(d.d)}</b><small>${d.n} ${d.n === 1 ? "película" : "películas"}${d.media ? ` · media ${fmt1(d.media)}` : ""}</small></a>`).join("")}</div>`);
  if (R.lugares.length) caps.push(`<div class="ya-cap-k">Capítulo 4 · Dónde</div><h2 class="ya-cap-t">Tu sala fue <b>${esc(R.lugares[0][0])}</b>.</h2>
    <p class="ya-cap-s">${R.cine} en el cine y ${R.casa} en casa. ${R.estrenos} eran estrenos (de ${R.y - 1} o ${R.y})${R.edad != null ? ` y, de media, lo que viste tenía ${Math.round(R.edad)} años` : ""}.</p>
    <div class="ya-cap-lug">${R.lugares.slice(0, 6).map(([l, X]) => `<p><span>${esc(l)}</span><i style="width:${Math.round((100 * X.length) / R.lugares[0][1].length)}%"></i><b>${X.length}</b></p>`).join("")}</div>`);
  if (R.sorpresa) caps.push(`<div class="ya-cap-k">Capítulo 5 · Tú contra la crítica</div><h2 class="ya-cap-t">${Math.abs(R.vsMedia) < 0.25 ? "Piensas como la crítica." : R.vsMedia > 0 ? "Eres <b>más generoso</b> que la crítica." : "Eres <b>más exigente</b> que la crítica."}</h2>${yaVsHTML(R)}`);
  if (R.top.length) caps.push(`<div class="ya-cap-k">Capítulo 6 · Lo mejor</div><h2 class="ya-cap-t">Tu top ${R.top.length}.</h2>
    <div class="ya-cap-top">${R.top.map((p, i) => `<a ${yaPeliA(p)}><span class="ya-cap-c">${posterHTML(p)}<em>${i + 1}</em></span><b>${esc(tit(p))}</b>${yaNota(p.nota)}</a>`).join("")}</div>`);
  caps.push(`<div class="ya-cap-k">Capítulo 7 · Para compartir</div><h2 class="ya-cap-t">Tu ${R.y} en una imagen.</h2>
    <div class="ya-cap-img"><img id="yaImg" alt="Tu año en una imagen"><div><button class="btn btn-primary" id="anCompartir">${icon("upload")}Compartir mi ${R.y}</button><a class="btn" href="#yaDiario">Ver el diario completo</a></div></div>`);
  return `${yaAviso(R)}<div class="ya-caps">${caps.map((c, i) => `<section class="ya-cap" id="yaCap${i}">${c}${i < caps.length - 1 ? `<a class="ya-cap-sig" href="#" data-yacap="${i + 1}" aria-label="Siguiente">${icon("chevdown")}</a>` : ""}</section>`).join("")}</div>
    <div id="yaDiario">${diarioHTML(R)}</div>`;
}

// ---------------------------------------------------------------- la vista
SUB.anio = (v, qs) => {
  const vv = ["a", "b", "c", "actual"].includes(qs.get("v")) ? qs.get("v") : "a";
  const P = S.db.peliculas, Y = todosLosAnios(P);
  if (vv === "actual" || !Y.length) {
    SUB_ANIO_ACTUAL(v, qs);
    if (Y.length) v.insertAdjacentHTML("afterbegin", yaSelector(+(qs.get("a") || Y[Y.length - 1].a), vv));
    return;
  }
  const anios = Y.map((x) => x.a);
  const y = anios.includes(+qs.get("a")) ? +qs.get("a") : anios[anios.length - 1];
  const R = datosAnio(P, y), A = anios.includes(y - 1) ? datosAnio(P, y - 1) : null;
  const cuerpo = vv === "a" ? anioDiario(R, A) : vv === "b" ? anioCalendario(R) : anioCapitulos(R, A);
  v.innerHTML = `${yaSelector(y, vv)}
    <div class="ya-top">${yaAnios(Y, y, vv)}${vv !== "c" ? `<button class="btn" id="anCompartir">${icon("upload")}Compartir mi ${y}</button>` : ""}</div>
    <div class="ya ya-v${vv}">${cuerpo}</div>`;
  const comp = v.querySelector("#anCompartir");
  if (comp) comp.onclick = async (ev) => { const b = ev.currentTarget; b.disabled = true; try { await compartirAnio(R); } catch (e) { toast(`No se pudo crear la imagen: ${e.message}`, "x"); } b.disabled = false; };
  const raiz = v.querySelector(".ya");
  if (vv === "b") {
    const panel = raiz.querySelector("#yaPanel");
    const mesIni = R.pelis.length ? +R.pelis[R.pelis.length - 1].f.slice(5, 7) - 1 : 0;
    panel.innerHTML = panelCalendario(R, { mes: mesIni });
    raiz.onclick = (e) => {
      const d = e.target.closest("[data-dia]"), m = e.target.closest("[data-mesp]");
      if (!d && !m) return;
      raiz.querySelectorAll(".ya-k.on, [data-mesp].on").forEach((x) => x.classList.remove("on"));
      if (d) { d.classList.add("on"); panel.innerHTML = panelCalendario(R, { dia: d.dataset.dia }); }
      else { m.classList.add("on"); panel.innerHTML = panelCalendario(R, { mes: +m.dataset.mesp }); }
    };
  }
  if (vv === "c") {
    raiz.onclick = (e) => { const s = e.target.closest("[data-yacap]"); if (!s) return; e.preventDefault(); raiz.querySelector("#yaCap" + s.dataset.yacap)?.scrollIntoView({ behavior: "smooth", block: "start" }); };
    imagenAnio(R).then((b) => { const im = raiz.querySelector("#yaImg"); if (im && im.isConnected) im.src = URL.createObjectURL(b); }).catch(() => {});
  }
};
