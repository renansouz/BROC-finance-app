import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { pageMeta } from "@/i18n/meta";
import { getMessages } from "@/i18n/server";
import { stepPath } from "@/lib/onboarding";
import { currentStep, firstName, requireUser } from "@/lib/session";
import { PaymentForm } from "./form";

export const generateMetadata = () => pageMeta((m) => m.payment.metaTitle);

export default function PagamentoPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Gate />
    </Suspense>
  );
}

async function Gate() {
  const user = await requireUser();
  const current = await currentStep(user.id);
  if (current.step !== "payment") redirect(stepPath(current.step));
  const m = await getMessages();
  return (
    <PaymentForm
      family={current.house.kind === "family"}
      firstName={firstName(user.name)}
      copy={m.payment}
      errors={m.errors}
    />
  );
}
