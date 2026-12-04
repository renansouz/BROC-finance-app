import type { Metadata } from "next";
import { Mascot } from "@/components/mascot";
import { SignUpForm } from "./form";

export const metadata: Metadata = { title: "Criar conta | BROC." };

export default function CadastrarPage() {
  return (
    <>
      <header className="flex items-end gap-3 pt-8 pb-6">
        <Mascot pose="dando-joia" size={84} priority className="animate-rise" />
        <div className="pb-1 animate-rise [animation-delay:60ms]">
          <h1 className="font-display text-3xl font-bold leading-tight text-ink">
            Criar conta
          </h1>
          <p className="text-sm text-muted">Leva menos de um minuto.</p>
        </div>
      </header>
      <SignUpForm />
    </>
  );
}
