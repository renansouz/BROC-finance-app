import type { Metadata } from "next";
import { Mascot } from "@/components/mascot";
import { getMessages } from "@/i18n";
import { SignUpForm } from "./form";

export const metadata: Metadata = { title: getMessages().signUp.metaTitle };

export default function CadastrarPage() {
  const m = getMessages();
  return (
    <>
      <header className="flex items-end gap-3 pt-8 pb-6">
        <Mascot pose="dando-joia" size={84} priority className="animate-rise" />
        <div className="pb-1 animate-rise [animation-delay:60ms]">
          <h1 className="font-display text-3xl font-bold leading-tight text-ink">
            {m.signUp.title}
          </h1>
          <p className="text-sm text-muted">{m.signUp.subtitle}</p>
        </div>
      </header>
      <SignUpForm copy={m.signUp} common={m.common} errors={m.errors} />
    </>
  );
}
