import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ExpenseForm } from "@/app/app/lancar/form";
import {
  currentStep,
  defaultBillMethod,
  expenseFormData,
  expenseToEdit,
  firstName,
  requireUser,
  todayIn,
} from "@/core/auth/session";
import { pageMeta } from "@/core/i18n/meta";
import { getMessages } from "@/core/i18n/server";
import { stepPath } from "@/core/onboarding";
import { FormShell } from "@/ui/form-shell";
import { RefundCard } from "./refund";

export const generateMetadata = () => pageMeta((m) => m.expense.editTitle);

export default function EditExpensePage({
  params,
}: PageProps<"/app/gasto/[id]">) {
  return (
    <FormShell>
      <Gate params={params} />
    </FormShell>
  );
}

async function Gate({ params }: Pick<PageProps<"/app/gasto/[id]">, "params">) {
  const user = await requireUser();
  const current = await currentStep(user.id);
  if (current.step !== "done") redirect(stepPath(current.step));
  const { house } = current;
  const { id } = await params;
  const expense = await expenseToEdit(house, id);
  if (!expense) notFound();
  const data = await expenseFormData(house);
  const m = await getMessages();
  const others = data.people.filter((p) => p.memberId !== house.memberId);
  if (expense.refunded) {
    return (
      <div className="mt-6 flex flex-col gap-3">
        <p className="rounded-2xl border-2 border-line bg-surface px-5 py-4 text-base text-muted">
          {m.expense.refundDone}
        </p>
        <Link
          href="/app"
          className="inline-flex min-h-11 items-center self-start rounded-full px-3 text-sm font-semibold text-primary hover:underline focus-visible:outline-3 focus-visible:outline-brand-leaf"
        >
          {m.statements.back}
        </Link>
      </div>
    );
  }
  return (
    <>
      <ExpenseForm
        // The router cache keeps the old screen. The key forces a fresh form after an edit.
        key={JSON.stringify(expense)}
        today={todayIn(house)}
        methods={data.methods.map((x) => ({
          value: x.instrumentId,
          label: x.name,
          credit: x.instrumentType === "credit_card",
        }))}
        defaultMethod={defaultBillMethod(data.methods)}
        family={house.kind === "family"}
        firstName={firstName(
          data.people.find((p) => p.memberId === house.memberId)?.displayName ??
            "",
        )}
        payment={m.payment}
        methodsCopy={m.methods}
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
        copy={m.expense}
        errors={m.errors}
        initial={{
          id: expense.id,
          amount: (expense.amountMinor / 100).toFixed(2).replace(".", ","),
          categoryId: expense.categoryId ?? "",
          instrumentId: expense.instrumentId ?? "",
          belongsTo: expense.belongsTo,
          purchaseDate: expense.purchaseDate,
          description: expense.description ?? "",
          installments: String(expense.installments),
        }}
      />
      <RefundCard
        id={expense.id}
        today={todayIn(house)}
        copy={m.expense}
        errors={m.errors}
      />
    </>
  );
}
