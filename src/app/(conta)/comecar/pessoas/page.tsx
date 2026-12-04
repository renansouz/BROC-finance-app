import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { pageMeta } from "@/i18n/meta";
import { getMessages } from "@/i18n/server";
import { stepPath } from "@/lib/onboarding";
import { currentStep, requireUser } from "@/lib/session";
import { PeopleForm } from "./form";

export const generateMetadata = () => pageMeta((m) => m.people.metaTitle);

export default function PessoasPage() {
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
