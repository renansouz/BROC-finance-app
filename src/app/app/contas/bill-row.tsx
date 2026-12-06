"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { type FormState, payBillAction, skipBillAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import type { Messages } from "@/i18n";

type Props = {
  id: string;
  ruleId: string;
  name: string;
  dueLabel: string;
  amountLabel: string; // valor previsto, com R$
  amountInput: string; // valor previsto, para o campo ("1.500,00")
  status: "planned" | "paid" | "skipped";
  canEdit: boolean;
  overdue: boolean;
  estimated: boolean;
  defaultMethod: string;
  today: string;
  methods: { value: string; label: string }[];
  copy: Messages["bills"];
  errors: Messages["errors"];
};

// Uma conta fixa de um mês: confirmar que pagou, pular ou desfazer.
export function BillRow(p: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    payBillAction,
    {},
  );
  const [open, setOpen] = useState(false);
  const [key] = useState(() => crypto.randomUUID());
  const v = state.values ?? {};
  const err = (f: string) => {
    const code = state.fieldErrors?.[f];
    return code ? p.errors[code] : undefined;
  };
  const field =
    "min-h-12 w-full rounded-xl border-2 border-line bg-bg px-4 text-base text-ink focus-visible:border-primary focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-brand-leaf/40";
  const badge =
    p.status === "paid"
      ? p.copy.paid
      : p.status === "skipped"
        ? p.copy.skipped
        : p.copy.planned;
  return (
    <li className="flex flex-col gap-2 px-4 py-3">
      <div className="flex items-center gap-3">
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-base font-semibold text-ink">
            {p.name}
          </span>
          <span className="truncate text-sm text-muted">
            {p.dueLabel} · {badge}
            {p.overdue ? ` · ${p.copy.overdue}` : ""}
          </span>
        </div>
        <span
          className={`shrink-0 font-semibold tabular-nums ${p.status === "skipped" ? "text-muted line-through" : "text-ink"}`}
        >
          {p.estimated && p.status === "planned"
            ? `${p.copy.estimatedShort} ${p.amountLabel}`
            : p.amountLabel}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-x-4">
        {p.status === "planned" ? (
          <>
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              className="min-h-11 rounded-full text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-brand-leaf"
            >
              {p.copy.pay}
            </button>
            <form action={skipBillAction}>
              <input type="hidden" name="billId" value={p.id} />
              <input type="hidden" name="skipped" value="1" />
              <button
                type="submit"
                className="min-h-11 rounded-full text-sm font-semibold text-muted hover:text-ink focus-visible:outline-3 focus-visible:outline-brand-leaf"
              >
                {p.copy.skip}
              </button>
            </form>
          </>
        ) : null}
        {p.status === "skipped" ? (
          <form action={skipBillAction}>
            <input type="hidden" name="billId" value={p.id} />
            <input type="hidden" name="skipped" value="0" />
            <button
              type="submit"
              className="min-h-11 rounded-full text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-brand-leaf"
            >
              {p.copy.undo}
            </button>
          </form>
        ) : null}
        {p.canEdit ? (
          <Link
            href={`/app/contas/${p.ruleId}`}
            className="inline-flex min-h-11 items-center rounded-full text-sm font-semibold text-muted hover:text-ink focus-visible:outline-3 focus-visible:outline-brand-leaf"
          >
            {p.copy.edit}
          </Link>
        ) : null}
      </div>
      {open && p.status === "planned" ? (
        p.methods.length === 0 ? (
          <p className="text-sm text-muted">{p.copy.noMethod}</p>
        ) : (
          <form action={action} noValidate className="flex flex-col gap-3 py-1">
            <input type="hidden" name="billId" value={p.id} />
            <input type="hidden" name="key" value={key} />
            <FormMessage>
              {state.formError ? p.errors[state.formError] : undefined}
            </FormMessage>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={`amount-${p.id}`}
                className="text-sm font-semibold text-ink"
              >
                {p.copy.payAmount}
              </label>
              <input
                id={`amount-${p.id}`}
                name="amount"
                inputMode="decimal"
                autoComplete="off"
                defaultValue={v.amount ?? p.amountInput}
                className={field}
              />
              {err("amount") ? (
                <p className="text-sm text-danger">{err("amount")}</p>
              ) : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={`from-${p.id}`}
                className="text-sm font-semibold text-ink"
              >
                {p.copy.payFrom}
              </label>
              <select
                id={`from-${p.id}`}
                name="instrumentId"
                defaultValue={v.instrumentId ?? p.defaultMethod}
                className={field}
              >
                {p.methods.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
              {err("instrumentId") ? (
                <p className="text-sm text-danger">{err("instrumentId")}</p>
              ) : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={`date-${p.id}`}
                className="text-sm font-semibold text-ink"
              >
                {p.copy.payDate}
              </label>
              <input
                id={`date-${p.id}`}
                name="paidDate"
                type="date"
                max={p.today}
                defaultValue={v.paidDate ?? p.today}
                className={field}
              />
              {err("paidDate") ? (
                <p className="text-sm text-danger">{err("paidDate")}</p>
              ) : null}
            </div>
            <p className="text-xs text-muted">{p.copy.payHint}</p>
            <Button type="submit" pending={pending}>
              {p.copy.paySubmit}
            </Button>
          </form>
        )
      ) : null}
    </li>
  );
}
