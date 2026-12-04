import type { Viewport } from "next";
import Link from "next/link";
import { Mascot } from "@/components/mascot";
import { buttonClass } from "@/components/ui/button";
import { Wordmark } from "@/components/wordmark";
import { getMessages } from "@/i18n";

// A barra do navegador acompanha a cena escura.
export const viewport: Viewport = { themeColor: "#072718" };

// Porta de entrada provisória, até a landing (E13). Cena escura da marca.
export default function Inicio() {
  const m = getMessages().home;
  return (
    <main className="relative flex min-h-dvh flex-col overflow-hidden bg-brand-forest px-5 pt-[max(env(safe-area-inset-top),1.25rem)] pb-[max(env(safe-area-inset-bottom),1.5rem)] text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-brand-leaf/25 blur-3xl"
      />
      <div className="relative mx-auto flex w-full max-w-sm flex-1 flex-col">
        <Wordmark tone="dark" className="text-2xl" />
        <div className="flex flex-1 flex-col items-center justify-center gap-[clamp(0.75rem,2.5dvh,1.5rem)] py-[clamp(0.5rem,3dvh,2rem)] text-center">
          <Mascot
            pose="acenando"
            size={220}
            priority
            fluid="h-[min(30dvh,260px)]"
            className="animate-float drop-shadow-[0_24px_32px_rgba(0,0,0,0.35)]"
          />
          <h1 className="font-display text-[clamp(2.1rem,10vw,3rem)] font-extrabold leading-[1.02] tracking-[-0.02em] animate-rise">
            {m.titleLine1}
            <br />
            <span className="text-brand-lime">{m.titleLine2}</span>
          </h1>
          <p className="max-w-xs text-[clamp(0.95rem,4.2vw,1.125rem)] text-white/75 animate-rise [animation-delay:80ms]">
            Anote cada gasto em segundos. No fim do mês, o BROC mostra para onde
            foi cada real e quem deve quanto a quem.
          </p>
        </div>
        <div className="flex flex-col gap-3 animate-rise [animation-delay:160ms]">
          <Link
            href="/cadastrar"
            className={buttonClass(
              "primary",
              "!border-[#8fb84a] !bg-brand-lime !text-brand-forest",
            )}
          >
            {m.signUp}
          </Link>
          <Link
            href="/entrar"
            className={buttonClass(
              "secondary",
              "!border-white/20 !bg-white/5 !text-white",
            )}
          >
            {m.signIn}
          </Link>
        </div>
      </div>
    </main>
  );
}
