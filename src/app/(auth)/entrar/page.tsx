import { Suspense } from "react";
import { oauthErrorKey } from "@/core/auth/oauth-error";
import { mailEnabled } from "@/core/auth/server";
import { pageMeta } from "@/core/i18n/meta";
import { getLocale, getMessages } from "@/core/i18n/server";
import { FormMessage } from "@/ui/form-message";
import { GoogleButton } from "@/ui/google-button";
import { LanguageSwitch } from "@/ui/language-switch";
import { Loading } from "@/ui/loading";
import { Mascot } from "@/ui/mascot";
import { SignInForm } from "./form";

export const generateMetadata = () =>
  pageMeta((m) => m.signIn.metaTitle, { index: true });

async function Content({
  searchParams,
}: Pick<PageProps<"/entrar">, "searchParams">) {
  const m = await getMessages();
  const params = await searchParams;
  const errorKey = oauthErrorKey(params.error);
  return (
    <>
      <header className="flex items-end gap-3 pt-[clamp(0.75rem,4dvh,2rem)] pb-[clamp(0.75rem,3dvh,1.5rem)]">
        <Mascot
          pose="waving"
          size={84}
          fluid="h-[min(11dvh,99px)]"
          priority
          className="animate-rise"
        />
        <h1 className="pb-2 font-display text-3xl font-bold leading-tight text-ink animate-rise [animation-delay:60ms]">
          {m.signIn.title}
        </h1>
      </header>
      {params.reset ? (
        <p
          role="status"
          className="mb-4 rounded-2xl border-2 border-line bg-surface px-4 py-3 text-sm text-ink"
        >
          {m.reset.done}
        </p>
      ) : null}
      {errorKey ? (
        <div className="pb-4">
          <FormMessage>{m.social[errorKey]}</FormMessage>
        </div>
      ) : null}
      <Suspense fallback={null}>
        <GoogleButton />
      </Suspense>
      <SignInForm
        copy={m.signIn}
        common={m.common}
        errors={m.errors}
        forgot={mailEnabled() ? m.reset.forgotLink : null}
      />
      <LanguageSwitch current={await getLocale()} compact />
    </>
  );
}

export default function SignInPage({ searchParams }: PageProps<"/entrar">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}
