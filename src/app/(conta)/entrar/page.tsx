import { Suspense } from "react";
import { GoogleButton } from "@/components/google-button";
import { LanguageSwitch } from "@/components/language-switch";
import { Loading } from "@/components/loading";
import { Mascot } from "@/components/mascot";
import { pageMeta } from "@/i18n/meta";
import { getLocale, getMessages } from "@/i18n/server";
import { SignInForm } from "./form";

export const generateMetadata = () =>
  pageMeta((m) => m.signIn.metaTitle, { index: true });

async function Content() {
  const m = await getMessages();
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
      <Suspense fallback={null}>
        <GoogleButton />
      </Suspense>
      <SignInForm copy={m.signIn} common={m.common} errors={m.errors} />
      <LanguageSwitch current={await getLocale()} compact />
    </>
  );
}

export default function EntrarPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}
