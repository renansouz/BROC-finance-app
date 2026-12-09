// Resend over plain fetch. Only on with RESEND_API_KEY and MAIL_FROM.
// fetch is injectable so tests never hit the network.
export type MailConfig = { apiKey: string; from: string };

export async function sendMail(
  config: MailConfig,
  msg: { to: string; subject: string; text: string },
  fetcher: typeof fetch = fetch,
): Promise<void> {
  const res = await fetcher("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${config.apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from: config.from,
      to: [msg.to],
      subject: msg.subject,
      text: msg.text,
    }),
  });
  // Status only, never the body or the key.
  if (!res.ok) throw new Error(`envio de e-mail recusado (${res.status})`);
}

export function resetEmail(url: string) {
  return {
    subject: "BROC.: crie uma senha nova / create a new password",
    text: [
      "Você pediu para criar uma senha nova no BROC. Abra o link (vale por 1 hora):",
      url,
      "Se não foi você, ignore este e-mail: nada muda na sua conta.",
      "",
      "You asked to create a new password on BROC. Open the link (valid for 1 hour):",
      url,
      "If this was not you, ignore this email: nothing changes on your account.",
    ].join("\n"),
  };
}
