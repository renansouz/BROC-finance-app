import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ExpenseForm } from "@/app/app/lancar/form";
import { Mascot } from "@/components/mascot";
import { getMessages } from "@/i18n";
import { stepPath } from "@/lib/onboarding";
import {
  currentStep,
  expenseFormData,
  expenseToEdit,
  firstName,
  requireUser,
  todayIn,
} from "@/lib/session";
import { RefundCard } from "./refund";

export const metadata: Metadata = {
  title: getMessages().expense.editTitle,
  robots: { index: false, follow: false },
};

export default function EditarGastoPage({
  params,
}: PageProps<"/app/gasto/[id]">) {
  return (
    <main className="flex min-h-dvh flex-col bg-bg px-5 pt-[max(env(safe-area-inset-top),0.75rem)] pb-[max(env(safe-area-inset-bottom),1rem)]">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <Suspense
          fallback={
            <div
              className="flex flex-1 items-center justify-center"
              aria-busy="true"
            >
              <Mascot pose="pensando" size={96} />
            </div>
          }
        >
          <Gate params={params} />
        </Suspense>
      </div>
    </main>
  );
}

async function Gate({ params }: Pick<PageProps<"/app/gasto/[id]">, "params">) {
  const user = await requireUser();
  const current = await currentStep(user.id);
  if (current.step !== "done") redirect(stepPath(current.step));
  const { house } = current;
  const { id } = await params;
  // Só quem anotou edita; para os outros o gasto "não existe" aqui.
  const expense = await expenseToEdit(house, id);
  if (!expense) notFound();
  const data = await expenseFormData(house);
  const m = getMessages();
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
        // O Next guarda a tela anterior ao navegar. Sem esta chave, reabrir o mesmo
        // gasto depois de editar mostrava os valores velhos (achado no teste de
        // navegador): a chave muda com os dados e o formulário nasce de novo.
        key={JSON.stringify(expense)}
        today={todayIn(house)}
        methods={data.methods.map((x) => ({
          value: x.instrumentId,
          label: x.name,
          credit: x.instrumentType === "credit_card",
        }))}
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
