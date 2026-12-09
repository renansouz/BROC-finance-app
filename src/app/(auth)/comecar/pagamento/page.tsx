import { redirect } from "next/navigation";
import { Suspense } from "react";
import { currentStep, firstName, requireUser } from "@/core/auth/session";
import { pageMeta } from "@/core/i18n/meta";
import { getMessages } from "@/core/i18n/server";
import { stepPath } from "@/core/onboarding";
import { Loading } from "@/ui/loading";
import { PaymentForm } from "./form";

export const generateMetadata = () => pageMeta((m) => m.payment.metaTitle);

export default function StartPaymentPage() {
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
