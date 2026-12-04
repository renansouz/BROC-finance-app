import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Mascot } from "@/components/mascot";
import { getMessages } from "@/i18n";
import { stepPath } from "@/lib/onboarding";
import { currentStep, firstName, peopleOf, requireUser } from "@/lib/session";
import { PaymentForm } from "./form";

export const metadata: Metadata = { title: getMessages().payment.metaTitle };

export default function PagamentoPage() {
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
  const current = await currentStep(user.id);
  if (current.step !== "payment") redirect(stepPath(current.step));
  const people = await peopleOf(current.house.workspaceId);
  const m = getMessages();
  return (
    <PaymentForm
      family={current.house.kind === "family"}
      people={people.map((p) => ({
        id: p.memberId,
        name: firstName(p.displayName),
      }))}
      meId={current.house.memberId}
      copy={m.payment}
      errors={m.errors}
    />
  );
}
