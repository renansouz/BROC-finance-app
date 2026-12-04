import { Suspense } from "react";
import { Wordmark } from "@/components/wordmark";
import { getMessages } from "@/i18n/server";

const HOME_LINK_CLASS =
  "self-start rounded-md focus-visible:outline-3 focus-visible:outline-brand-leaf";

// Link comum (não o Link do Next): a landing é outra página inteira, com idioma
// e tema próprios. O nome acessível do link vem do idioma da pessoa; até ele chegar, vale o texto da marca.
async function HomeLink() {
  return (
    <a
      href="/"
      className={HOME_LINK_CLASS}
      aria-label={(await getMessages()).common.homeLink}
    >
      <Wordmark className="text-2xl text-ink" />
    </a>
  );
}

// Telas de conta, pensadas primeiro para o celular: uma coluna, respeita o
// entalhe e a barra do iPhone (safe-area), largura máxima de celular no desktop.
export default function ContaLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="flex min-h-dvh flex-col bg-bg px-5 pt-[max(env(safe-area-inset-top),1.25rem)] pb-[max(env(safe-area-inset-bottom),1.5rem)]">
      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col">
        <Suspense
          fallback={
            <a href="/" className={HOME_LINK_CLASS}>
              <Wordmark className="text-2xl text-ink" />
            </a>
          }
        >
          <HomeLink />
        </Suspense>
        {children}
      </div>
    </main>
  );
}
