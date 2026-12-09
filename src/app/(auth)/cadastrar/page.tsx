import { Suspense } from "react";
import { mailEnabled } from "@/core/auth/server";
import { pageMeta } from "@/core/i18n/meta";
import { getLocale, getMessages } from "@/core/i18n/server";
import { GoogleButton } from "@/ui/google-button";
import { LanguageSwitch } from "@/ui/language-switch";
import { Loading } from "@/ui/loading";
import { Mascot } from "@/ui/mascot";
import { SignUpForm } from "./form";

export const generateMetadata = () =>
  pageMeta((m) => m.signUp.metaTitle, { index: true });

async function Content() {
  const m = await getMessages();
  return (
    <>
      <header className="flex items-end gap-3 pt-[clamp(0.75rem,4dvh,2rem)] pb-[clamp(0.75rem,3dvh,1.5rem)]">
        <Mascot
          pose="thumbs-up"
          size={84}
          fluid="h-[min(11dvh,99px)]"
          priority
          className="animate-rise"
        />
        <div className="pb-1 animate-rise [animation-delay:60ms]">
          <h1 className="font-display text-3xl font-bold leading-tight text-ink">
            {m.signUp.title}
          </h1>
          <p className="text-sm text-muted [@media(max-height:600px)]:hidden">
            {m.signUp.subtitle}
          </p>
        </div>
      </header>
      <Suspense fallback={null}>
        <GoogleButton />
      </Suspense>
      <SignUpForm
        copy={m.signUp}
        common={m.common}
        errors={m.errors}
        recovery={mailEnabled()}
      />
      <p className="pt-4 text-center text-xs text-muted">
        {m.signUp.privacyLead}{" "}
        <a
          href={(await getLocale()) === "en" ? "/en/privacy" : "/privacidade"}
          className="font-semibold text-ink underline underline-offset-4 hover:text-brand-leaf-deep"
        >
          {m.signUp.privacyLink}
        </a>
        .
      </p>
      <LanguageSwitch current={await getLocale()} compact />
    </>
  );
}

export default function SignUpPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}
