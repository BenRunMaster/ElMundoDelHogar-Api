import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Core } from '@strapi/strapi';

const logoId = 'logo@elmundodelhogar';

// Strapi generates the reset message itself. Attach the same inline logo to all
// messages that use our shared header, even when the site is only on localhost.
export function configureEmailLogo(app: Core.Strapi) {
  const service = app.plugin('email').service('email');
  const send = service.send.bind(service);
  const file = join(app.dirs.static.public, 'images', 'logo-horizontal-el-mundo-del-hogar-tipografia.png');
  service.send = async (options: { html?: string; attachments?: unknown[] }) => {
    if (!options.html?.includes('src="cid:' + logoId + '"')) return send(options);
    const logo = {
      filename: 'el-mundo-del-hogar.png',
      content: await readFile(file),
      contentType: 'image/png',
      contentDisposition: 'inline',
      cid: logoId,
    };
    return send({ ...options, attachments: [...(options.attachments ?? []), logo] });
  };
}

// Inline styles and presentation tables also work in mail readers without external CSS.
function escapeHtml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function frame(section: string, title: string, content: string, note: string) {
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title></head>
<body style="margin:0;padding:0;background:#eef3fb;font-family:Arial,Helvetica,sans-serif;color:#142744">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef3fb;table-layout:fixed">
<tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;table-layout:fixed;background:#ffffff;border-radius:18px;border:1px solid #dbe5f2">
<tr><td bgcolor="#1059de" style="padding:12px 6%;border-radius:17px 17px 0 0;color:#ffffff;font-size:16px">
<img src="cid:${logoId}" width="220" alt="El Mundo del Hogar · El que más barato vende" style="display:block;width:220px;max-width:100%;height:auto;border:0;color:#ffffff"></td></tr>
<tr><td style="padding:32px 6% 26px;overflow-wrap:anywhere;word-wrap:break-word">
<p style="margin:0 0 10px;color:#1059ce;font-size:12px;line-height:18px;letter-spacing:1.4px;font-weight:bold">${section}</p>
<h1 style="margin:0 0 16px;font-size:26px;line-height:32px;color:#101c35">${title}</h1>
${content}
</td></tr>
<tr><td style="padding:18px 6%;background:#f8faff;border-top:1px solid #e3ebf7;border-radius:0 0 17px 17px;color:#51637a;font-size:13px;line-height:20px">${note}</td></tr>
</table>
</td></tr></table></body></html>`;
}

const paragraph = 'margin:0;color:#3d506d;font-size:16px;line-height:25px';

export function accountEmail(kind: 'invite' | 'reset', url: string) {
  const invite = kind === 'invite';
  const title = invite ? 'Activá tu cuenta' : 'Restablecé tu contraseña';
  const intro = invite
    ? 'Te invitamos al panel de gestión de El Mundo del Hogar. Creá tu contraseña para empezar.'
    : 'Recibimos una solicitud para cambiar la contraseña de tu cuenta del panel de gestión.';
  const action = invite ? 'Crear mi contraseña' : 'Elegir nueva contraseña';
  const notice = invite ? 'El enlace vence en 24 horas y solo se puede usar una vez.' : 'Este enlace es personal. No lo compartás con nadie.';
  const note = invite ? 'Si no esperabas esta invitación, podés ignorar este correo.' : 'Si no solicitaste el cambio, ignorá este correo. Tu contraseña seguirá siendo la misma.';
  // The reset template is interpolated by Strapi using its configured URL and token.
  const href = invite ? escapeHtml(url) : url;
  return {
    subject: title + ' · El Mundo del Hogar',
    text: [intro, action, url, notice, note].join('\n\n'),
    html: frame('PANEL DE GESTIÓN', title, `
      <p style="${paragraph}">${intro}</p>
      <table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0 18px">
        <tr><td bgcolor="#1059de" style="border-radius:9px;mso-padding-alt:14px 22px">
          <a href="${href}" style="display:inline-block;padding:14px 22px;color:#ffffff;text-decoration:none;font-size:16px;line-height:20px;font-weight:bold">${action}</a>
        </td></tr>
      </table>
      <p style="margin:0 0 24px;color:#314967;font-size:14px;line-height:21px">${notice}</p>
      <p style="margin:0 0 6px;padding-top:18px;border-top:1px solid #e2ebf7;color:#52657d;font-size:13px;line-height:20px">Si el botón no funciona, copiá y pegá este enlace en tu navegador.</p>
      <a href="${href}" style="color:#1857bb;font-size:12px;line-height:18px;word-break:break-all;overflow-wrap:anywhere">${href}</a>`, note),
  };
}

export function contactEmail(name: string, email: string, message: string) {
  return frame('FORMULARIO DE CONTACTO', 'Nuevo mensaje del sitio web', `
    <p style="${paragraph}">${escapeHtml(name)}<br>
    <a style="color:#1059ce" href="mailto:${escapeHtml(encodeURIComponent(email))}">${escapeHtml(email)}</a></p>
    <div style="${paragraph};background:#f1f6fe;border-left:4px solid #1260f5;padding:16px;margin-top:20px">${escapeHtml(message).replace(/\r?\n/g, '<br>')}</div>`,
    'Para responder a esta consulta, usá la opción Responder de tu correo.');
}
