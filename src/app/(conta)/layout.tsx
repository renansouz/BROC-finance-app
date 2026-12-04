import Link from "next/link";
import { Wordmark } from "@/components/wordmark";
import { getMessages } from "@/i18n";

// Telas de conta, pensadas primeiro para o celular: uma coluna, respeita o
// entalhe e a barra do iPhone (safe-area), largura máxima de celular no desktop.
export default function ContaLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="flex min-h-dvh flex-col bg-bg px-5 pt-[max(env(safe-area-inset-top),1.25rem)] pb-[max(env(safe-area-inset-bottom),1.5rem)]">
      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col">
        <Link
          href="/"
          className="self-start rounded-md focus-visible:outline-3 focus-visible:outline-brand-leaf"
          aria-label={getMessages().common.homeLink}
        >
          <Wordmark className="text-2xl text-ink" />
        </Link>
        {children}
      </div>
    </main>
  );
}
