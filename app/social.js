// ---------------------------------------------------------------- Amigos (dic-2026)
// Cuentas públicas o privadas, seguir (amigos = os seguís los dos), perfiles con sus películas y notas,
// % de coincidencia, recomendaciones cruzadas y a un amigo, compartir por enlace, notas de tus amigos en la ficha,
// «Ver con alguien» con tus amigos y listas compartidas. Todo vive en la API de Vercel (api/filora.js, lib/social.mjs).
// En la web usa tu sesión de siempre; en el PC, una sesión de la web aparte (localStorage filora.sesionWeb).
const WEB_PUBLICA = "https://filora-umber.vercel.app";
const SOC_KEY = "filora.sesionWeb";
const socBase = () => (STATIC ? API : WEB_PUBLICA);
const socSes = () => { if (STATIC) return getSes(); try { return JSON.parse(localStorage.getItem(SOC_KEY) || "null"); } catch (e) { return null; } };
const socSetSes = (s) => { if (STATIC) return setSes(s); try { s ? localStorage.setItem(SOC_KEY, JSON.stringify(s)) : localStorage.removeItem(SOC_KEY); } catch (e) { /* */ } };
// enlaces para compartir: siempre a la web pública (o a esta misma si ya es la de Vercel)
const webPublica = () => (STATIC && /(^|\.)vercel\.app$/.test(location.hostname) ? location.origin : WEB_PUBLICA);

async function sapi(ruta, { method = "GET", body, sinSesion = false } = {}) {
  const ses = sinSesion ? null : socSes();
  const r = await fetch(`${socBase()}/api/${ruta}`, { method, headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(ses ? { Authorization: `Bearer ${ses.token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && ses && !STATIC && /caducado/.test(j.error || "")) socSetSes(null);
  if (!r.ok) throw Object.assign(new Error(j.error || `Error ${r.status}`), { status: r.status });
  return j;
}

// ---------------------------------------------------------------- estado: tu red y los perfiles (en memoria unos minutos)
const SOC = { s: null, t: 0, perfiles: new Map(), pidiendo: new Map() };
async function miRed(fresca = false) {
  const ses = socSes();
  if (!ses) return null;
  if (SOC.u !== ses.usuario) { olvidarRed(); SOC.u = ses.usuario; } // otra cuenta en este navegador
  if (!fresca && SOC.s && Date.now() - SOC.t < 60e3) return SOC.s;
  try { SOC.s = await sapi("social"); SOC.t = Date.now(); } catch (e) { if (!SOC.s) throw e; }
  return SOC.s;
}
const olvidarRed = () => { SOC.s = null; SOC.t = 0; SOC.perfiles.clear(); };
async function perfilDe(u, fresca = false) {
  const c = SOC.perfiles.get(u);
  if (!fresca && c && Date.now() - c.t < 5 * 60e3) return c.d;
  if (!fresca && SOC.pidiendo.has(u)) return SOC.pidiendo.get(u);
  const p = sapi(`perfil/${encodeURIComponent(u)}`).then((d) => { SOC.perfiles.set(u, { d, t: Date.now() }); return d; }).finally(() => SOC.pidiendo.delete(u));
  SOC.pidiendo.set(u, p);
  return p;
}
// los que sigues y puedes ver (públicos o que te han aceptado), con su colección; los amigos primero
async function perfilesSeguidos(max = 30) {
  const s = await miRed();
  if (!s) return [];
  const amigos = new Set(s.amigos || []);
  const L = Object.keys(s.siguiendo || {}).sort((a, b) => (amigos.has(b) ? 1 : 0) - (amigos.has(a) ? 1 : 0)).slice(0, max);
  const out = [];
  for (let i = 0; i < L.length; i += 6) {
    const r = await Promise.all(L.slice(i, i + 6).map((u) => perfilDe(u).catch(() => null)));
    r.forEach((p) => { if (p && !p.privado) out.push(Object.assign(p, { amigo: amigos.has(p.usuario) })); });
  }
  return out;
}

// ---------------------------------------------------------------- comparar colecciones
const clavesPeli = (p) => { const ids = p.ids || {}, k = [];
  if (ids.imdb) k.push("i:" + ids.imdb); if (ids.wikidata) k.push("q:" + ids.wikidata);
  const t = norm(p.titulo || ""); if (t) k.push("t:" + t + "|" + (p.anio || "")); const o = norm(p.tituloOriginal || ""); if (o && o !== t) k.push("t:" + o + "|" + (p.anio || ""));
  return k; };
function indicePelis(P) { const m = new Map(); for (const p of P) for (const k of clavesPeli(p)) if (!m.has(k)) m.set(k, p); return m; }
const enIndice = (idx, p) => { for (const k of clavesPeli(p)) if (idx.has(k)) return idx.get(k); return null; };
// «coincidís en el 78 % de las 120 que habéis visto ambos»: misma nota con 1,5 puntos de margen
function coincidencia(mias, suyas) {
  const idx = indicePelis(suyas.filter((p) => p.nota != null)), comunes = [];
  for (const p of mias) { if (p.nota == null) continue; const o = enIndice(idx, p); if (o) comunes.push([p, o]); }
  const iguales = comunes.filter(([a, b]) => Math.abs(a.nota - b.nota) <= 1.5).length;
  return { n: comunes.length, pct: comunes.length ? Math.round((iguales / comunes.length) * 100) : null, comunes };
}
const coincTxt = (c, u) => (c.n >= 3 ? `Coincidís en el <b>${c.pct} %</b> de las ${fmtInt(c.n)} que habéis visto los dos` : c.n ? `Habéis visto ${c.n} en común: aún pocas para saber si coincidís` : `Aún no habéis visto ninguna en común`);

// ---------------------------------------------------------------- piezas
const inicial = (u) => esc((u || "?").slice(0, 1).toUpperCase());
const avatar = (u, cls = "") => `<span class="sc-av ${cls}" style="--h:${[...String(u)].reduce((a, c) => a + c.charCodeAt(0), 0) % 360}">${inicial(u)}</span>`;
const nombreDe = (p) => (p.nombre ? `${esc(p.nombre)} <small>@${esc(p.usuario)}</small>` : `@${esc(p.usuario)}`);
const fechaPeli = (p) => p.fechaVisto || String(p["añadido"] || "").slice(0, 10) || "";
const haceTxt = (iso) => { if (!iso) return ""; const d = Math.round((Date.parse(todayISO()) - Date.parse(iso.slice(0, 10))) / 864e5);
  return d <= 0 ? "hoy" : d === 1 ? "ayer" : d < 7 ? `hace ${d} días` : d < 60 ? `hace ${Math.round(d / 7)} sem.` : fechaLarga(iso.slice(0, 10)) + (iso.slice(0, 4) !== todayISO().slice(0, 4) ? ` de ${iso.slice(0, 4)}` : ""); };
// carátula de una película de otra persona: su nota y, si tú también la viste, la tuya
function cartaAjena(p, u, sub = "") {
  const mia = typeof vistaYa === "function" ? vistaYa(p) : null;
  const href = mia ? `#/coleccion?ficha=${mia.id}` : fichaDe(p);
  return `<a class="ia-c sc-c" href="${href}"><span class="ia-c-cartel">${posterHTML(p)}<span class="sc-nota" title="Nota de ${esc(u)}">${scoreBadge(p.nota)}</span>${mia ? `<span class="sc-tuya" title="Tu nota">tú ${fmt1(mia.nota)}</span>` : ""}</span>
    <span class="ia-c-t">${esc(p.titulo)}</span><span class="ia-c-s">${sub || esc([p.anio, splitDir(p.director)[0]].filter(Boolean).join(" · "))}</span></a>`;
}
function botonSeguir(u, rel, publico) {
  if (!rel) return "";
  if (rel.sigo) return `<button class="btn btn-sm" data-scdejar="${esc(u)}" title="Dejar de seguir">${icon("check")}${rel.amigos ? "Amigos" : "Siguiendo"}</button>`;
  if (rel.pendiente) return `<button class="btn btn-sm" data-scdejar="${esc(u)}" title="Cancelar la solicitud">${icon("clock")}Solicitud enviada</button>`;
  return `<button class="btn btn-sm btn-primary" data-scseguir="${esc(u)}">${icon("plus")}${rel.meSigue ? "Seguir también" : publico === false ? "Pedir seguirle" : "Seguir"}</button>`;
}
// los botones Seguir / Dejar de seguir funcionan en cualquier página
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest("[data-scseguir],[data-scdejar]");
  if (!b) return;
  ev.preventDefault(); ev.stopPropagation();
  const u = b.dataset.scseguir || b.dataset.scdejar, seguir = b.dataset.scseguir != null;
  if (!seguir && !confirm(`¿Dejar de seguir a ${u}?`)) return;
  b.disabled = true;
  try {
    const r = await sapi(`seguir/${encodeURIComponent(u)}`, { method: seguir ? "POST" : "DELETE" });
    olvidarRed();
    toast(seguir ? (r.pendiente ? `Solicitud enviada a ${u}` : r.amigos ? `Ya sois amigos, ${u} y tú` : `Sigues a ${u}`) : `Has dejado de seguir a ${u}`, seguir ? "check" : "x");
    render._keep = true; render();
  } catch (e) { toast(e.message, "x"); b.disabled = false; }
}, true);

// ---------------------------------------------------------------- compartir una película (WhatsApp, Instagram, correo…)
const botonCompartir = (p) => `<button class="icon-btn" data-compartir="${esc(JSON.stringify(itemDe(p)))}" title="Compartir o recomendar">${icon("share")}</button>`;
function abrirCompartir(it) {
  const p = peliDeItem(it), mia = typeof vistaYa === "function" ? vistaYa(p) : null;
  const url = q_url(it), titulo = `«${it.t}»${it.a ? ` (${it.a})` : ""}`;
  const texto = mia && mia.nota != null ? `${titulo}: le he dado un ${fmt1(mia.nota)} en Filora.` : `Mira ${titulo} en Filora.`;
  const e = encodeURIComponent, todo = `${texto} ${url}`;
  const destinos = [
    ["WhatsApp", `https://wa.me/?text=${e(todo)}`, "#25d366"],
    ["Telegram", `https://t.me/share/url?url=${e(url)}&text=${e(texto)}`, "#2aabee"],
    ["X", `https://x.com/intent/post?text=${e(texto)}&url=${e(url)}`, "#111"],
    ["Correo", `mailto:?subject=${e(titulo + " · Filora")}&body=${e(todo)}`, "#8f7cff"],
  ];
  modal(`<div class="sheet-body sc-comp"><div class="h2">Compartir</div><p class="muted">${esc(titulo)}</p>
    <div class="sc-dest">${destinos.map(([n, h, c]) => `<a class="sc-d" href="${h}" target="_blank" rel="noopener" style="--c:${c}"><span>${esc(n.slice(0, 1))}</span>${n}</a>`).join("")}
      <button class="sc-d" id="scInsta" style="--c:#e1306c"><span>I</span>Instagram</button>
      <button class="sc-d" id="scCopia" style="--c:var(--papel-3)"><span>${icon("check")}</span>Copiar enlace</button></div>
    <input class="input sc-url" value="${esc(url)}" readonly>
    <div id="scRec" class="sc-rec"></div></div>`, "sheet-sm");
  const copiar = async (msg) => { try { await navigator.clipboard.writeText(todo); toast(msg); } catch (er) { $(".sc-url").select(); toast("Selecciónalo y cópialo", "x"); } };
  $("#scCopia").onclick = () => copiar("Enlace copiado");
  // Instagram no tiene enlace para compartir desde la web: en el móvil, el menú «Compartir» del sistema (sale Instagram); si no, se copia
  $("#scInsta").onclick = async () => {
    if (navigator.share) { try { await navigator.share({ title: titulo, text: texto, url }); return; } catch (er) { if (er.name === "AbortError") return; } }
    copiar("Enlace copiado: pégalo en un mensaje o historia de Instagram");
  };
  pintarRecomendar($("#scRec"), it, mia);
}
const q_url = (it) => `${webPublica()}/#/pelicula?${it.q ? `q=${it.q}` : it.tt ? `imdb=${it.tt}` : it.fa ? `fa=${it.fa}` : `t=${encodeURIComponent(it.t)}`}`;
// «Recomendar a un amigo»: le llega a su apartado Amigos (y a su Inicio)
async function pintarRecomendar(box, it, mia) {
  if (!box) return;
  if (!socSes()) { box.innerHTML = `<p class="dim sc-nota-p">${STATIC ? `<a href="#" data-login>Entra con tu cuenta</a>` : `<a href="#/amigos">Conecta tu cuenta de la web</a>`} para recomendársela a tus amigos.</p>`; return; }
  let s;
  try { s = await miRed(); } catch (e) { box.innerHTML = ""; return; }
  const A = s.amigos || [];
  if (!A.length) { box.innerHTML = `<p class="dim sc-nota-p">Cuando tengas amigos (os seguís los dos) podrás recomendársela desde aquí. <a href="#/amigos">Buscar amigos</a></p>`; return; }
  box.innerHTML = `<div class="sc-rec-h">${icon("users")}Recomendar a un amigo</div>
    <div class="sc-rec-l">${A.map((u) => `<label class="sc-rec-a"><input type="checkbox" value="${esc(u)}">${avatar(u)}${esc(u)}</label>`).join("")}</div>
    <textarea class="input" id="scMsg" rows="2" maxlength="500" placeholder="Un mensaje (opcional): «Te va a encantar, es muy de tu estilo»"></textarea>
    <button class="btn btn-primary" id="scEnviar">${icon("users")}Recomendar</button>`;
  $("#scEnviar").onclick = async () => {
    const L = [...box.querySelectorAll("input:checked")].map((x) => x.value);
    if (!L.length) return toast("Elige al menos un amigo", "x");
    const peli = { titulo: it.t, ...(it.a ? { anio: +it.a } : {}), ...(it.poster ? { poster: it.poster } : {}), ids: { ...(it.tt ? { imdb: it.tt } : {}), ...(it.q ? { wikidata: it.q } : {}), ...(it.fa ? { filmaffinity: String(it.fa) } : {}) } };
    $("#scEnviar").disabled = true;
    try {
      for (const u of L) await sapi(`recomendar/${encodeURIComponent(u)}`, { method: "POST", body: { peli, msg: $("#scMsg").value.trim(), nota: mia && mia.nota != null ? mia.nota : null } });
      closeModal(); toast(`Recomendada a ${L.join(", ")}`, "check");
    } catch (e) { toast(e.message, "x"); $("#scEnviar").disabled = false; }
  };
}
document.addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-compartir]");
  if (!b) return;
  ev.preventDefault(); ev.stopPropagation();
  try { abrirCompartir(JSON.parse(b.dataset.compartir)); } catch (e) { /* nada */ }
}, true);

