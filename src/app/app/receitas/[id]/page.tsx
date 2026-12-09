import { notFound, redirect } from "next/navigation";
import { IncomeForm } from "@/app/app/receitas/income-form";
import {
  currentStep,
  expenseFormData,
  firstName,
  incomeToEdit,
  requireUser,
  todayIn,
} from "@/core/auth/session";
import { pageMeta } from "@/core/i18n/meta";
import { getMessages } from "@/core/i18n/server";
import { stepPath } from "@/core/onboarding";
import { PageShell } from "@/ui/page-shell";

export const generateMetadata = () => pageMeta((m) => m.income.editMetaTitle);

export default function EditIncomePage({
  params,
}: PageProps<"/app/receitas/[id]">) {
  return (
    <PageShell backHref="/app/receitas" back={(m) => m.income.back}>
      <Gate params={params} />
    </PageShell>
  );
}

async function Gate({
  params,
}: Pick<PageProps<"/app/receitas/[id]">, "params">) {
  const user = await requireUser();
  const current = await currentStep(user.id);
  if (current.step !== "done") redirect(stepPath(current.step));
  const { house } = current;
  const { id } = await params;
  const income = await incomeToEdit(house, id);
  if (!income) notFound();
  const data = await expenseFormData(house);
  const m = await getMessages();
  const others = data.people.filter((p) => p.memberId !== house.memberId);
  return (
    <IncomeForm
      key={JSON.stringify(income)}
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
      initial={{
        id: income.id,
        name: income.name,
        amount: (income.amountMinor / 100).toFixed(2).replace(".", ","),
        belongsTo: income.belongsTo,
        receiveDay: String(income.receiveDay),
        startMonth: income.startMonth,
        endMonth: income.endMonth ?? "",
      }}
    />
  );
}
