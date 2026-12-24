// Filora · En el móvil: pantalla completa como una app, barra de abajo sin repetir y cómo instalarla. Comparte el ámbito global con app.js.
const esMovil = () => matchMedia("(max-width: 760px)").matches;
// abierta desde su icono (instalada): sin las barras del navegador
const comoApp = () => ["standalone", "fullscreen", "window-controls-overlay"].some((m) => matchMedia(`(display-mode: ${m})`).matches) || navigator.standalone === true;
const esIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const INST = { aviso: null }; // el permiso para instalar que da Chrome en Android

function marcarApp() { document.documentElement.classList.toggle("como-app", comoApp()); pintarInstalar(); }
// instalar solo tiene sentido en la web (https), con el móvil y sin haberla instalado ya
const sePuedeInstalar = () => location.protocol === "https:" && esMovil() && !comoApp();
const instalarOculto = () => { try { return +localStorage.getItem("filora.instalar") > Date.now(); } catch (e) { return false; } };

function pintarInstalar() {
  const el = $("#instalar"); if (!el) return;
  const ver = sePuedeInstalar() && !instalarOculto() && location.hash.replace(/^#\/?/, "").split("?")[0].match(/^(inicio)?$/);
  el.hidden = !ver;
  el.innerHTML = ver ? `<span class="inst-t"><b>Filora a pantalla completa</b>Ponla en tu móvil y se abre sin las barras del navegador</span>
    <button class="btn btn-primary" type="button" data-instalar>Instalar</button>
    <button class="icon-btn" type="button" data-instalar="no" aria-label="Ahora no">${icon("x")}</button>` : "";
}
async function instalar() {
  if (INST.aviso) {
    const a = INST.aviso; INST.aviso = null; // solo sirve una vez
    a.prompt();
    const r = await a.userChoice.catch(() => null);
    if (r && r.outcome === "accepted") closeModal();
    return;
  }
  const pasos = esIOS()
    ? ["Toca <b>Compartir</b> (el cuadrado con la flecha hacia arriba). Si no lo ves, está dentro del botón <b>···</b>.", "Baja y elige <b>Añadir a pantalla de inicio</b>.", "Si sale <b>Abrir como app web</b>, déjalo activado, y toca <b>Añadir</b>."]
    : ["Abre el menú del navegador (<b>⋮</b> o <b>☰</b>).", "Elige <b>Instalar aplicación</b> o <b>Añadir a pantalla de inicio</b>.", "Confirma con <b>Instalar</b>."];
  modal(`<div class="sheet-body"><h2 class="h2">Filora a pantalla completa</h2>
    <ol class="inst-pasos">${pasos.map((p) => `<li>${p}</li>`).join("")}</ol>
    <p class="dim">Después ábrela siempre desde su icono: desaparecen las barras del navegador.${esIOS() ? " La primera vez tendrás que volver a entrar en tu cuenta." : ""}</p></div>`, "narrow hoja");
}
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); INST.aviso = e; });
addEventListener("appinstalled", () => { INST.aviso = null; try { localStorage.setItem("filora.instalar", String(Date.now() + 365 * 864e5)); } catch (e) { /* */ } pintarInstalar(); });
matchMedia("(display-mode: standalone)").addEventListener?.("change", marcarApp);
addEventListener("hashchange", pintarInstalar);
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-instalar]");
  if (b && b.dataset.instalar === "no") { try { localStorage.setItem("filora.instalar", String(Date.now() + 60 * 864e5)); } catch (x) { /* */ } return pintarInstalar(); }
  if (b) return instalar();
  if (e.target.closest("[data-atras]")) history.back();
});

// En el navegador ya hay otra barra abajo: la de Filora se esconde al bajar y vuelve al subir. Instalada, siempre está.
(function barraQueSeEsconde() {
  let y0 = 0;
  addEventListener("scroll", () => {
    const y = Math.max(0, window.scrollY), t = $("#tabbar");
    if (!t || Math.abs(y - y0) < 8) return;
    const fin = y + innerHeight > document.documentElement.scrollHeight - 40;
    t.classList.toggle("escondida", !comoApp() && y > y0 && y > 140 && !fin);
    y0 = y;
  }, { passive: true });
  addEventListener("hashchange", () => { y0 = 0; $("#tabbar")?.classList.remove("escondida"); });
})();

// El gesto o botón «atrás» de Android cierra la ventana abierta en vez de salir de la página
const ATRAS = { w: null };
function atrasCierra(abierta) {
  if (!abierta) { const w = ATRAS.w; ATRAS.w = null; if (w) w.destroy(); return; }
  if (ATRAS.w || !("CloseWatcher" in window) || !esMovil()) return;
  try { ATRAS.w = new CloseWatcher(); ATRAS.w.onclose = () => { ATRAS.w = null; closeModal(); }; } catch (e) { ATRAS.w = null; }
}
marcarApp();
