import { connection } from "next/server";
import { signInGoogleAction } from "@/app/actions";
import { getMessages } from "@/i18n";
import { googleEnabled } from "@/lib/auth-server";
import { NextField } from "./next-param";

// Botão do Google. Lê o ambiente a cada pedido (connection) para não congelar no build
// o estado "ligado ou desligado". Sem chaves, não mostra nada.
export async function GoogleButton() {
  await connection();
  if (!googleEnabled()) return null;
  const m = getMessages();
  return (
    <div className="flex flex-col gap-3 pb-[clamp(0.75rem,2.5dvh,1.25rem)]">
      <form action={signInGoogleAction}>
        <NextField />
        <button
          type="submit"
          className="min-h-12 w-full rounded-2xl border-2 border-line bg-surface px-4 text-base font-semibold text-ink hover:border-primary focus-visible:outline-3 focus-visible:outline-brand-leaf"
        >
          {m.social.google}
        </button>
      </form>
      <p className="text-center text-sm text-muted">{m.social.or}</p>
    </div>
  );
}
