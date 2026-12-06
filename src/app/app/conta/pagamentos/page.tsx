import { redirect } from "next/navigation";
import { MethodManager } from "@/components/method-manager";
import { PageShell } from "@/components/page-shell";
import { PageTitle } from "@/components/page-title";
import { pageMeta } from "@/i18n/meta";
import { getMessages } from "@/i18n/server";
import { stepPath } from "@/lib/onboarding";
import {
  currentStep,
  firstName,
  myMethodsOf,
  peopleOf,
  requireUser,
} from "@/lib/session";

export const generateMetadata = () => pageMeta((m) => m.methods.metaTitle);

export default function PagamentosPage() {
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
