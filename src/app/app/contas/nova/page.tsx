import { redirect } from "next/navigation";
import { BillForm } from "@/app/app/contas/bill-form";
import {
  currentStep,
  defaultBillMethod,
  expenseFormData,
  firstName,
  requireUser,
  todayIn,
} from "@/core/auth/session";
import { pageMeta } from "@/core/i18n/meta";
import { getMessages } from "@/core/i18n/server";
import { stepPath } from "@/core/onboarding";
import { PageShell } from "@/ui/page-shell";

export const generateMetadata = () => pageMeta((m) => m.bills.newMetaTitle);

export default function NewBillPage() {
  return (
    <PageShell backHref="/app/contas" back={(m) => m.bills.back}>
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
    <BillForm
      thisMonth={todayIn(house).slice(0, 7)}
      categories={data.categories.map((c) => ({
        value: c.id,
        label: c.systemKey
          ? m.categories[c.systemKey as keyof typeof m.categories]
          : (c.name ?? ""),
      }))}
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
      methods={data.methods.map((x) => ({
        value: x.instrumentId,
        label: x.name,
      }))}
      defaultMethod={defaultBillMethod(data.methods)}
      copy={m.bills}
      errors={m.errors}
    />
  );
}
