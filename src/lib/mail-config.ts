// Configuração do e-mail transacional (G1-02). Sem RESEND_API_KEY o envio fica
// desligado: o app funciona, só sem "esqueci a senha" nem e-mail de confirmação.
// Antes de ter domínio próprio, o Resend só entrega para o e-mail da própria conta
// (remetente de teste); com domínio verificado, troque EMAIL_FROM.
export const DEFAULT_FROM = "BROC. <onboarding@resend.dev>";

export function parseMailEnv(source: Record<string, string | undefined>) {
  const key = source.RESEND_API_KEY?.trim() || undefined;
  return {
    resendApiKey: key,
    from: source.EMAIL_FROM?.trim() || DEFAULT_FROM,
  };
}
