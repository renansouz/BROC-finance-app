import type { Metadata } from "next";
import { Suspense } from "react";
import { Mascot } from "@/components/mascot";
import { getMessages } from "@/i18n";
import { SignInForm } from "./form";

export const metadata: Metadata = { title: getMessages().signIn.metaTitle };

// O formulário aparece na hora (casca estática). O destino depois de entrar (?next)
// é lido da URL só dentro do Suspense, como pede o Cache Components.
export default function EntrarPage({ searchParams }: PageProps<"/entrar">) {
  const m = getMessages();
  const props = { copy: m.signIn, common: m.common, errors: m.errors };
  return (
    <>
      <header className="flex items-end gap-3 pt-8 pb-6">
        <Mascot pose="acenando" size={84} priority className="animate-rise" />
        <h1 className="pb-2 font-display text-3xl font-bold leading-tight text-ink animate-rise [animation-delay:60ms]">
          {m.signIn.title}
        </h1>
      </header>
      <Suspense fallback={<SignInForm {...props} />}>
        <WithNext searchParams={searchParams} {...props} />
      </Suspense>
    </>
  );
}

async function WithNext({
  searchParams,
  ...props
}: Pick<PageProps<"/entrar">, "searchParams"> &
  Omit<Parameters<typeof SignInForm>[0], "next">) {
  const { next } = await searchParams;
  return (
    <SignInForm next={typeof next === "string" ? next : undefined} {...props} />
  );
}
