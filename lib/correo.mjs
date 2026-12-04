// Correos de Filora (por ahora solo «cambiar la contraseña").
// Dos formas, según las variables de Vercel:
// - SMTP_USER + SMTP_PASS (y SMTP_HOST, por defecto smtp.gmail.com): un Gmail con «contraseña de aplicación»
//   envía a cualquiera, gratis (unos 500 al día).
// - RESEND_API_KEY + CORREO_DE: Resend (necesita un dominio propio verificado para escribir a otros).
export const correoActivo = () => !!((process.env.SMTP_USER && process.env.SMTP_PASS) || (process.env.RESEND_API_KEY && process.env.CORREO_DE));

export async function enviarCorreo({ a, asunto, texto, html }) {
  if (process.env.RESEND_API_KEY && process.env.CORREO_DE) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.CORREO_DE, to: [a], subject: asunto, text: texto, html }), signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) throw new Error(`Resend ${r.status}`);
    return true;
  }
  if (process.env.SMTP_USER && process.env.SMTP_PASS) {
    const { createTransport } = await import("nodemailer");
    const t = createTransport({ host: process.env.SMTP_HOST || "smtp.gmail.com", port: +(process.env.SMTP_PORT || 465), secure: (process.env.SMTP_PORT || "465") === "465",
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } });
    await t.sendMail({ from: process.env.CORREO_DE || `Filora <${process.env.SMTP_USER}>`, to: a, subject: asunto, text: texto, html });
    return true;
  }
  throw new Error("Correo sin configurar");
}

export function correoRestablecer(usuario, enlace) {
  const texto = `Hola, ${usuario}:\n\nHas pedido cambiar la contraseña de tu cuenta de Filora. Abre este enlace (vale durante una hora) y escribe tu correo y la contraseña nueva:\n\n${enlace}\n\nSi no lo has pedido tú, no hagas nada: tu contraseña sigue igual.\n\nFilora`;
  const html = `<div style="font-family:system-ui,sans-serif;max-width:520px;margin:auto;color:#1c1840">
<p style="font:800 22px system-ui;letter-spacing:.08em">FILORA</p>
<p>Hola, <b>${usuario}</b>:</p><p>Has pedido cambiar la contraseña de tu cuenta de Filora. El enlace vale durante una hora.</p>
<p><a href="${enlace}" style="display:inline-block;background:#ff6b4a;color:#fff;padding:12px 20px;text-decoration:none;font-weight:700">Cambiar la contraseña</a></p>
<p style="color:#666;font-size:13px">Si no lo has pedido tú, no hagas nada: tu contraseña sigue igual.</p></div>`;
  return { asunto: "Cambiar tu contraseña de Filora", texto, html };
}
