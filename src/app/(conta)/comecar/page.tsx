import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { pageMeta } from "@/i18n/meta";
import { getMessages } from "@/i18n/server";
import { stepPath } from "@/lib/onboarding";
import { currentStep, firstName, requireUser } from "@/lib/session";
import { StartForm } from "./form";

export const generateMetadata = () => pageMeta((m) => m.start.metaTitle);

export default function ComecarPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Gate />
    </Suspense>
  );
}

// Quem já começou não começa de novo: vai direto para o app.
async function Gate() {
  const user = await requireUser();
  const { step } = await currentStep(user.id);
  if (step !== "kind") redirect(stepPath(step));
  const m = await getMessages();
  return (
    <StartForm
      firstName={firstName(user.name)}
      copy={m.start}
      errors={m.errors}
    />
  );
}