// ---------------------------------------------------------------- la nota de tus amigos en la ficha
const bloqueAmigos = (p) => {
  if (!socSes()) return "";
  const it = itemDe(p);
  setTimeout(() => llenarAmigos(), 0);
  return `<section class="fd-bloque sc-fa" data-amg="${esc(JSON.stringify({ t: it.t, a: it.a, tt: it.tt, q: it.q, o: p.tituloOriginal || "" }))}" hidden></section>`;
};
async function llenarAmigos(intento = 0) {
  const L = $$("[data-amg]:not([data-hecho])");
  if (!L.length) { if (intento < 6) setTimeout(() => llenarAmigos(intento + 1), 250); return; }
  L.forEach((el) => (el.dataset.hecho = "1"));
  let P;
  try { P = await perfilesSeguidos(); } catch (e) { return; }
  for (const el of L) {
    if (!el.isConnected) continue;
    const x = JSON.parse(el.dataset.amg), ref = { titulo: x.t, tituloOriginal: x.o, anio: x.a, ids: { ...(x.tt ? { imdb: x.tt } : {}), ...(x.q ? { wikidata: x.q } : {}) } };
    const vistas = [], quieren = [];
    for (const pf of P) {
      const v = enIndice(pf._idx = pf._idx || indicePelis(pf.peliculas || []), ref);
      if (v) vistas.push([pf, v]);
      else if (enIndice(pf._idxP = pf._idxP || indicePelis(pf.pendientes || []), ref)) quieren.push(pf);
    }
    if (!vistas.length && !quieren.length) continue;
    vistas.sort((a, b) => (b[1].nota ?? -1) - (a[1].nota ?? -1));
    const conNota = vistas.filter(([, v]) => v.nota != null), media = conNota.length >= 2 ? mean(conNota.map(([, v]) => v.nota)) : null;
    el.innerHTML = `<h3 class="fd-h">Tus amigos${media != null ? ` <small>media ${fmt1(media)} de ${conNota.length}</small>` : ""}</h3>
      <div class="sc-fa-l">${vistas.slice(0, 8).map(([pf, v]) => `<a class="sc-fa-f" href="#/perfil?u=${encodeURIComponent(pf.usuario)}">${avatar(pf.usuario)}<b>${esc(pf.nombre || pf.usuario)}</b>${scoreBadge(v.nota)}
        <small>${v.fechaVisto ? haceTxt(v.fechaVisto) : ""}${v.favorita ? " · favorita" : ""}</small>${v.resena ? `<q>${esc(v.resena.slice(0, 220))}</q>` : ""}</a>`).join("")}</div>
      ${quieren.length ? `<p class="dim sc-fa-q">${icon("bookmark")}La ${vistas.length ? "tienen" : "tiene" + (quieren.length > 1 ? "n" : "")} en pendientes: ${quieren.slice(0, 6).map((pf) => `<a href="#/perfil?u=${encodeURIComponent(pf.usuario)}">${esc(pf.nombre || pf.usuario)}</a>`).join(", ")}${quieren.length > 6 ? ` y ${quieren.length - 6} más` : ""}</p>` : ""}`;
    el.hidden = false;
  }
}

