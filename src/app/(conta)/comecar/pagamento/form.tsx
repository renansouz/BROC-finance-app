"use client";

import { useActionState, useId, useState } from "react";
import { type FormState, paymentAction } from "@/app/actions";
import { Mascot } from "@/components/mascot";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { type PaymentKind, paymentKinds } from "@/domain/payments/kinds";
import type { Messages } from "@/i18n";

type Person = { id: string; name: string };
type Item = {
  key: number;
  name: string;
  kind: PaymentKind;
  payerMemberId: string;
};
type Props = {
  family: boolean;
  people: Person[];
  meId: string;
  copy: Messages["payment"];
  errors: Messages["errors"];
};

// Toque num tipo para adicionar; o nome já vem sugerido e dá para trocar. Na família,
// cada meio diz quem paga a conta (é o que o acerto do mês usa).
export function PaymentForm({ family, people, meId, copy, errors }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    paymentAction,
    {},
  );
  const [items, setItems] = useState<Item[]>([]);
  const [nextKey, setNextKey] = useState(0);
  const base = useId();
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? "";
  const suggest = (kind: PaymentKind, payer: string) =>
    family ? `${copy.suggested[kind]} ${nameOf(payer)}` : copy.suggested[kind];

  const add = (kind: PaymentKind) => {
    setItems((list) => [
      ...list,
      { key: nextKey, name: suggest(kind, meId), kind, payerMemberId: meId },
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
    items.map(({ name, kind, payerMemberId }) => ({
      name,
      kind,
      payerMemberId,
    })),
  );

  return (
    <form action={action} noValidate className="flex flex-1 flex-col gap-5">
      <input type="hidden" name="items" value={payload} />
      <header className="flex flex-col gap-3 pt-8 animate-rise">
        <Mascot pose="com-celular" size={88} />
        <h1 className="font-display text-3xl font-bold leading-tight text-ink">
          {family ? copy.titleFamily : copy.titleIndividual}
        </h1>
        <p className="text-base text-muted">{copy.lead}</p>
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
            className="min-h-11 rounded-full border-2 border-b-4 border-line bg-surface px-4 text-sm font-semibold text-ink transition-transform active:translate-y-0.5 active:border-b-2 focus-visible:outline-3 focus-visible:outline-brand-leaf motion-reduce:transition-none"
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
            {family ? (
              <fieldset className="flex flex-col gap-1.5">
                <legend className="pb-1.5 text-sm font-semibold text-ink">
                  {copy.payerLabel}
                </legend>
                <div className="flex flex-wrap gap-2">
                  {people.map((p) => {
                    const on = it.payerMemberId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          update(it.key, {
                            payerMemberId: p.id,
                            name:
                              it.name === suggest(it.kind, it.payerMemberId)
                                ? suggest(it.kind, p.id)
                                : it.name,
                          })
                        }
                        className={`min-h-11 rounded-full border-2 px-4 text-sm font-semibold transition-colors focus-visible:outline-3 focus-visible:outline-brand-leaf ${on ? "border-primary bg-primary text-on-primary" : "border-line bg-bg text-ink"}`}
                      >
                        {p.name}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ) : null}
          </li>
        ))}
      </ul>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <div className="mt-auto pt-4">
        <Button type="submit" pending={pending} disabled={items.length === 0}>
          {copy.submit}
        </Button>
      </div>
    </form>
  );
}
