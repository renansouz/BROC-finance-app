"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/core/action-kit";
import type { Messages } from "@/core/i18n";
import { refundExpenseAction } from "@/modules/finance/actions";
import { Button } from "@/ui/button";
import { FormMessage } from "@/ui/form-message";

type Props = {
  id: string;
  today: string;
  copy: Messages["expense"];
  errors: Messages["errors"];
};

// The key is created on open, so a double tap saves one refund.
export function RefundCard({ id, today, copy, errors }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    refundExpenseAction,
    {},
  );
  const [open, setOpen] = useState(false);
  const [key] = useState(() => crypto.randomUUID());
  const dateError = state.fieldErrors?.refundDate;
  return (
    <section className="mt-2 mb-4 rounded-2xl border-2 border-line bg-surface px-4 py-3">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="min-h-11 w-full rounded-full text-left text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-brand-leaf"
        >
          {copy.refund}
        </button>
      ) : (
        <form action={action} noValidate className="flex flex-col gap-3">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="key" value={key} />
          <h2 className="text-base font-bold text-ink">{copy.refundTitle}</h2>
          <p className="text-sm text-muted">
            {copy.refundLead} {copy.refundWhole}
          </p>
          <FormMessage>
            {state.formError ? errors[state.formError] : undefined}
          </FormMessage>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={`refund-date-${id}`}
              className="text-sm font-semibold text-ink"
            >
              {copy.refundDate}
            </label>
            <input
              id={`refund-date-${id}`}
              name="refundDate"
              type="date"
              max={today}
              defaultValue={state.values?.refundDate ?? today}
              className="min-h-12 w-full rounded-xl border-2 border-line bg-bg px-4 text-base text-ink focus-visible:border-primary focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-brand-leaf/40"
            />
            {dateError ? (
              <p className="text-sm text-danger">{errors[dateError]}</p>
            ) : null}
          </div>
          <Button type="submit" pending={pending}>
            {copy.refundSubmit}
          </Button>
        </form>
      )}
    </section>
  );
}
