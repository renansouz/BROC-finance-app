export type Mail = { to: string; subject: string; html: string; text: string };
export type Mailer = (mail: Mail) => Promise<void>;

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

// Envio pelo Resend, direto na API (sem pacote novo). O erro devolvido é curto e
// fixo: nunca carrega a chave, o endereço nem o corpo da resposta (LGPD, S-62).
export function createResendMailer(config: {
  apiKey: string;
  from: string;
  fetch?: FetchLike;
}): Mailer {
  const doFetch: FetchLike = config.fetch ?? ((u, i) => fetch(u, i));
  return async (mail) => {
    let res: Response;
    try {
      res = await doFetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          authorization: `Bearer ${config.apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          from: config.from,
          to: [mail.to],
          subject: mail.subject,
          html: mail.html,
          text: mail.text,
        }),
      });
    } catch {
      throw new Error("resend_network");
    }
    if (!res.ok) throw new Error(`resend_http_${res.status}`);
  };
}
