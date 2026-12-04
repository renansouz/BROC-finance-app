import type { Metadata } from "next";
import { Mascot } from "@/components/mascot";
import { getMessages } from "@/i18n";
import { ForgotForm } from "./form";

export const metadata: Metadata = {
  title: getMessages().forgot.metaTitle,
  robots: { index: false, follow: false },
};

export default function EsqueciPage() {
  const m = getMessages();
  return (
    <>
      <header className="flex items-end gap-3 pt-[clamp(0.75rem,4dvh,2rem)] pb-[clamp(0.75rem,3dvh,1.5rem)]">
        <Mascot
          pose="pensando"
          size={84}
          fluid="h-[min(11dvh,99px)]"
          priority
          className="animate-rise"
        />
        <h1 className="pb-2 font-display text-3xl font-bold leading-tight text-ink animate-rise [animation-delay:60ms]">
          {m.forgot.title}
        </h1>
      </header>
      <p className="pb-4 text-base text-muted">{m.forgot.lead}</p>
      <ForgotForm copy={m.forgot} errors={m.errors} />
    </>
  );
}
