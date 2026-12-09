import { Suspense } from "react";
import { getMessages } from "@/core/i18n/server";
import { Wordmark } from "@/ui/wordmark";

const HOME_LINK_CLASS =
  "self-start rounded-md focus-visible:outline-3 focus-visible:outline-brand-leaf";

// Plain <a>, not next/link: the landing is a full page with its own lang and theme.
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

export default function AccountLayout({ children }: LayoutProps<"/">) {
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