// ---------------------------------------------------------------- entrar (en el PC, con tu cuenta de la web)
function formEntrarWeb(box, alEntrar) {
  box.innerHTML = `<section class="sc-entrar"><h2 class="h2">Conecta tu cuenta de la web</h2>
    <p class="muted">Tus amigos viven en la web de Filora. Entra con tu cuenta (la de <b>${esc(WEB_PUBLICA.replace("https://", ""))}</b>) y aquí verás sus películas, sus notas y lo que te recomiendan. Tu colección del PC no cambia.</p>
    <form id="scEntrarF" class="sc-entrar-f"><input class="input" id="scU" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="Usuario o correo">
      <input class="input" id="scP" name="password" type="password" autocomplete="current-password" placeholder="Contraseña">
      <button class="btn btn-primary">${icon("check")}Entrar</button></form><p id="scErr" class="sc-err" role="alert"></p>
    <p class="dim">¿Sin cuenta? Créala en la web y vuelve: <a href="${WEB_PUBLICA}" target="_blank" rel="noopener">${esc(WEB_PUBLICA.replace("https://", ""))}</a></p></section>`;
  $("#scEntrarF").onsubmit = async (ev) => {
    ev.preventDefault();
    try {
      const j = await sapi("entrar", { method: "POST", body: { usuario: $("#scU").value.trim(), clave: $("#scP").value }, sinSesion: true });
      socSetSes({ usuario: j.usuario, token: j.token }); olvidarRed(); alEntrar();
    } catch (e) { $("#scErr").textContent = e.status === 402 || e.status >= 500 ? "La web de Filora no responde ahora mismo." : e.message; }
  };
}

