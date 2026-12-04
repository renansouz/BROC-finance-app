"use client";

import { useActionState, useState } from "react";
import { type FormState, payStatementAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import type { Messages } from "@/i18n";

type Props = {
  cardAccountId: string;
  statementMonth: string;
  openLabel: string; // valor em aberto, já no formato do Brasil
  today: string;
  sources: { accountId: string; name: string }[];
  copy: Messages["statements"];
  errors: Messages["errors"];
};

// Registrar o pagamento de uma fatura. A chave nasce ao abrir o formulário: clique
// duplo grava um pagamento só.
export function PayStatement({
  cardAccountId,
  statementMonth,
  openLabel,
  today,
  sources,
  copy,
  errors,
}: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    payStatementAction,
    {},
  );
  const [open, setOpen] = useState(false);
  const [key] = useState(() => crypto.randomUUID());
  const v = state.values ?? {};
  const err = (f: string) => {
    const code = state.fieldErrors?.[f];
    return code ? errors[code] : undefined;
  };
  const field =
    "min-h-12 w-full rounded-xl border-2 border-line bg-bg px-4 text-base text-ink focus-visible:border-primary focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-brand-leaf/40";
  if (sources.length === 0) {
    return <p className="px-4 pb-3 text-xs text-muted">{copy.payNoSource}</p>;
  }
  return (
    <div className="border-t-2 border-line px-4 py-2">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="min-h-11 rounded-full text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-brand-leaf"
        >
          {copy.pay}
        </button>
      ) : (
        <form action={action} noValidate className="flex flex-col gap-3 py-2">
          <input type="hidden" name="cardAccountId" value={cardAccountId} />
          <input type="hidden" name="statementMonth" value={statementMonth} />
          <input type="hidden" name="key" value={key} />
          <FormMessage>
            {state.formError ? errors[state.formError] : undefined}
          </FormMessage>
          <FormMessage>{err("statementMonth")}</FormMessage>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={`amount-${cardAccountId}-${statementMonth}`}
              className="text-sm font-semibold text-ink"
            >
              {copy.payAmount}
            </label>
            <input
              id={`amount-${cardAccountId}-${statementMonth}`}
              name="amount"
              inputMode="decimal"
              autoComplete="off"
              defaultValue={v.amount ?? openLabel}
              className={field}
            />
            {err("amount") ? (
              <p className="text-sm text-danger">{err("amount")}</p>
            ) : null}
          </div>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={`from-${cardAccountId}-${statementMonth}`}
              className="text-sm font-semibold text-ink"
            >
              {copy.payFrom}
            </label>
            <select
              id={`from-${cardAccountId}-${statementMonth}`}
              name="fromAccountId"
              defaultValue={v.fromAccountId ?? sources[0]?.accountId}
              className={field}
            >
              {sources.map((s) => (
                <option key={s.accountId} value={s.accountId}>
                  {s.name}
                </option>
              ))}
            </select>
            {err("fromAccountId") ? (
              <p className="text-sm text-danger">{err("fromAccountId")}</p>
            ) : null}
          </div>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={`date-${cardAccountId}-${statementMonth}`}
              className="text-sm font-semibold text-ink"
            >
              {copy.payDate}
            </label>
            <input
              id={`date-${cardAccountId}-${statementMonth}`}
              name="paidDate"
              type="date"
              max={today}
              defaultValue={v.paidDate ?? today}
              className={field}
            />
            {err("paidDate") ? (
              <p className="text-sm text-danger">{err("paidDate")}</p>
            ) : null}
          </div>
          <p className="text-xs text-muted">{copy.payHint}</p>
          <Button type="submit" pending={pending}>
            {copy.paySubmit}
          </Button>
        </form>
      )}
    </div>
  );
}
