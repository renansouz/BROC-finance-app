import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Mascot } from "@/components/mascot";
import { getMessages } from "@/i18n";
import { stepPath } from "@/lib/onboarding";
import {
  currentStep,
  expenseFormData,
  firstName,
  requireUser,
  todayIn,
} from "@/lib/session";
import { BillForm } from "../bill-form";

export const metadata: Metadata = {
  title: getMessages().bills.newMetaTitle,
  robots: { index: false, follow: false },
};

export default function NovaContaPage() {
  const m = getMessages();
  return (
    <main className="flex min-h-dvh flex-col bg-bg px-5 pt-[max(env(safe-area-inset-top),0.75rem)] pb-[max(env(safe-area-inset-bottom),1rem)]">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <Link
          href="/app/contas"
          className="inline-flex min-h-11 items-center self-start rounded-full px-1 text-sm font-semibold text-muted hover:text-ink focus-visible:outline-3 focus-visible:outline-brand-leaf"
        >
          {m.bills.back}
        </Link>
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
          <Gate />
        </Suspense>
      </div>
    </main>
  );
}

async function Gate() {
  const user = await requireUser();
  const current = await currentStep(user.id);
  if (current.step !== "done") redirect(stepPath(current.step));
  const { house } = current;
  const data = await expenseFormData(house);
  const m = getMessages();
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
      copy={m.bills}
      errors={m.errors}
    />
  );
}
