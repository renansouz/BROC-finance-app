import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Mascot } from "@/components/mascot";
import { getMessages } from "@/i18n";
import { stepPath } from "@/lib/onboarding";
import { currentStep, firstName, requireUser } from "@/lib/session";
import { StartForm } from "./form";

export const metadata: Metadata = { title: getMessages().start.metaTitle };

export default function ComecarPage() {
  return (
    <Suspense
      fallback={
        <div
          className="flex flex-1 items-center justify-center"
          aria-busy="true"
        >
          <Mascot pose="pensando" size={96} />
        </div>
      }
    >
      <Gate />
    </Suspense>
  );
}

// Quem já começou não começa de novo: vai direto para o app.
async function Gate() {
  const user = await requireUser();
  const { step } = await currentStep(user.id);
  if (step !== "kind") redirect(stepPath(step));
  const m = getMessages();
  return (
    <StartForm
      firstName={firstName(user.name)}
      copy={m.start}
      errors={m.errors}
    />
  );
}
