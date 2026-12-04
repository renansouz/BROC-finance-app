import type { Metadata } from "next";
import { Suspense } from "react";
import { ForgotLink } from "@/components/forgot-link";
import { GoogleButton } from "@/components/google-button";
import { Mascot } from "@/components/mascot";
import { ResetNotice } from "@/components/reset-notice";
import { getMessages } from "@/i18n";
import { SignInForm } from "./form";

export const metadata: Metadata = { title: getMessages().signIn.metaTitle };

export default function EntrarPage() {
  const m = getMessages();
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
      <ResetNotice text={m.signIn.resetDone} />
      <SignInForm copy={m.signIn} common={m.common} errors={m.errors} />
      <Suspense fallback={null}>
        <ForgotLink />
      </Suspense>
    </>
  );
}
