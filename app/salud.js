// Estado de Filora (dic-2026): cada web de la que depende la app, si funciona y desde cuándo falla.
// Lo comprueba el PC (tools/salud.py, GET/POST /api/salud): en la actualización diaria, al arrancar si hace
// más de 12 horas y con «Comprobar ahora». Aquí: el panel de Ajustes y un aviso al abrir si algo lleva días roto.

const SALUD_ORDEN = { fallo: 0, aviso: 1, nuevo: 2, ok: 3, off: 4 };
const SALUD_TXT = { ok: "Funciona", aviso: "Atención", fallo: "No funciona", off: "Sin configurar", nuevo: "Sin comprobar" };

// qué puedes hacer tú según lo que falla
function saludConsejo(f) {
  const t = `${f.detalle || ""} ${f.error || ""}`;
  if (f.estado === "ok" || f.estado === "off") return "";
  if (f.id === "excel") return "Cierra Filora.xlsx en Excel: se regenera solo al guardar el siguiente cambio.";
  if (f.id === "github" && /clave/.test(t)) return "Crea otra clave de GitHub (Contents y Actions, lectura y escritura) y guárdala abajo, en «Sincronizar sin Vercel».";
  if (f.id === "actualizacion") return "Deja Filora abierta un rato o ejecuta tools/actualizar.py; si no pasa nunca, la tarea programada no se creó.";
  if (f.id === "cartelera") return f.relanzado ? `El PC ya pidió al robot que la renueve ${haceRato(f.relanzado.t)}${f.relanzado.ok ? "" : " (sin permiso: la clave de GitHub necesita Actions de escritura)"}.` : "Se renueva en GitHub cada 3 horas; con tu clave de GitHub guardada, el PC lo relanza solo si se retrasa.";
  if (/429/.test(t)) return "La web nos frena por hacer muchas consultas: se arregla solo en unas horas.";
  if (/Sin conexión/.test(t)) return "Comprueba la conexión a internet del PC.";
  if (/ha cambiado|formato/.test(t)) return "La web ha cambiado su página y Filora ya no sabe leerla. Copia el informe y pásaselo a Claude para ajustarlo.";
  if (/403/.test(t)) return "La web rechaza las consultas. Suele ser temporal; si sigue más de 3 días, copia el informe y pásaselo a Claude.";
  if (/402/.test(t)) return "La cuenta de Vercel está desactivada: el PC y GitHub siguen funcionando sin ella.";
  return (f.seguidos || 0) >= 3 ? "Lleva varias comprobaciones fallando: copia el informe y pásaselo a Claude." : "Puede ser algo pasajero: vuelve a comprobarlo más tarde.";
}

function saludDesde(f) {
  if (!f.desde || !["fallo", "aviso"].includes(f.estado)) return "";
  const d = Math.floor((Date.now() - Date.parse(f.desde)) / 86400000);
  return d >= 1 ? `desde hace ${d} ${d === 1 ? "día" : "días"}` : `desde ${haceRato(f.desde)}`;
}

function saludFila(f) {
  const p = f.pasivo, hoy = p ? `Hoy: ${p.ok} ${p.ok === 1 ? "lectura buena" : "lecturas buenas"}${p.vacio + p.error ? ` · ${p.vacio + p.error} fallidas` : ""}` : "";
  const hist = (f.hist || []).slice(-20), consejo = saludConsejo(f), desde = saludDesde(f);
  return `<li class="sl-f sl-${f.estado}">
    <span class="sl-luz" title="${SALUD_TXT[f.estado] || f.estado}"></span>
    <div class="sl-n"><b>${esc(f.nombre)}</b><small>${esc(f.uso)}</small></div>
    <div class="sl-d"><span class="sl-est">${SALUD_TXT[f.estado] || ""}${desde ? ` · ${desde}` : ""}</span>
      <span>${esc(f.detalle || "")}${f.error ? ` · <i>${esc(f.error)}</i>` : ""}</span>${hoy ? `<small>${esc(hoy)}</small>` : ""}${consejo ? `<em>${esc(consejo)}</em>` : ""}</div>
    <span class="sl-hist" title="Últimas comprobaciones, de la más antigua a la más reciente">${hist.map(([t, e]) => `<i class="sl-${e}" title="${esc(t.replace("T", " "))} · ${SALUD_TXT[e] || e}"></i>`).join("")}</span></li>`;
}

