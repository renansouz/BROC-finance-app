"use client";

import { useActionState, useId, useRef, useState } from "react";
import { type FormState, paymentAction } from "@/app/actions";
import { Mascot } from "@/components/mascot";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { suggestClosingDay } from "@/domain/credit/installments";
import { type PaymentKind, paymentKinds } from "@/domain/payments/kinds";
import type { Messages } from "@/i18n";
import { useScrollToError } from "@/lib/use-scroll-to-error";

type Payer = "shared" | "me";
type Item = {
  key: number;
  name: string;
  kind: PaymentKind;
  payer: Payer;
  closingDay: string;
  dueDay: string;
  closingTouched: boolean;
};
type Props = {
  family: boolean;
  firstName: string;
  copy: Messages["payment"];
  errors: Messages["errors"];
};

// Dia digitado: inteiro de 1 a 31. Qualquer outra coisa não vai, e o servidor pede
// os dois dias com a mensagem certa.
const toDay = (v: string) => {
  const n = /^\d{1,2}$/.test(v) ? Number(v) : 0;
  return n >= 1 && n <= 31 ? n : undefined;
};

// Cada pessoa cadastra só os próprios meios. Na família, cada meio diz quem
// paga a conta: "Dividido" (dinheiro dos dois, a escolha da maioria dos casais e por
// isso a primeira) ou "Só eu". Sozinho, a pergunta nem aparece.
export function PaymentForm({ family, firstName, copy, errors }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    paymentAction,
    {},
  );
  const formRef = useRef<HTMLFormElement>(null);
  useScrollToError(state, formRef);
  const [items, setItems] = useState<Item[]>([]);
  const [nextKey, setNextKey] = useState(0);
  const base = useId();
  const suggest = (kind: PaymentKind, payer: Payer) =>
    family && payer === "me"
      ? `${copy.suggested[kind]} ${firstName}`
      : copy.suggested[kind];
  const defaultPayer: Payer = family ? "shared" : "me";

  const add = (kind: PaymentKind) => {
    // O mais novo aparece primeiro, perto dos botões de adicionar.
    setItems((list) => [
      {
        key: nextKey,
        name: suggest(kind, defaultPayer),
        kind,
        payer: defaultPayer,
        closingDay: "",
        dueDay: "",
        closingTouched: false,
      },
      ...list,
    ]);
    setNextKey((k) => k + 1);
  };
  const update = (key: number, patch: Partial<Item>) =>
    setItems((list) =>
      list.map((it) => (it.key === key ? { ...it, ...patch } : it)),
    );
  const error = state.fieldErrors?.items
    ? errors[state.fieldErrors.items]
    : undefined;
  const payload = JSON.stringify(
    items.map(({ name, kind, payer, closingDay, dueDay }) => ({
      name,
      kind,
      payer,
      // Os dois dias só existem no crédito. Dia vazio ou inválido não vai.
      ...(kind === "credit"
        ? { closingDay: toDay(closingDay), dueDay: toDay(dueDay) }
        : {}),
    })),
  );
  const payers: { value: Payer; label: string; hint: string }[] = [
    { value: "shared", label: copy.payerShared, hint: copy.payerSharedHint },
    { value: "me", label: copy.payerMe, hint: copy.payerMeHint },
  ];

  return (
    <form
      ref={formRef}
      action={action}
      noValidate
      className="flex flex-1 flex-col gap-[clamp(0.75rem,2.5dvh,1.25rem)]"
    >
      <input type="hidden" name="items" value={payload} />
      <header className="flex flex-col gap-3 pt-[clamp(0.75rem,4dvh,2rem)] animate-rise">
        <Mascot pose="com-celular" size={88} fluid="h-[min(12dvh,104px)]" />
        <h1 className="font-display text-[clamp(1.6rem,7.5vw,1.875rem)] font-bold leading-tight text-ink">
          {copy.title}
        </h1>
        <p className="text-base text-muted">
          {family ? copy.leadFamily : copy.lead}
        </p>
      </header>
      <FormMessage>
        {state.formError ? errors[state.formError] : undefined}
      </FormMessage>

      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">{copy.quickAdd}</legend>
        {paymentKinds.map((kind) => (
          <button
            key={kind}
            type="button"
            onClick={() => add(kind)}
            className="min-h-11 rounded-full border-2 border-b-4 border-line bg-surface px-3.5 text-sm font-semibold text-ink transition-transform active:translate-y-0.5 active:border-b-2 focus-visible:outline-3 focus-visible:outline-brand-leaf motion-reduce:transition-none"
          >
            + {copy.kinds[kind]}
          </button>
        ))}
      </fieldset>

      <ul className="flex flex-col gap-3" aria-live="polite">
        {items.length === 0 ? (
          <li className="text-sm text-muted">{copy.empty}</li>
        ) : null}
        {items.map((it) => (
          <li
            key={it.key}
            className="flex flex-col gap-3 rounded-2xl border-2 border-line bg-surface p-4 animate-rise"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full bg-accent/50 px-3 py-1 text-xs font-semibold text-on-accent">
                {copy.kinds[it.kind]}
              </span>
              <button
                type="button"
                onClick={() =>
                  setItems((l) => l.filter((x) => x.key !== it.key))
                }
                className="min-h-10 rounded-full px-3 text-sm font-semibold text-muted hover:text-danger focus-visible:outline-3 focus-visible:outline-brand-leaf"
              >
                {copy.remove}
              </button>
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={`${base}-${it.key}`}
                className="text-sm font-semibold text-ink"
              >
                {copy.nameLabel}
              </label>
              <input
                id={`${base}-${it.key}`}
                value={it.name}
                onChange={(e) => update(it.key, { name: e.target.value })}
                maxLength={40}
                autoComplete="off"
                className="min-h-12 w-full rounded-xl border-2 border-line bg-bg px-4 text-base text-ink focus-visible:border-primary focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-brand-leaf/40"
              />
            </div>
            {it.kind === "credit" ? (
              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    ["closingDay", copy.closingLabel],
                    ["dueDay", copy.dueLabel],
                  ] as const
                ).map(([field, label]) => (
                  <div key={field} className="flex flex-col gap-1.5">
                    <label
                      htmlFor={`${base}-${it.key}-${field}`}
                      className="text-sm font-semibold text-ink"
                    >
                      {label}
                    </label>
                    <input
                      id={`${base}-${it.key}-${field}`}
                      value={it[field]}
                      onChange={(e) => {
                        const value = e.target.value;
                        const due =
                          field === "dueDay" ? toDay(value) : undefined;
                        // Ao digitar o vencimento, sugere o fechamento se ainda não
                        // foi preenchido à mão.
                        update(it.key, {
                          [field]: value,
                          ...(due && !it.closingTouched
                            ? { closingDay: String(suggestClosingDay(due)) }
                            : {}),
                          ...(field === "closingDay"
                            ? { closingTouched: value !== "" }
                            : {}),
                        });
                      }}
                      inputMode="numeric"
                      maxLength={2}
                      autoComplete="off"
                      placeholder="1–31"
                      className="min-h-12 w-full rounded-xl border-2 border-line bg-bg px-4 text-base text-ink focus-visible:border-primary focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-brand-leaf/40"
                    />
                  </div>
                ))}
                <p className="col-span-2 text-sm text-muted">
                  {copy.daysHint} {copy.closingSuggested}
                </p>
              </div>
            ) : null}
            {family ? (
              <fieldset className="flex flex-col gap-1.5">
                <legend className="pb-1.5 text-sm font-semibold text-ink">
                  {copy.payerLabel}
                </legend>
                <div className="grid grid-cols-2 gap-2">
                  {payers.map((p) => {
                    const on = it.payer === p.value;
                    return (
                      <button
                        key={p.value}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          update(it.key, {
                            payer: p.value,
                            name:
                              it.name === suggest(it.kind, it.payer)
                                ? suggest(it.kind, p.value)
                                : it.name,
                          })
                        }
                        className={`flex min-h-14 flex-col items-start justify-center rounded-xl border-2 px-3 py-2 text-left transition-colors focus-visible:outline-3 focus-visible:outline-brand-leaf ${on ? "border-primary bg-primary/10" : "border-line bg-bg"}`}
                      >
                        <span className="text-sm font-bold text-ink">
                          {p.label}
                        </span>
                        <span className="text-xs text-muted">{p.hint}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ) : null}
          </li>
        ))}
      </ul>
      <FormMessage>{error}</FormMessage>
      <div className="sticky bottom-0 -mx-5 mt-auto bg-gradient-to-t from-bg via-bg to-bg/0 px-5 pt-6 pb-[max(env(safe-area-inset-bottom),0.25rem)]">
        <Button type="submit" pending={pending} disabled={items.length === 0}>
          {copy.submit}
        </Button>
      </div>
    </form>
  );
}
