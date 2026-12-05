import { Suspense } from "react";
import { GoogleButton } from "@/components/google-button";
import { LanguageSwitch } from "@/components/language-switch";
import { Loading } from "@/components/loading";
import { Mascot } from "@/components/mascot";
import { FormMessage } from "@/components/ui/form-message";
import { pageMeta } from "@/i18n/meta";
import { getLocale, getMessages } from "@/i18n/server";
import { oauthErrorKey } from "@/lib/oauth-error";
import { SignInForm } from "./form";

export const generateMetadata = () =>
  pageMeta((m) => m.signIn.metaTitle, { index: true });

async function Content({
  searchParams,
}: Pick<PageProps<"/entrar">, "searchParams">) {
  const m = await getMessages();
  const errorKey = oauthErrorKey((await searchParams).error);
  return (
    <>
      <header className="flex items-end gap-3 pt-[clamp(0.75rem,4dvh,2rem)] pb-[clamp(0.75rem,3dvh,1.5rem)]">
        <Mascot
          pose="acenando"
          size={84}
          fluid="h-[min(11dvh,99px)]"
          priority
          className="animate-rise"
        />
        <h1 className="pb-2 font-display text-3xl font-bold leading-tight text-ink animate-rise [animation-delay:60ms]">
          {m.signIn.title}
        </h1>
      </header>
      {errorKey ? (
        <div className="pb-4">
          <FormMessage>{m.social[errorKey]}</FormMessage>
        </div>
      ) : null}
      <Suspense fallback={null}>
        <GoogleButton />
      </Suspense>
      <SignInForm copy={m.signIn} common={m.common} errors={m.errors} />
      <LanguageSwitch current={await getLocale()} compact />
    </>
  );
}

export default function EntrarPage({ searchParams }: PageProps<"/entrar">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}
