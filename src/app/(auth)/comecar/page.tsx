import { redirect } from "next/navigation";
import { Suspense } from "react";
import { currentStep, firstName, requireUser } from "@/core/auth/session";
import { pageMeta } from "@/core/i18n/meta";
import { getMessages } from "@/core/i18n/server";
import { stepPath } from "@/core/onboarding";
import { Loading } from "@/ui/loading";
import { StartForm } from "./form";

export const generateMetadata = () => pageMeta((m) => m.start.metaTitle);

export default function StartPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Gate />
    </Suspense>
  );
}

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
