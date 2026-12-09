import { redirect } from "next/navigation";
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
import { FormShell } from "@/ui/form-shell";
import { ExpenseForm } from "./form";

export const generateMetadata = () => pageMeta((m) => m.expense.metaTitle);

export default function NewExpensePage() {
  return (
    <FormShell>
      <Gate />
    </FormShell>
  );
}

async function Gate() {
  const user = await requireUser();
  const current = await currentStep(user.id);
  if (current.step !== "done") redirect(stepPath(current.step));
  const { house } = current;
  const data = await expenseFormData(house);
  const m = await getMessages();
  const family = house.kind === "family";
  const others = data.people.filter((p) => p.memberId !== house.memberId);
  return (
    <ExpenseForm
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
        family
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
    />
  );
}
