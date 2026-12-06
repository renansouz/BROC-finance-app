"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  type FormState,
  incomeStateAction,
  receiveIncomeAction,
} from "@/app/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import type { Messages } from "@/i18n";

type Props = {
  id: string;
  ruleId: string;
  name: string;
  dateLabel: string;
  amountLabel: string;
  amountInput: string;
  status: "planned" | "received" | "skipped";
  canEdit: boolean;
  today: string;
  copy: Messages["income"];
  errors: Messages["errors"];
};

const link =
  "min-h-11 rounded-full text-sm font-semibold underline-offset-4 focus-visible:outline-3 focus-visible:outline-brand-leaf";

// Uma receita de um mês: marcar "recebi" (valor e data reais), pular ou desfazer.
export function IncomeRow(p: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    receiveIncomeAction,
    {},
  );
  const [open, setOpen] = useState(false);
  const v = state.values ?? {};
  const err = (f: string) => {
    const code = state.fieldErrors?.[f];
    return code ? p.errors[code] : undefined;
  };
  const field =
    "min-h-12 w-full rounded-xl border-2 border-line bg-bg px-4 text-base text-ink focus-visible:border-primary focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-brand-leaf/40";
  const badge =
    p.status === "received"
      ? p.copy.received
      : p.status === "skipped"
        ? p.copy.skipped
        : p.copy.planned;
  const stateForm = (value: string, label: string, tone: string) => (
    <form action={incomeStateAction}>
      <input type="hidden" name="plannedId" value={p.id} />
      <input type="hidden" name="state" value={value} />
      <button type="submit" className={`${link} ${tone}`}>
        {label}
      </button>
    </form>
  );
  return (
    <li className="flex flex-col gap-2 px-4 py-3">
      <div className="flex items-center gap-3">
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-base font-semibold text-ink">
            {p.name}
          </span>
          <span className="truncate text-sm text-muted">
            {p.dateLabel} · {badge}
          </span>
        </div>
        <span
          className={`shrink-0 font-semibold tabular-nums ${p.status === "skipped" ? "text-muted line-through" : "text-ink"}`}
        >
          {p.amountLabel}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-x-4">
        {p.status === "planned" ? (
          <>
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              className={`${link} text-primary hover:underline`}
            >
              {p.copy.receive}
            </button>
            {stateForm("1", p.copy.skip, "text-muted hover:text-ink")}
          </>
        ) : null}
        {p.status === "skipped"
          ? stateForm("0", p.copy.undo, "text-primary hover:underline")
          : null}
        {p.status === "received"
          ? stateForm("undo", p.copy.undo, "text-primary hover:underline")
          : null}
        {p.canEdit ? (
          <Link
            href={`/app/receitas/${p.ruleId}`}
            className={`${link} inline-flex items-center text-muted hover:text-ink`}
          >
            {p.copy.edit}
          </Link>
        ) : null}
      </div>
      {open && p.status === "planned" ? (
        <form action={action} noValidate className="flex flex-col gap-3 py-1">
          <input type="hidden" name="plannedId" value={p.id} />
          <FormMessage>
            {state.formError ? p.errors[state.formError] : undefined}
          </FormMessage>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={`amount-${p.id}`}
              className="text-sm font-semibold text-ink"
            >
              {p.copy.receiveAmount}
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
              htmlFor={`date-${p.id}`}
              className="text-sm font-semibold text-ink"
            >
              {p.copy.receiveDate}
            </label>
            <input
              id={`date-${p.id}`}
              name="receivedDate"
              type="date"
              max={p.today}
              defaultValue={v.receivedDate ?? p.today}
              className={field}
            />
            {err("receivedDate") ? (
              <p className="text-sm text-danger">{err("receivedDate")}</p>
            ) : null}
          </div>
          <p className="text-xs text-muted">{p.copy.receiveHint}</p>
          <Button type="submit" pending={pending}>
            {p.copy.receiveSubmit}
          </Button>
        </form>
      ) : null}
    </li>
  );
}
