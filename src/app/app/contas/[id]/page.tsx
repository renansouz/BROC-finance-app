import { notFound, redirect } from "next/navigation";
import { BillForm } from "@/app/app/contas/bill-form";
import {
  billToEdit,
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

export const generateMetadata = () => pageMeta((m) => m.bills.editMetaTitle);

export default function EditBillPage({
  params,
}: PageProps<"/app/contas/[id]">) {
  return (
    <PageShell backHref="/app/contas" back={(m) => m.bills.back}>
      <Gate params={params} />
    </PageShell>
  );
}

async function Gate({ params }: Pick<PageProps<"/app/contas/[id]">, "params">) {
  const user = await requireUser();
  const current = await currentStep(user.id);
  if (current.step !== "done") redirect(stepPath(current.step));
  const { house } = current;
  const { id } = await params;
  const bill = await billToEdit(house, id);
  if (!bill) notFound();
  const data = await expenseFormData(house);
  const m = await getMessages();
  const others = data.people.filter((p) => p.memberId !== house.memberId);
  return (
    <BillForm
      key={JSON.stringify(bill)}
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
      initial={{
        id: bill.id,
        name: bill.name,
        amount: (bill.amountMinor / 100).toFixed(2).replace(".", ","),
        amountKind: bill.amountKind,
        instrumentId: bill.instrumentId ?? "",
        categoryId: bill.categoryId,
        belongsTo: bill.belongsTo,
        dueDay: String(bill.dueDay),
        startMonth: bill.startMonth,
        endMonth: bill.endMonth ?? "",
      }}
    />
  );
}