function saludHTML(r) {
  if (!r) return `<p class="muted">Cargando…</p>`;
  const F = [...(r.fuentes || [])].sort((a, b) => (SALUD_ORDEN[a.estado] ?? 9) - (SALUD_ORDEN[b.estado] ?? 9));
  const mal = F.filter((f) => f.estado === "fallo"), av = F.filter((f) => f.estado === "aviso");
  const frase = !r.comprobado ? "Aún no se ha comprobado nada."
    : mal.length ? `${mal.length === 1 ? "Hay 1 cosa que no funciona" : `Hay ${mal.length} cosas que no funcionan`}${av.length ? ` y ${av.length} con aviso` : ""}.`
    : av.length ? `Todo responde, con ${av.length} ${av.length === 1 ? "aviso" : "avisos"}.` : "Todo funciona.";
  return `<p class="sl-frase ${mal.length ? "mal" : av.length ? "av" : "bien"}">${frase}${r.comprobado ? ` <span class="dim">Comprobado ${haceRato(r.comprobado)}${r.version ? ` · versión ${esc(r.version)}` : ""}</span>` : ""}</p>
    ${r.arrancada !== undefined && r.arrancada !== r.version ? `<p class="sl-frase mal">Filora está funcionando con una versión anterior${r.arrancada ? ` (${esc(r.arrancada)})` : ""}. Cierra todas las ventanas de Filora y vuelve a abrir Iniciar.bat: hasta entonces los arreglos nuevos no cuentan.</p>` : ""}
    <div class="acts"><button class="btn btn-primary" id="slYa">${icon("refresh")}Comprobar ahora</button><button class="btn" id="slCopia">${icon("list")}Copiar informe</button></div>
    ${mal.length + av.length ? `<ul class="sl-lista">${[...mal, ...av].map(saludFila).join("")}</ul>` : ""}
    <details class="sl-resto"><summary>${mal.length + av.length ? `Las otras ${F.length - mal.length - av.length}` : `Ver las ${F.length}`}: cada web y para qué la usa Filora</summary><ul class="sl-lista">${F.filter((f) => !["fallo", "aviso"].includes(f.estado)).map(saludFila).join("")}</ul></details>
    <p class="dim sl-pie">Cada web se prueba con la misma película (Parásitos, 2019): no basta con que responda, tiene que poder leerse su nota o su dato. Se comprueba en la actualización diaria del PC y al arrancar si hace más de 12 horas.</p>`;
}

async function pintarSalud(box, forzar) {
  if (!box) return;
  let r;
  try { r = await api("salud", forzar ? { method: "POST", body: {} } : {}); } catch (e) { box.innerHTML = `<p class="muted">No se ha podido leer el estado: ${esc(e.message)}</p>`; return; }
  if (!box.isConnected) return;
  S.salud = r;
  box.innerHTML = saludHTML(r);
  $("#slYa", box).onclick = async (ev) => {
    const b = ev.currentTarget; b.disabled = true; b.innerHTML = `${icon("refresh")}Comprobando todas las webs… (hasta 40 s)`;
    await pintarSalud(box, true);
    toast(S.salud && S.salud.problemas ? `${S.salud.problemas} sin funcionar` : "Comprobado: todo responde", S.salud && S.salud.problemas ? "x" : "check");
  };
  $("#slCopia", box).onclick = async () => {
    try { await navigator.clipboard.writeText(r.informe || ""); toast("Informe copiado: pégalo donde quieras", "check"); } catch (e) { toast("No se ha podido copiar", "x"); }
  };
}

// al abrir la app en el PC: si algo lleva al menos 2 comprobaciones sin funcionar, un aviso al día
async function avisoSalud() {
  if (STATIC) return;
  let r;
  try { r = await api("salud"); } catch (e) { return; }
  S.salud = r;
  const mal = (r.fuentes || []).filter((f) => f.estado === "fallo" && (f.seguidos || 0) >= 2);
  marcarSalud(mal.length);
  if (!mal.length) return;
  const hoy = todayISO();
  try { if (localStorage.getItem("filora.salud.aviso") === hoy) return; localStorage.setItem("filora.salud.aviso", hoy); } catch (e) { /* nada */ }
  const d = saludDesde(mal[0]);
  toast(mal.length === 1 ? `${mal[0].nombre} no funciona${d ? ` ${d}` : ""} · toca para ver qué pasa` : `${mal.length} webs no funcionan (${mal.map((f) => f.nombre.split(" ·")[0]).join(", ")}) · toca para verlo`, "x", "#/ajustes");
}

// punto en el enlace de Ajustes mientras haya algo roto
function marcarSalud(n) {
  $$('a[href="#/ajustes"]').forEach((a) => { a.classList.toggle("sl-marca", n > 0); a.title = n ? `${n} sin funcionar: mira «Estado de Filora»` : ""; });
}