// ---------------------------------------------------------------- #/amigos
S.amg = S.amg || { q: "" };
VIEWS.amigos = async (v) => {
  const yo = location.hash, vivo = () => location.hash === yo && v.isConnected;
  if (!socSes()) {
    if (STATIC) {
      v.innerHTML = `<div class="empty sc-vacio"><div class="h2">Amigos</div><p>Con una cuenta puedes seguir a otros, ver sus películas y sus notas, saber en cuánto coincidís, recomendaros películas y hacer listas juntos.</p>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><button class="btn btn-primary" data-login="crear">${icon("plus")}Crear cuenta</button><button class="btn" data-login>Entrar</button></div></div>`;
    } else formEntrarWeb(v, () => render());
    return;
  }
  v.innerHTML = `<div class="sc"><div class="empty"><div class="spinner"></div></div></div>`;
  let s;
  try { s = await miRed(true); } catch (e) { if (vivo()) v.innerHTML = `<div class="empty"><div class="h2">No se ha podido cargar</div>${esc(e.message)}<br><br><button class="btn" onclick="render()">Reintentar</button></div>`; return; }
  if (!vivo()) return;
  const ses = socSes(), solicitudes = Object.keys(s.solicitudes || {}), buzon = (s.buzon || []).filter((x) => !x.hecha);
  const amigos = s.amigos || [], siguiendo = Object.keys(s.siguiendo || {}).filter((u) => !amigos.includes(u)), seguidores = Object.keys(s.seguidores || {}).filter((u) => !amigos.includes(u));
  v.innerHTML = `<div class="sc">
    <header class="sc-cab"><div><h1 class="h1">Amigos</h1><p class="muted">${fmtInt(amigos.length)} ${amigos.length === 1 ? "amigo" : "amigos"} · sigues a ${fmtInt(Object.keys(s.siguiendo || {}).length)} · te siguen ${fmtInt(Object.keys(s.seguidores || {}).length)}</p></div>
      <div class="sc-cab-acc"><a class="btn btn-sm" href="#/perfil?u=${encodeURIComponent(ses.usuario)}">${avatar(ses.usuario)}Tu perfil</a><button class="btn btn-sm" id="scCompPerfil">${icon("share")}Invitar</button>${!STATIC ? `<button class="btn btn-sm btn-ghost" id="scSalirWeb">Salir de la web</button>` : ""}</div></header>
    ${!s.publico ? `<div class="sc-aviso">${icon("eyeoff")}<div><b>Tu cuenta es privada.</b> Solo te ven quienes aceptas. Si la haces pública, cualquiera puede ver tus películas y seguirte sin pedírtelo.</div><button class="btn btn-sm btn-primary" id="scPublica">Hacerla pública</button></div>` : ""}
    <label class="sc-busca">${icon("search")}<input class="input" id="scQ" placeholder="Busca a alguien por su usuario…" autocomplete="off" autocapitalize="none" value="${esc(S.amg.q)}"></label>
    <div id="scGente" class="sc-gente"></div>
    ${solicitudes.length ? `<section class="sc-sec"><h2>Quieren seguirte <small>${solicitudes.length}</small></h2><div class="sc-filas">${solicitudes.map((u) => `<div class="sc-fila">${avatar(u)}<a href="#/perfil?u=${encodeURIComponent(u)}"><b>@${esc(u)}</b></a>
      <span class="sc-fila-acc"><button class="btn btn-sm btn-primary" data-scacepta="${esc(u)}">Aceptar y seguir</button><button class="btn btn-sm" data-scacepta1="${esc(u)}">Solo aceptar</button><button class="icon-btn" data-screchaza="${esc(u)}" title="Rechazar">${icon("x")}</button></span></div>`).join("")}</div></section>` : ""}
    ${buzon.length ? `<section class="sc-sec"><h2>Te recomiendan <small>${buzon.length}</small></h2><div class="ia-tira sc-buzon">${buzon.slice(0, 30).map(cartaBuzon).join("")}</div></section>` : ""}
    <section class="sc-sec" id="scActividad"><h2>Lo último que han visto</h2><div class="dim cargando-mini">Cargando…</div></section>
    <section class="sc-sec"><h2>Tus amigos <small>${amigos.length}</small></h2>${amigos.length ? `<div class="sc-personas" id="scAmigos">${amigos.map((u) => personaHTML({ usuario: u }, "amigo")).join("")}</div>` : `<p class="dim">Aún no tienes amigos en Filora. Busca a alguien por su usuario o mándale tu perfil con «Invitar». Sois amigos cuando os seguís los dos.</p>`}</section>
    ${siguiendo.length ? `<section class="sc-sec"><h2>Sigues <small>${siguiendo.length}</small></h2><div class="sc-personas">${siguiendo.map((u) => personaHTML({ usuario: u }, "sigo")).join("")}</div></section>` : ""}
    ${seguidores.length ? `<section class="sc-sec"><h2>Te siguen <small>${seguidores.length}</small></h2><div class="sc-personas">${seguidores.map((u) => personaHTML({ usuario: u }, "teSigue")).join("")}</div></section>` : ""}
    <section class="sc-sec" id="scSug" hidden></section>
  </div>`;
  // buscar gente
  const q = $("#scQ", v), gente = $("#scGente", v);
  const buscar = async () => {
    const t = q.value.trim(); S.amg.q = t;
    if (t.length < 2) { gente.innerHTML = ""; return; }
    try {
      const L = await sapi(`gente?q=${encodeURIComponent(t)}`);
      if (q.value.trim() !== t) return;
      gente.innerHTML = L.length ? L.map((x) => `<div class="sc-fila">${avatar(x.usuario)}<a href="#/perfil?u=${encodeURIComponent(x.usuario)}">${nombreDe(x)}</a>${!x.publico ? `<small class="sc-priv">${icon("eyeoff")}privada</small>` : ""}<span class="sc-fila-acc">${botonSeguir(x.usuario, x, x.publico)}</span></div>`).join("")
        : `<p class="dim">Nadie con un usuario que empiece por «${esc(t)}».</p>`;
    } catch (e) { gente.innerHTML = `<p class="dim">${esc(e.message)}</p>`; }
  };
  q.oninput = () => { clearTimeout(q.t); q.t = setTimeout(buscar, 300); };
  if (S.amg.q) buscar();
  // acciones
  v.onclick = async (ev) => {
    const b = ev.target.closest("[data-scacepta],[data-scacepta1],[data-screchaza],[data-bzpend],[data-bzquita]");
    if (!b) return;
    b.disabled = true;
    try {
      const d = b.dataset;
      if (d.scacepta || d.scacepta1 || d.screchaza) {
        const u = d.scacepta || d.scacepta1 || d.screchaza;
        await sapi(`solicitud/${encodeURIComponent(u)}`, { method: "POST", body: { aceptar: !d.screchaza, seguirTambien: !!d.scacepta } });
        toast(d.screchaza ? "Solicitud rechazada" : d.scacepta ? `${u} y tú ya sois amigos` : `${u} ya te sigue`, d.screchaza ? "x" : "check");
      } else if (d.bzpend) {
        const r = buzon.find((x) => x.id === d.bzpend);
        if (ro()) { toast("Entra con tu cuenta para guardar pendientes", "x"); b.disabled = false; return; }
        await addPending({ ...r.peli, ids: r.peli.ids || {} }, `Te la recomendó ${r.de}`);
        await sapi(`buzon/${r.id}`, { method: "DELETE" });
      } else if (d.bzquita) await sapi(`buzon/${d.bzquita}`, { method: "DELETE" });
      olvidarRed(); render._keep = true; render();
    } catch (e) { toast(e.message, "x"); b.disabled = false; }
  };
  const pub = $("#scPublica", v);
  if (pub) pub.onclick = async () => { try { await sapi("cuenta", { method: "PUT", body: { publico: true } }); olvidarRed(); toast("Tu cuenta ya es pública"); render(); } catch (e) { toast(e.message, "x"); } };
  $("#scCompPerfil", v).onclick = () => compartirPerfil(ses.usuario);
  const sw = $("#scSalirWeb", v);
  if (sw) sw.onclick = () => { socSetSes(null); olvidarRed(); render(); };
  // actividad, cifras de cada persona y sugerencias, por detrás
  perfilesSeguidos().then((P) => {
    if (!vivo()) return;
    const act = P.flatMap((pf) => (pf.peliculas || []).filter((p) => fechaPeli(p)).map((p) => ({ p, pf, f: fechaPeli(p) })))
      .sort((a, b) => b.f.localeCompare(a.f)).slice(0, 30);
    const box = $("#scActividad");
    if (box) box.innerHTML = `<h2>Lo último que han visto</h2>${act.length ? `<div class="ia-tira">${act.map(({ p, pf }) => cartaAjena(p, pf.usuario, `<b>${esc(pf.nombre || pf.usuario)}</b> · ${haceTxt(fechaPeli(p))}`)).join("")}</div>`
      : `<p class="dim">${P.length ? "Las personas que sigues aún no han apuntado películas." : "Cuando sigas a alguien, aquí verás lo que va viendo y con qué nota."}</p>`}`;
    for (const pf of P) $$(`[data-scp="${CSS.escape(pf.usuario)}"]`, v).forEach((el) => (el.outerHTML = personaHTML(pf, el.dataset.rol)));
  }).catch(() => { const box = $("#scActividad"); if (box) box.remove(); });
  sapi("sugerencias").then((L) => {
    const box = $("#scSug");
    if (!vivo() || !box || !L.length) return;
    box.hidden = false;
    box.innerHTML = `<h2>Quizá conozcas</h2><div class="sc-filas">${L.map((x) => `<div class="sc-fila">${avatar(x.usuario)}<a href="#/perfil?u=${encodeURIComponent(x.usuario)}">${nombreDe(x)}</a><small class="dim">${x.teSigue ? "te sigue" : `${x.comunes} ${x.comunes === 1 ? "amigo" : "amigos"} en común`}</small>
      <span class="sc-fila-acc">${botonSeguir(x.usuario, { sigo: false, meSigue: !!x.teSigue }, x.publico)}</span></div>`).join("")}</div>`;
  }).catch(() => {});
};
function cartaBuzon(r) {
  const p = { titulo: r.peli.titulo, anio: r.peli.anio, poster: r.peli.poster, ids: r.peli.ids || {}, director: r.peli.director || "" };
  const mia = typeof vistaYa === "function" ? vistaYa(p) : null, m = !mia && typeof conPct === "function" ? conPct({ ...p }).m : null;
  return `<div class="ia-c sc-bz"><a class="ia-c-cartel" href="${mia ? `#/coleccion?ficha=${mia.id}` : fichaDe(p)}">${posterHTML(p)}${m ? matchTag(m.pct, m.critica) : mia ? scoreBadge(mia.nota) : ""}</a>
    <span class="ia-c-t">${esc(p.titulo)}</span><span class="ia-c-s">De <a href="#/perfil?u=${encodeURIComponent(r.de)}">${esc(r.de)}</a>${r.nota != null ? ` · le dio un ${fmt1(r.nota)}` : ""} · ${haceTxt(r.fecha)}</span>
    ${r.msg ? `<q class="sc-bz-m">${esc(r.msg)}</q>` : ""}
    <span class="sc-bz-acc">${!mia ? `<button class="btn btn-sm" data-bzpend="${r.id}">${icon("bookmark")}A pendientes</button>` : `<span class="dim">Ya la viste</span>`}<button class="icon-btn" data-bzquita="${r.id}" title="Quitar">${icon("x")}</button></span></div>`;
}
// una persona en las listas de Amigos: con su colección, cifras y coincidencia contigo
function personaHTML(pf, rol) {
  if (!pf.peliculas) return `<a class="sc-per" data-scp="${esc(pf.usuario)}" data-rol="${rol}" href="#/perfil?u=${encodeURIComponent(pf.usuario)}">${avatar(pf.usuario)}<b>@${esc(pf.usuario)}</b><small class="dim">${rol === "teSigue" ? "te sigue" : ""}</small></a>`;
  const c = coincidencia(S.db.peliculas, pf.peliculas), ult = [...pf.peliculas].sort((a, b) => fechaPeli(b).localeCompare(fechaPeli(a)))[0];
  return `<a class="sc-per" href="#/perfil?u=${encodeURIComponent(pf.usuario)}">${avatar(pf.usuario)}<b>${esc(pf.nombre || "@" + pf.usuario)}</b>
    <small>${fmtInt(pf.peliculas.length)} películas${c.n >= 3 ? ` · coincidís ${c.pct} %` : ""}</small>${ult ? `<small class="dim">Última: ${esc(ult.titulo)}${ult.nota != null ? ` · ${fmt1(ult.nota)}` : ""}</small>` : ""}</a>`;
}
async function compartirPerfil(u) {
  const url = `${webPublica()}/#/perfil?u=${encodeURIComponent(u)}`, texto = `Sígueme en Filora y compara nuestras películas:`;
  if (navigator.share && matchMedia("(max-width: 860px)").matches) { try { await navigator.share({ title: "Filora", text: texto, url }); return; } catch (e) { if (e.name === "AbortError") return; } }
  const e = encodeURIComponent;
  modal(`<div class="sheet-body sc-comp"><div class="h2">Invitar a Filora</div><p class="muted">Manda tu perfil: al abrirlo podrán crear su cuenta y seguirte.</p>
    <div class="sc-dest"><a class="sc-d" style="--c:#25d366" target="_blank" rel="noopener" href="https://wa.me/?text=${e(texto + " " + url)}"><span>W</span>WhatsApp</a>
      <a class="sc-d" style="--c:#2aabee" target="_blank" rel="noopener" href="https://t.me/share/url?url=${e(url)}&text=${e(texto)}"><span>T</span>Telegram</a>
      <a class="sc-d" style="--c:#8f7cff" href="mailto:?subject=${e("Filora")}&body=${e(texto + " " + url)}"><span>C</span>Correo</a>
      <button class="sc-d" style="--c:var(--papel-3)" id="scCopiaP"><span>${icon("check")}</span>Copiar enlace</button></div><input class="input sc-url" value="${esc(url)}" readonly></div>`, "sheet-sm");
  $("#scCopiaP").onclick = async () => { try { await navigator.clipboard.writeText(url); toast("Enlace copiado"); } catch (er) { $(".sc-url").select(); } };
}

