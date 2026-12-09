import { redirect } from "next/navigation";
import { IncomeForm } from "@/app/app/receitas/income-form";
import {
  currentStep,
  expenseFormData,
  firstName,
  requireUser,
  todayIn,
} from "@/core/auth/session";
import { pageMeta } from "@/core/i18n/meta";
import { getMessages } from "@/core/i18n/server";
import { stepPath } from "@/core/onboarding";
import { PageShell } from "@/ui/page-shell";

export const generateMetadata = () => pageMeta((m) => m.income.newMetaTitle);

export default function NewIncomePage() {
  return (
    <PageShell backHref="/app/receitas" back={(m) => m.income.back}>
      <Gate />
    </PageShell>
  );
}

async function Gate() {
  const user = await requireUser();
  const current = await currentStep(user.id);
  if (current.step !== "done") redirect(stepPath(current.step));
  const { house } = current;
  const data = await expenseFormData(house);
  const m = await getMessages();
  const others = data.people.filter((p) => p.memberId !== house.memberId);
  return (
    <IncomeForm
      thisMonth={todayIn(house).slice(0, 7)}
      belongsTo={
        house.kind === "family"
          ? [
              { value: "shared", label: m.expense.shared },
              { value: "me", label: m.expense.mine },
              ...others.map((p) => ({
                value: p.memberId,
                label: firstName(p.displayName),
              })),
            ]
          : null
      }
      copy={m.income}
      errors={m.errors}
    />
  );
}
