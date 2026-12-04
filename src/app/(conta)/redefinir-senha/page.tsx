import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Mascot } from "@/components/mascot";
import { getMessages } from "@/i18n";
import { ResetForm } from "./form";

export const metadata: Metadata = {
  title: getMessages().reset.metaTitle,
  robots: { index: false, follow: false },
};

export default function RedefinirPage({
  searchParams,
}: PageProps<"/redefinir-senha">) {
  return (
    <Suspense fallback={null}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({
  searchParams,
}: Pick<PageProps<"/redefinir-senha">, "searchParams">) {
  const m = getMessages();
  const { token, error } = await searchParams;
  const valid = typeof token === "string" && token.length >= 10 && !error;
  return (
    <>
      <header className="flex items-end gap-3 pt-[clamp(0.75rem,4dvh,2rem)] pb-[clamp(0.75rem,3dvh,1.5rem)]">
        <Mascot
          pose={valid ? "pensando" : "medo"}
          size={84}
          fluid="h-[min(11dvh,99px)]"
          priority
          className="animate-rise"
        />
        <h1 className="pb-2 font-display text-3xl font-bold leading-tight text-ink animate-rise [animation-delay:60ms]">
          {valid ? m.reset.title : m.reset.invalidTitle}
        </h1>
      </header>
      {valid ? (
        <ResetForm
          token={token}
          copy={m.reset}
          common={m.common}
          errors={m.errors}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-base text-muted">{m.reset.invalidLead}</p>
          <Link
            href="/esqueci-a-senha"
            className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-primary px-4 text-base font-semibold text-on-primary focus-visible:outline-3 focus-visible:outline-brand-leaf"
          >
            {m.reset.requestNew}
          </Link>
        </div>
      )}
    </>
  );
}
