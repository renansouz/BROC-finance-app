import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Mascot } from "@/components/mascot";
import { firstName, housesOf, requireUser } from "@/lib/session";
import { CreateHouseForm } from "./form";

export const metadata: Metadata = { title: "Criar casa | BROC." };

export default function CriarCasaPage() {
  return (
    <Suspense fallback={<Header name={null} />}>
      <Gate />
    </Suspense>
  );
}

// Quem já tem casa não cria outra por aqui: vai direto para o app.
async function Gate() {
  const user = await requireUser();
  const houses = await housesOf(user.id);
  if (houses.length > 0) redirect("/app");
  return (
    <>
      <Header name={firstName(user.name)} />
      <CreateHouseForm />
    </>
  );
}

function Header({ name }: { name: string | null }) {
  return (
    <header className="flex flex-col gap-3 pt-8 pb-6">
      <Mascot
        pose="apontando-direita"
        size={96}
        priority
        className="animate-rise"
      />
      <h1 className="font-display text-3xl font-bold leading-tight text-ink animate-rise [animation-delay:60ms]">
        {name ? `${name}, agora a casa.` : "Agora, a casa."}
      </h1>
      <p className="text-base text-muted animate-rise [animation-delay:120ms]">
        Os gastos ficam guardados na casa. Quem mora com você entra nela depois,
        por convite.
      </p>
    </header>
  );
}