// ---------------------------------------------------------------- #/perfil?u=
const PF_TABS = [["ultimas", "Últimas"], ["coleccion", "Colección"], ["gustos", "Gustos"], ["paravos", "Para vosotros"], ["anio", "Vuestro año"], ["listas", "Listas"]];
S.pf = S.pf || { q: "", orden: "nota", lim: 120 };
VIEWS.perfil = async (v, qs) => {
  const u = (qs.get("u") || "").toLowerCase(), tab = PF_TABS.some(([k]) => k === qs.get("tab")) ? qs.get("tab") : "ultimas";
  const yo = location.hash.split("&tab=")[0], vivo = () => location.hash.split("&tab=")[0] === yo && v.isConnected;
  if (!u) { location.hash = "#/amigos"; return; }
  if (!SOC.perfiles.has(u)) v.innerHTML = `<div class="empty"><div class="spinner"></div></div>`;
  let pf;
  try { pf = await perfilDe(u, !render._keep); } catch (e) {
    if (vivo()) v.innerHTML = `<div class="empty"><div class="h2">${e.status === 404 ? `No existe la cuenta «${esc(u)}»` : "No se ha podido cargar el perfil"}</div>${e.status === 404 ? "" : esc(e.message)}<br><br><a class="btn" href="#/amigos">Ir a Amigos</a></div>`;
    return;
  }
  if (!vivo()) return;
  const ses = socSes(), soyYo = !!pf.yo, rel = pf.relacion;
  const P = pf.peliculas || [], conNota = P.filter((p) => p.nota != null), media = conNota.length ? mean(conNota.map((p) => p.nota)) : pf.media;
  const c = !soyYo && P.length && S.db.peliculas.length ? coincidencia(S.db.peliculas, P) : null;
  const cab = `<header class="pf-cab">${avatar(u, "grande")}
    <div class="pf-cab-t"><h1 class="h1">${esc(pf.nombre || u)}</h1><div class="pf-u">@${esc(u)}${pf.desde ? ` · en Filora desde ${fechaLarga(pf.desde)} de ${pf.desde.slice(0, 4)}` : ""}${!pf.publico ? ` · <span class="sc-priv">${icon("eyeoff")}cuenta privada</span>` : ""}${rel && rel.meSigue ? ` · <span class="pf-tesigue">te sigue</span>` : ""}</div>
      <div class="pf-cifras"><span><b>${fmtInt(pf.privado ? pf.n || 0 : P.length)}</b>películas</span>${media != null ? `<span><b>${fmt1(media)}</b>nota media</span>` : ""}<span><b>${fmtInt(pf.amigos || 0)}</b>amigos</span><span><b>${fmtInt(pf.seguidores || 0)}</b>seguidores</span><span><b>${fmtInt(pf.siguiendo || 0)}</b>sigue</span></div>
      ${c ? `<p class="pf-coinc">${coincTxt(c, u)}</p>` : ""}</div>
    <div class="pf-acc">${soyYo ? `<span class="dim">Así te ven los demás</span>${STATIC ? `<button class="btn btn-sm" data-cuenta>${icon("settings")}Tu cuenta</button>` : ""}` : ses ? botonSeguir(u, rel, pf.publico) : `<button class="btn btn-sm btn-primary" data-login>Entra para seguirle</button>`}
      ${!soyYo && !pf.privado && S.db.peliculas.length ? `<a class="btn btn-sm" href="#/juntos?u=${encodeURIComponent(u)}">${icon("users")}Ver juntos</a>` : ""}<button class="btn btn-sm" id="pfComp">${icon("share")}Compartir</button></div></header>`;
  if (pf.privado) {
    v.innerHTML = `<div class="sc pf">${cab}<div class="empty"><div class="h2">Esta cuenta es privada</div>${rel && rel.pendiente ? "Le has pedido seguirle: cuando te acepte, verás sus películas." : "Pídele seguirle y, cuando te acepte, verás sus películas y sus notas."}</div></div>`;
    $("#pfComp", v).onclick = () => compartirPerfil(u);
    return;
  }
  v.innerHTML = `<div class="sc pf">${cab}
    <nav class="pestanas pf-tabs">${PF_TABS.filter(([k]) => !(soyYo && (k === "paravos" || k === "anio"))).map(([k, l]) => `<a class="${k === tab ? "on" : ""}" href="#/perfil?u=${encodeURIComponent(u)}${k === "ultimas" ? "" : `&tab=${k}`}">${l}${k === "listas" && (pf.listas || []).length ? ` <small>${pf.listas.length}</small>` : ""}</a>`).join("")}</nav>
    <div id="pfT"></div></div>`;
  $("#pfComp", v).onclick = () => compartirPerfil(u);
  const T = $("#pfT", v), nombre = pf.nombre || u;
  if (tab === "ultimas") {
    const L = [...P].filter((p) => fechaPeli(p)).sort((a, b) => fechaPeli(b).localeCompare(fechaPeli(a))).slice(0, 40);
    const fav = P.filter((p) => p.favorita).sort((a, b) => (b.nota || 0) - (a.nota || 0)).slice(0, 20);
    T.innerHTML = `${L.length ? `<section class="sc-sec"><h2>Lo último que ha visto</h2><div class="posters sc-rej">${L.map((p) => cartaAjena(p, u, haceTxt(fechaPeli(p)))).join("")}</div></section>` : `<div class="empty">Aún no ha apuntado ninguna película.</div>`}
      ${fav.length ? `<section class="sc-sec"><h2>Sus favoritas</h2><div class="ia-tira">${fav.map((p) => cartaAjena(p, u)).join("")}</div></section>` : ""}
      ${(pf.pendientes || []).length ? `<section class="sc-sec"><h2>Quiere ver <small>${pf.pendientes.length}</small></h2><div class="ia-tira">${pf.pendientes.slice(0, 30).map((w) => { const p = { ...w, ids: w.ids || {} }, mia = vistaYa(p);
        return `<a class="ia-c" href="${mia ? `#/coleccion?ficha=${mia.id}` : fichaDe(p)}"><span class="ia-c-cartel">${posterHTML(p)}${mia ? `<span class="sc-tuya">tú ${fmt1(mia.nota)}</span>` : ""}</span><span class="ia-c-t">${esc(p.titulo)}</span><span class="ia-c-s">${p.anio || ""}</span></a>`; }).join("")}</div></section>` : ""}`;
  } else if (tab === "coleccion") pintarColeccionAjena(T, P, u);
  else if (tab === "gustos") T.innerHTML = gustosHTML(P, nombre, soyYo);
  else if (tab === "paravos") pintarParaVosotros(T, pf, rel, vivo);
  else if (tab === "anio") pintarAnios(T, P, nombre);
  else if (tab === "listas") pintarListasAjenas(T, pf);
};
function pintarColeccionAjena(T, P, u) {
  const st = S.pf, pinta = () => {
    const q = norm(st.q);
    let L = P.filter((p) => !q || norm(`${p.titulo} ${p.tituloOriginal || ""} ${p.director || ""}`).includes(q));
    const o = { nota: (a, b) => (b.nota ?? -1) - (a.nota ?? -1), fecha: (a, b) => fechaPeli(b).localeCompare(fechaPeli(a)), anio: (a, b) => (b.anio || 0) - (a.anio || 0), titulo: (a, b) => a.titulo.localeCompare(b.titulo, "es"),
      distintas: (a, b) => difNota(b) - difNota(a) }[st.orden] || (() => 0);
    if (st.orden === "distintas") L = L.filter((p) => p.nota != null && vistaYa(p) && vistaYa(p).nota != null);
    L.sort(o);
    $("#pfRej").innerHTML = L.length ? L.slice(0, st.lim).map((p) => cartaAjena(p, u)).join("") + (L.length > st.lim ? `<button class="btn sc-mas" id="pfMas">Ver ${fmtInt(L.length - st.lim)} más</button>` : "") : `<div class="empty">Nada con «${esc(st.q)}».</div>`;
    const m = $("#pfMas"); if (m) m.onclick = () => { st.lim += 240; pinta(); };
  };
  const difNota = (p) => Math.abs(p.nota - vistaYa(p).nota);
  T.innerHTML = `<div class="pf-barra"><label class="sc-busca">${icon("search")}<input class="input" id="pfQ" placeholder="Busca en su colección…" value="${esc(st.q)}"></label>
    <select class="select" id="pfOrden">${[["nota", "Su nota"], ["fecha", "Las últimas"], ["anio", "Año"], ["titulo", "Título"], ["distintas", "Donde más discrepáis"]].map(([k, l]) => `<option value="${k}" ${st.orden === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
    <div class="posters sc-rej" id="pfRej"></div>`;
  $("#pfQ").oninput = (e) => { clearTimeout(e.target.t); e.target.t = setTimeout(() => { st.q = e.target.value; st.lim = 120; pinta(); }, 200); };
  $("#pfOrden").onchange = (e) => { st.orden = e.target.value; pinta(); };
  pinta();
}
// gustos: géneros, directores, países y décadas que más le gustan (con 2+ películas), y en qué os parecéis
function gustosDe(P) {
  const N = P.filter((p) => p.nota != null), med = N.length ? mean(N.map((p) => p.nota)) : 0;
  const por = (fn, min) => { const m = new Map(); for (const p of N) for (const k of [].concat(fn(p) || [])) if (k) m.set(k, [...(m.get(k) || []), p.nota]);
    return [...m].filter(([, n]) => n.length >= min).map(([k, n]) => ({ k, n: n.length, m: mean(n), d: mean(n) - med })).sort((a, b) => b.m - a.m || b.n - a.n); };
  return { med, n: N.length, generos: por((p) => p.generos, 3), directores: por((p) => splitDir(p.director), 2), paises: por((p) => p.pais, 3), decadas: por((p) => (p.anio ? Math.floor(p.anio / 10) * 10 + "s" : null), 3) };
}
function gustosHTML(P, nombre, soyYo) {
  const G = gustosDe(P), M = soyYo ? null : gustosDe(S.db.peliculas);
  if (G.n < 5) return `<div class="empty">Aún tiene pocas notas para saber sus gustos.</div>`;
  const tabla = (t, L, mios) => !L.length ? "" : `<section class="pf-g"><h3>${t}</h3>${L.slice(0, 8).map((x) => { const y = mios && mios.find((z) => z.k === x.k);
    return `<div class="pf-gf"><span>${esc(x.k)}</span><i style="--w:${Math.max(4, Math.min(100, (x.m - 4) * 16.6))}%;--c:${scoreColor(x.m)}"></i><b>${fmt1(x.m)}</b><small>${x.n}${y ? ` · tú ${fmt1(y.m)}` : ""}</small></div>`; }).join("")}</section>`;
  const comun = M ? G.generos.slice(0, 6).filter((x) => M.generos.slice(0, 6).some((y) => y.k === x.k)).map((x) => x.k) : [];
  return `<p class="pf-gintro">${esc(nombre)} pone de media un <b>${fmt1(G.med)}</b> en ${fmtInt(G.n)} películas${M && M.n ? ` (tú, ${fmt1(M.med)})` : ""}.${comun.length ? ` Os gusta a los dos: <b>${comun.map(esc).join(", ")}</b>.` : ""}</p>
    <div class="pf-gs">${tabla("Géneros", G.generos, M && M.generos)}${tabla("Directores", G.directores, M && M.directores)}${tabla("Países", G.paises, M && M.paises)}${tabla("Décadas", G.decadas, M && M.decadas)}</div>`;
}
// Para vosotros: lo que le encantó y a ti te encaja, lo tuyo que le encajaría y para ver juntos
function pintarParaVosotros(T, pf, rel, vivo) {
  const P = pf.peliculas || [], u = pf.usuario, nombre = pf.nombre || u, amigos = rel && rel.amigos;
  if (!S.db.peliculas.length) { T.innerHTML = `<div class="empty">Apunta tus películas con nota y Filora os comparará.</div>`; return; }
  T.innerHTML = `<div class="dim cargando-mini">Comparando vuestras películas…</div>`;
  setTimeout(() => {
    if (!vivo()) return;
    const idxSuyo = indicePelis(P);
    const suyas = P.filter((p) => p.nota != null && p.nota >= 7.5 && !vistaYa(p)).map((p) => ({ ...p, m: conPct({ ...p, ids: p.ids || {} }).m })).filter((p) => p.m)
      .sort((a, b) => b.m.pct + b.nota * 3 - (a.m.pct + a.nota * 3)).slice(0, 18);
    const mias = S.db.peliculas.filter((p) => p.nota != null && p.nota >= 7.5 && !enIndice(idxSuyo, p));
    const pred = P.filter((p) => p.nota != null).length >= 10 ? conColeccion(P.filter((p) => p.nota != null), () => mias.map((p) => { try { return predict(p); } catch (e) { return null; } })) : null;
    const paraEl = pred ? mias.map((p, i) => ({ p, m: pred[i] })).filter((x) => x.m).sort((a, b) => b.m.pct - a.m.pct).slice(0, 18) : [];
    let juntos = [];
    try { if (S.cat && S.cat.length && P.filter((p) => p.nota != null).length >= 10) juntos = recsJuntos({ nombre, P: P.filter((p) => p.nota != null) }); } catch (e) { /* sin catálogo */ }
    T.innerHTML = `
      <section class="sc-sec"><h2>Le encantaron y te encajan</h2>${suyas.length ? `<div class="ia-tira">${suyas.map((p) => `<a class="ia-c sc-c" href="${fichaDe(p)}"><span class="ia-c-cartel">${posterHTML(p)}${matchTag(p.m.pct, p.m.critica)}</span>
        <span class="ia-c-t">${esc(p.titulo)}</span><span class="ia-c-s">A ${esc(nombre)} le ${p.nota >= 9 ? "encantó" : "gustó"} (${fmt1(p.nota)}) y a ti te encaja un ${p.m.pct} %</span></a>`).join("")}</div>` : `<p class="dim">Ya has visto todas las que más le gustaron.</p>`}</section>
      <section class="sc-sec"><h2>De las tuyas, le gustarían</h2>${paraEl.length ? `<div class="ia-tira">${paraEl.map(({ p, m }) => `<div class="ia-c sc-c"><a class="ia-c-cartel" href="#/coleccion?ficha=${p.id}">${posterHTML(p)}<span class="match nivel-${m.nivel.cls}">${m.pct}%</span></a>
        <span class="ia-c-t">${esc(p.titulo)}</span><span class="ia-c-s">Le encaja un ${m.pct} % · tú le diste un ${fmt1(p.nota)}</span>${amigos ? `<button class="btn btn-sm sc-recb" data-compartir="${esc(JSON.stringify(itemDe(p)))}">${icon("users")}Recomiéndasela</button>` : ""}</div>`).join("")}</div>${!amigos ? `<p class="dim">Para recomendársela tenéis que ser amigos (os seguís los dos).</p>` : ""}` : `<p class="dim">${pred ? "Ya ha visto todas las que más te gustaron." : "Necesita al menos 10 notas para calcular qué le gustaría."}</p>`}</section>
      ${juntos.length ? `<section class="sc-sec"><h2>Para ver juntos</h2><div class="rms">${juntos.map((r) => cartaJuntos(r, nombre)).join("")}</div><p class="dim" style="font-size:12.5px">Ninguno de los dos la ha visto; primero las que más gustan al que menos le va a gustar.</p></section>` : ""}`;
  }, 20);
}
function pintarAnios(T, P, nombre) {
  const anios = [...new Set([...P, ...S.db.peliculas].map((p) => (fechaPeli(p) || "").slice(0, 4)).filter(Boolean))].sort().reverse();
  const st = S.pf, y = anios.includes(st.anio) ? st.anio : anios[0];
  if (!y) { T.innerHTML = `<div class="empty">Aún no hay fechas para comparar.</div>`; return; }
  const a = resumenAnio(S.db.peliculas, y), b = resumenAnio(P, y), comunes = coincidencia(a.L, b.L);
  const col = (r, quien, u) => `<div class="pf-an-c"><h3>${quien}</h3><div class="pf-an-n"><span><b>${fmtInt(r.n)}</b>películas</span><span><b>${fmtInt(r.horas)}</b>horas</span><span><b>${r.media != null ? fmt1(r.media) : "–"}</b>media</span></div>
    ${r.mejor ? `<p>La que más: <b>${esc(r.mejor.titulo)}</b> (${fmt1(r.mejor.nota)})</p>` : ""}${r.directores[0] && r.directores[0][1].length > 1 ? `<p>Su director: <b>${esc(r.directores[0][0])}</b> (${r.directores[0][1].length})</p>` : ""}${r.generos[0] ? `<p>Su género: <b>${esc(r.generos[0][0])}</b></p>` : ""}
    <div class="pf-an-top">${r.top.map((p, i) => `<span class="pf-an-p"><span class="c">${posterHTML(p)}</span><i>${i + 1}</i></span>`).join("")}</div></div>`;
  const gana = a.n === b.n ? "Empate en número de películas" : `${a.n > b.n ? "Tú" : esc(nombre)} ${a.n > b.n ? "has" : "ha"} visto ${Math.abs(a.n - b.n)} más`;
  T.innerHTML = `<div class="pf-barra"><div class="seg">${anios.slice(0, 6).map((x) => `<button type="button" class="${x === y ? "on" : ""}" data-pfan="${x}">${x}</button>`).join("")}</div></div>
    <p class="pf-gintro">${gana}${comunes.n ? ` · habéis visto ${comunes.n} las mismas ese año${comunes.n >= 3 ? `, y coincidís en el ${comunes.pct} %` : ""}` : ""}.</p>
    <div class="pf-an">${col(a, "Tú")}${col(b, esc(nombre))}</div>`;
  $$("[data-pfan]", T).forEach((x) => (x.onclick = () => { st.anio = x.dataset.pfan; pintarAnios(T, P, nombre); }));
}
// listas: las públicas y las que te ha compartido (en esas puedes añadir y quitar)
function pintarListasAjenas(T, pf) {
  const L = pf.listas || [], ses = socSes();
  if (!L.length) { T.innerHTML = `<div class="empty">No tiene listas públicas.</div>`; return; }
  const abierta = L.find((l) => l.id === S.pf.lista) || null;
  if (abierta) {
    const colab = ses && (abierta.colab || []).includes(ses.usuario);
    const P = abierta.items.map(peliDeItem);
    T.innerHTML = `<div class="pf-barra"><button class="btn btn-sm" id="pfLv">${icon("chevleft")}Sus listas</button></div><h2 class="h2">${esc(abierta.nombre)}</h2>${abierta.desc ? `<p class="muted">${esc(abierta.desc)}</p>` : ""}
      ${colab ? `<p class="sc-aviso-s">${icon("users")}Compartida contigo: añade películas desde el botón de lista ${icon("listadd")} de cualquier ficha, o quítalas aquí.</p>` : ""}
      <div class="posters sc-rej">${P.map((p, i) => { const mia = vistaYa(p), it = abierta.items[i];
        return `<div class="ia-c sc-c"><a class="ia-c-cartel" href="${mia ? `#/coleccion?ficha=${mia.id}` : fichaDe(p)}">${posterHTML(p)}${mia ? `<span class="sc-tuya">tú ${fmt1(mia.nota)}</span>` : ""}</a><span class="ia-c-t">${esc(p.titulo)}</span>
          <span class="ia-c-s">${p.anio || ""}${it.por ? ` · la añadió ${esc(it.por)}` : ""}</span>${colab ? `<button class="icon-btn sc-quita" data-lsqt="${i}" title="Quitar de la lista">${icon("x")}</button>` : ""}</div>`; }).join("")}</div>
      ${colab ? `<button class="btn btn-sm btn-ghost" id="pfSalir">Dejar de colaborar en esta lista</button>` : ""}`;
    $("#pfLv", T).onclick = () => { S.pf.lista = null; pintarListasAjenas(T, pf); };
    T.onclick = async (ev) => {
      const b = ev.target.closest("[data-lsqt]"); if (!b) return;
      try { const r = await sapi(`lista/${pf.usuario}/${abierta.id}`, { method: "POST", body: { accion: "quitar", item: abierta.items[+b.dataset.lsqt] } }); Object.assign(abierta, r); pintarListasAjenas(T, pf); toast("Quitada de la lista", "x"); } catch (e) { toast(e.message, "x"); }
    };
    const s = $("#pfSalir", T);
    if (s) s.onclick = async () => { try { await sapi(`lista/${pf.usuario}/${abierta.id}`, { method: "POST", body: { accion: "salir" } }); olvidarRed(); SOC.perfiles.delete(pf.usuario); S.pf.lista = null; render(); } catch (e) { toast(e.message, "x"); } };
    return;
  }
  T.onclick = null;
  T.innerHTML = `<div class="pf-listas">${L.map((l) => { const P = l.items.slice(0, 4).map(peliDeItem), vistas = l.items.filter((x) => vistaYa(peliDeItem(x))).length;
    return `<button class="pf-lista" data-pfl="${esc(l.id)}"><span class="pf-lista-c">${P.map((p) => `<span>${posterHTML(p)}</span>`).join("")}</span><b>${esc(l.nombre)}</b>
      <small>${l.items.length} películas${vistas ? ` · has visto ${vistas}` : ""}${ses && (l.colab || []).includes(ses.usuario) ? " · compartida contigo" : ""}</small></button>`; }).join("")}</div>`;
  $$("[data-pfl]", T).forEach((b) => (b.onclick = () => { S.pf.lista = b.dataset.pfl; pintarListasAjenas(T, pf); }));
}

// ---------------------------------------------------------------- listas: compartir las tuyas y las compartidas contigo
// (las usa listas.js: botón «Compartir con amigos» en tus listas y sección en «Añadir a una lista»)
async function compartirLista(l) {
  if (!socSes()) return toast(STATIC ? "Entra con tu cuenta para compartir listas" : "Conecta tu cuenta de la web en Amigos", "x");
  let s; try { s = await miRed(true); } catch (e) { return toast(e.message, "x"); }
  const A = s.amigos || [], con = new Set(l.colab || []);
  modal(`<div class="sheet-body"><div class="h2">Compartir «${esc(l.nombre)}»</div>
    <p class="muted">Tus amigos podrán añadir y quitar películas. ${A.length ? "" : "Aún no tienes amigos (os seguís los dos)."}</p>
    <div class="sc-rec-l">${A.map((u) => `<label class="sc-rec-a"><input type="checkbox" value="${esc(u)}" ${con.has(u) ? "checked" : ""}>${avatar(u)}${esc(u)}</label>`).join("")}</div>
    <label class="sc-check"><input type="checkbox" id="lsPriv" ${l.privada ? "checked" : ""}>Lista privada: no sale en tu perfil (solo la ven los amigos con los que la compartes)</label>
    <div style="display:flex;gap:8px;margin-top:14px"><button class="btn btn-primary" id="lsCompOk">${icon("check")}Guardar</button><button class="btn" id="lsCompEnl">${icon("share")}Enviar enlace</button></div></div>`, "sheet-sm");
  $("#lsCompEnl").onclick = async () => {
    const url = `${webPublica()}/#/perfil?u=${encodeURIComponent(socSes().usuario)}&tab=listas`;
    try { await navigator.clipboard.writeText(`Mi lista «${l.nombre}» en Filora: ${url}`); toast("Enlace copiado"); } catch (e) { toast(url); }
  };
  $("#lsCompOk").onclick = async () => {
    const elegidos = [...$$(".sc-rec-l input:checked")].map((x) => x.value), priv = $("#lsPriv").checked;
    $("#lsCompOk").disabled = true;
    try {
      if (priv !== !!l.privada) cambiarLista(l.id, (x) => { if (priv) x.privada = true; else delete x.privada; });
      if (elegidos.join() !== [...con].join()) {
        await sapi("lista-compartir", { method: "POST", body: { id: l.id, con: elegidos } });
        const L = misListas().map((x) => (x.id === l.id ? { ...x, ...(elegidos.length ? { colab: elegidos } : {}) } : x));
        if (!elegidos.length) delete L.find((x) => x.id === l.id).colab;
        if (S.db.preferencias) S.db.preferencias.listas = L; // ya está guardado en la web
      }
      closeModal(); toast(elegidos.length ? `Compartida con ${elegidos.join(", ")}` : "Guardado", "check"); refrescarListas();
    } catch (e) { toast(e.status === 404 ? "Esa lista aún no está en la web: espera a que se sincronice y vuelve a probar" : e.message, "x"); $("#lsCompOk").disabled = false; }
  };
}
// listas de amigos compartidas contigo, con sus películas (para «Añadir a una lista»)
async function listasCompartidas() {
  if (!socSes()) return [];
  const s = await miRed().catch(() => null);
  if (!s || !(s.listasCon || []).length) return [];
  const out = [];
  for (const x of s.listasCon) {
    const pf = await perfilDe(x.de).catch(() => null), l = pf && (pf.listas || []).find((y) => y.id === x.id);
    if (l) out.push({ ...l, de: x.de });
  }
  return out;
}
async function cambiarListaCompartida(l, it, dentro) {
  const r = await sapi(`lista/${encodeURIComponent(l.de)}/${encodeURIComponent(l.id)}`, { method: "POST", body: { accion: dentro ? "quitar" : "add", item: it } });
  l.items = r.items; SOC.perfiles.delete(l.de);
  return r;
}

// ---------------------------------------------------------------- Inicio: lo que te recomiendan y lo último de tus amigos
async function pintarAmigosInicio(box, vivo) {
  if (!box || !socSes()) return;
  try {
    const s = await miRed(), buzon = (s.buzon || []).slice(0, 12);
    const P = await perfilesSeguidos(20);
    if (!vivo() || !box.isConnected) return;
    const act = P.flatMap((pf) => (pf.peliculas || []).filter((p) => fechaPeli(p) >= addDays(todayISO(), -30)).map((p) => ({ p, pf }))).sort((a, b) => fechaPeli(b.p).localeCompare(fechaPeli(a.p))).slice(0, 14);
    if (!buzon.length && !act.length) return;
    box.hidden = false;
    box.innerHTML = `${sectionHead(buzon.length ? "Te recomiendan tus amigos" : "Lo último de tus amigos", "#/amigos", "Amigos")}<div class="ia-tira">${buzon.map(cartaBuzon).join("")}
      ${act.map(({ p, pf }) => cartaAjena(p, pf.usuario, `<b>${esc(pf.nombre || pf.usuario)}</b> · ${haceTxt(fechaPeli(p))}`)).join("")}</div>`;
    box.onclick = async (ev) => {
      const b = ev.target.closest("[data-bzpend],[data-bzquita]"); if (!b) return;
      const r = s.buzon.find((x) => x.id === (b.dataset.bzpend || b.dataset.bzquita)); if (!r) return;
      b.disabled = true;
      try { if (b.dataset.bzpend) await addPending({ ...r.peli, ids: r.peli.ids || {} }, `Te la recomendó ${r.de}`); await sapi(`buzon/${r.id}`, { method: "DELETE" }); olvidarRed(); b.closest(".sc-bz").remove(); } catch (e) { toast(e.message, "x"); b.disabled = false; }
    };
  } catch (e) { /* sin conexión con la web */ }
}

// ---------------------------------------------------------------- Ver con alguien: tus amigos sin códigos
async function pintarAmigosJuntos(box, u) {
  if (!box || !socSes()) { if (box) box.innerHTML = STATIC && ro() ? "" : `<p class="dim">${STATIC ? "" : `<a href="#/amigos">Conecta tu cuenta de la web</a> para elegir a tus amigos sin códigos.`}</p>`; return; }
  try {
    const s = await miRed(), L = [...new Set([...(s.amigos || []), ...Object.keys(s.siguiendo || {})])];
    if (!box.isConnected) return;
    box.innerHTML = L.length ? `<div class="jt-amg"><small>Con tus amigos</small><div class="chips">${L.map((x) => `<a class="chip ${x === u ? "on" : ""}" href="#/juntos?u=${encodeURIComponent(x)}">${avatar(x)}${esc(x)}</a>`).join("")}</div></div>` : `<p class="dim">Cuando sigas a alguien en <a href="#/amigos">Amigos</a> podrás elegirle aquí sin códigos.</p>`;
  } catch (e) { box.innerHTML = ""; }
}
async function juntosConAmigo(u, box) {
  try {
    const pf = await perfilDe(u);
    if (!box.isConnected) return;
    if (pf.privado) { box.innerHTML = `<div class="empty"><div class="h2">${esc(u)} tiene la cuenta privada</div>Cuando te acepte podréis buscar películas juntos.</div>`; return; }
    const P = (pf.peliculas || []).filter((p) => p.nota != null), nombre = pf.nombre || u;
    if (P.length < 5) { box.innerHTML = `<div class="empty"><div class="h2">${esc(nombre)} tiene pocas notas</div>Con al menos 5 películas puntuadas os propongo algo.</div>`; return; }
    const L = recsJuntos({ nombre, P }), c = coincidencia(S.db.peliculas, P);
    box.innerHTML = L.length ? `${sectionHead(`Para ver con ${esc(nombre)}`)}<p class="dim">${coincTxt(c, u)}.</p><div class="rms">${L.map((r) => cartaJuntos(r, nombre)).join("")}</div>
      <p class="dim" style="font-size:12.5px;margin-top:14px">Primero las que más gustan al que menos le va a gustar: así ninguno de los dos se aburre.</p>`
      : `<div class="empty"><div class="h2">No encuentro ninguna que os encaje a los dos</div>Prueba con más notas en vuestras colecciones.</div>`;
  } catch (e) { box.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
}

// ---------------------------------------------------------------- #/restablecer?t= (el enlace del correo)
VIEWS.restablecer = (v, qs) => {
  const t = qs.get("t") || "";
  v.innerHTML = `<div class="sc-rest"><h1 class="h1">Cambiar la contraseña</h1>
    ${t ? `<p class="muted">Escribe el correo de tu cuenta y la contraseña nueva.</p>
    <form id="rsF" class="sc-entrar-f col"><input class="input" id="rsC" type="email" name="email" autocomplete="email" placeholder="Tu correo">
      <input class="input" id="rsU" name="username" autocomplete="username" hidden>
      <input class="input" id="rsP" type="password" name="new-password" autocomplete="new-password" placeholder="Contraseña nueva (mínimo 6)">
      <input class="input" id="rsP2" type="password" autocomplete="new-password" placeholder="Repítela">
      <button class="btn btn-primary">${icon("check")}Cambiar y entrar</button></form><p id="rsE" class="sc-err" role="alert"></p>`
    : `<p class="muted">Este enlace no es válido. Pide otro desde «Entrar» → «¿Has olvidado tu contraseña?».</p><button class="btn" data-login>Entrar</button>`}</div>`;
  const f = $("#rsF", v);
  if (!f) return;
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const e = (m) => ($("#rsE").textContent = m);
    if ($("#rsP").value.length < 6) return e("La contraseña debe tener al menos 6 caracteres.");
    if ($("#rsP").value !== $("#rsP2").value) return e("Las contraseñas no coinciden.");
    try {
      const r = await fetch(`${API}/api/restablecer`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: t, correo: $("#rsC").value.trim(), clave: $("#rsP").value }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return e(j.error || "No se ha podido cambiar.");
      $("#rsU").value = j.usuario; // para que el navegador guarde la contraseña nueva con su usuario
      setSes({ usuario: j.usuario, token: j.token }); document.documentElement.classList.toggle("ro", ro());
      toast("Contraseña cambiada. Ya has entrado", "check");
      await refreshDB(); location.hash = "#/inicio";
    } catch (er) { e("No se ha podido conectar."); }
  };
};
