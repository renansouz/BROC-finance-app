import { redirect } from "next/navigation";
import {
  currentStep,
  firstName,
  myMethodsOf,
  peopleOf,
  requireUser,
} from "@/core/auth/session";
import { pageMeta } from "@/core/i18n/meta";
import { getMessages } from "@/core/i18n/server";
import { stepPath } from "@/core/onboarding";
import { MethodManager } from "@/modules/finance/components/method-manager";
import { PageShell } from "@/ui/page-shell";
import { PageTitle } from "@/ui/page-title";

export const generateMetadata = () => pageMeta((m) => m.methods.metaTitle);

export default function PaymentMethodsPage() {
  return (
    <PageShell backHref="/app/conta" back={(m) => m.methods.back}>
      <Content />
    </PageShell>
  );
}

async function Content() {
  const m = await getMessages();
  const user = await requireUser();
  const current = await currentStep(user.id);
  if (current.step !== "done") redirect(stepPath(current.step));
  const { house } = current;
  const [mine, people] = await Promise.all([
    myMethodsOf(house),
    peopleOf(house.workspaceId),
  ]);
  const me = people.find((p) => p.memberId === house.memberId);
  return (
    <>
      <PageTitle title={m.methods.title} lead={m.methods.lead} />
      <MethodManager
        items={mine.map((x) => ({ id: x.instrumentId, name: x.name }))}
        family={house.kind === "family"}
        firstName={firstName(me?.displayName ?? "")}
        payment={m.payment}
        copy={m.methods}
        errors={m.errors}
      />
    </>
  );
}
