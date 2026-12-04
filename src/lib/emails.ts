import type { Mail } from "./mailer";

// Textos dos e-mails (português). Simples de propósito: um botão, o link por extenso
// e nenhuma imagem de rastreio. O nome vem do usuário e é escapado.
const esc = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

function layout(
  name: string,
  lead: string,
  action: string,
  url: string,
  foot: string,
) {
  const link = esc(url);
  return `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:0 auto;color:#072718">
<p>Oi, ${esc(name)}.</p>
<p>${lead}</p>
<p><a href="${link}" style="display:inline-block;background:#0a7a3a;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600">${action}</a></p>
<p style="font-size:14px;color:#555">${foot}</p>
</div>`;
}

type Input = { name: string; url: string };

export function resetPasswordEmail({ name, url }: Input): Omit<Mail, "to"> {
  const foot =
    "O link vale por 1 hora e só pode ser usado uma vez. Se não foi você, ignore este e-mail: sua senha continua a mesma.";
  return {
    subject: "Redefinir sua senha do BROC.",
    html: layout(
      name,
      "Recebemos um pedido para redefinir a sua senha.",
      "Escolher nova senha",
      url,
      foot,
    ),
    text: `Oi, ${name}.\n\nRecebemos um pedido para redefinir a sua senha. Abra o link:\n${url}\n\nO link vale por 1 hora e só pode ser usado uma vez. Se não foi você, ignore este e-mail: sua senha continua a mesma.\n`,
  };
}

export function verifyEmailEmail({ name, url }: Input): Omit<Mail, "to"> {
  const foot = "Se não foi você quem criou a conta, ignore este e-mail.";
  return {
    subject: "Confirme seu e-mail no BROC.",
    html: layout(
      name,
      "Falta só confirmar que este e-mail é seu.",
      "Confirmar e-mail",
      url,
      foot,
    ),
    text: `Oi, ${name}.\n\nFalta só confirmar que este e-mail é seu. Abra o link:\n${url}\n\n${foot}\n`,
  };
}
