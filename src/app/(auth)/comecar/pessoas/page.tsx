import { redirect } from "next/navigation";
import { Suspense } from "react";
import { currentStep, requireUser } from "@/core/auth/session";
import { pageMeta } from "@/core/i18n/meta";
import { getMessages } from "@/core/i18n/server";
import { stepPath } from "@/core/onboarding";
import { Loading } from "@/ui/loading";
import { PeopleForm } from "./form";

export const generateMetadata = () => pageMeta((m) => m.people.metaTitle);

export default function StartPeoplePage() {
  return (
    <Suspense fallback={<Loading />}>
      <Gate />
    </Suspense>
  );
}

async function Gate() {
  const user = await requireUser();
  const { step } = await currentStep(user.id);
  if (step !== "people") redirect(stepPath(step));
  const m = await getMessages();
  return <PeopleForm copy={m.people} errors={m.errors} />;
}
