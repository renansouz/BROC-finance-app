import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Mascot } from "@/components/mascot";
import { getMessages } from "@/i18n";
import { stepPath } from "@/lib/onboarding";
import { currentStep, requireUser } from "@/lib/session";
import { PeopleForm } from "./form";

export const metadata: Metadata = { title: getMessages().people.metaTitle };

export default function PessoasPage() {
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

async function Gate() {
  const user = await requireUser();
  const { step } = await currentStep(user.id);
  if (step !== "people") redirect(stepPath(step));
  const m = getMessages();
  return <PeopleForm copy={m.people} errors={m.errors} />;
}
