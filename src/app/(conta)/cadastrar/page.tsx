import type { Metadata } from "next";
import { Suspense } from "react";
import { GoogleButton } from "@/components/google-button";
import { Mascot } from "@/components/mascot";
import { getMessages } from "@/i18n";
import { SignUpForm } from "./form";

export const metadata: Metadata = { title: getMessages().signUp.metaTitle };

export default function CadastrarPage() {
  const m = getMessages();
  return (
    <>
      <header className="flex items-end gap-3 pt-[clamp(0.75rem,4dvh,2rem)] pb-[clamp(0.75rem,3dvh,1.5rem)]">
        <Mascot
          pose="dando-joia"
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
      <SignUpForm copy={m.signUp} common={m.common} errors={m.errors} />
    </>
  );
}
