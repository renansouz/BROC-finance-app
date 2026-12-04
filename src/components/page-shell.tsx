import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { Loading } from "@/components/loading";
import { Wordmark } from "@/components/wordmark";
import type { Messages } from "@/i18n";
import { getMessages } from "@/i18n/server";

type Props = {
  backHref: string;
  back: (m: Messages) => string;
  children: ReactNode;
};

const BACK_CLASS =
  "inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold text-muted hover:text-ink focus-visible:outline-3 focus-visible:outline-brand-leaf";

async function BackLink({ href, back }: { href: string; back: Props["back"] }) {
  return (
    <Link href={href} className={BACK_CLASS}>
      {back(await getMessages())}
    </Link>
  );
}

// Moldura das telas internas: marca, botão de voltar e o mascote enquanto o conteúdo
// (que lê sessão, idioma e banco) carrega.
export function PageShell({ backHref, back, children }: Props) {
  return (
    <main className="flex min-h-dvh flex-col bg-bg px-5 pt-[max(env(safe-area-inset-top),1rem)] pb-[max(env(safe-area-inset-bottom),1.5rem)]">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <header className="flex min-h-12 items-center justify-between">
          <Wordmark className="text-2xl text-ink" />
          <Suspense fallback={<span className="min-h-11" />}>
            <BackLink href={backHref} back={back} />
          </Suspense>
        </header>
        <Suspense fallback={<Loading />}>{children}</Suspense>
      </div>
    </main>
  );
}
