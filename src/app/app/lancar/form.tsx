"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import {
  deleteExpenseAction,
  expenseAction,
  type FormState,
  updateExpenseAction,
} from "@/app/actions";
import { AddMethod } from "@/components/add-method";
import { Button } from "@/components/ui/button";
import { ChipGroup } from "@/components/ui/chip-group";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import type { Messages } from "@/i18n";
import { useScrollToError } from "@/lib/use-scroll-to-error";

type Option = { value: string; label: string };
type MethodOption = Option & { credit: boolean };
export type ExpenseInitial = {
  id: string;
  amount: string;
  categoryId: string;
  instrumentId: string;
  belongsTo: string;
  purchaseDate: string;
  description: string;
  installments: string;
};
type Props = {
  today: string;
  methods: MethodOption[];
  defaultMethod: string;
  family: boolean;
  firstName: string;
  payment: Messages["payment"];
  methodsCopy: Messages["methods"];
  categories: Option[];
  belongsTo: Option[] | null;
  copy: Messages["expense"];
  errors: Messages["errors"];
  // Com initial, o formulário edita um gasto existente.
  initial?: ExpenseInitial;
};

// Anotar ou editar gasto em poucos toques: o valor primeiro (teclado numérico),
// depois categoria e como pagou. Na família, "de quem é" começa em "Nós".
export function ExpenseForm({
  today,
  methods: initialMethods,
  defaultMethod,
  family,
  firstName,
  payment,
  methodsCopy,
  categories,
  belongsTo,
  copy,
  errors,
  initial,
}: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    initial ? updateExpenseAction : expenseAction,
    {},
  );
  const formRef = useRef<HTMLFormElement>(null);
  useScrollToError(state, formRef);
  const v = { ...initial, ...state.values };
  const [category, setCategory] = useState(v.categoryId ?? "");
  // Meios cadastrados aqui mesmo ("+ Novo meio") entram na lista e já ficam escolhidos.
  const [methods, setMethods] = useState(initialMethods);
  const [method, setMethod] = useState(v.instrumentId ?? defaultMethod);
  const [owner, setOwner] = useState(
    v.belongsTo ?? (belongsTo ? "shared" : "me"),
  );
  const [installments, setInstallments] = useState(v.installments ?? "1");
  const [confirming, setConfirming] = useState(false);
  const isCredit = methods.find((m) => m.value === method)?.credit ?? false;
  // Uma chave por formulário aberto: reenviar (clique duplo, rede lenta) não duplica.
  const [key] = useState(() => crypto.randomUUID());
  const err = (k: string) => {
    const c = state.fieldErrors?.[k];
    return c ? errors[c] : undefined;
  };

  return (
    <div className="flex flex-1 flex-col">
      <form
        ref={formRef}
        action={action}
        noValidate
        className="flex flex-1 flex-col gap-[clamp(0.9rem,2.8dvh,1.5rem)]"
      >
        <input type="hidden" name="key" value={key} />
        {initial ? <input type="hidden" name="id" value={initial.id} /> : null}
        {belongsTo ? null : <input type="hidden" name="belongsTo" value="me" />}
        <header className="flex min-h-12 items-center justify-between">
          <h1 className="font-display text-2xl font-bold text-ink">
            {initial ? copy.editTitle : copy.title}
          </h1>
          <Link
            href="/app"
            className="min-h-11 content-center rounded-full px-3 text-sm font-semibold text-muted hover:text-ink focus-visible:outline-3 focus-visible:outline-brand-leaf"
          >
            {copy.cancel}
          </Link>
        </header>
        <FormMessage>
          {state.formError ? errors[state.formError] : undefined}
        </FormMessage>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="amount" className="text-sm font-semibold text-ink">
            {copy.amount}
          </label>
          <div className="flex items-baseline gap-2 rounded-2xl border-2 border-line bg-surface px-4 py-2 focus-within:border-primary has-aria-invalid:border-danger">
            <span
              aria-hidden="true"
              className="font-display text-2xl font-bold text-muted"
            >
              R$
            </span>
            <input
              id="amount"
              name="amount"
              inputMode="decimal"
              autoComplete="off"
              enterKeyHint="next"
              placeholder={copy.amountPlaceholder}
              defaultValue={v.amount}
              aria-invalid={err("amount") ? true : undefined}
              aria-describedby={err("amount") ? "amount-erro" : undefined}
              // biome-ignore lint/a11y/noAutofocus: o valor é o primeiro e quase único campo a digitar
              autoFocus={!initial}
              className="min-h-14 w-full bg-transparent font-display text-[clamp(2rem,10vw,2.75rem)] font-bold text-ink tabular-nums placeholder:text-muted/40 focus:outline-none"
            />
          </div>
          {err("amount") ? (
            <p id="amount-erro" className="text-sm text-danger">
              {err("amount")}
            </p>
          ) : null}
        </div>

        <ChipGroup
          name="categoryId"
          legend={copy.category}
          options={categories}
          value={category}
          onChange={setCategory}
          error={err("categoryId")}
        />
        <ChipGroup
          name="instrumentId"
          legend={copy.method}
          options={methods}
          value={method}
          onChange={setMethod}
          error={err("instrumentId")}
        />
        <AddMethod
          family={family}
          firstName={firstName}
          payment={payment}
          copy={methodsCopy}
          errors={errors}
          onAdded={(x) => {
            setMethods((list) => [
              ...list,
              { value: x.id, label: x.name, credit: x.credit },
            ]);
            setMethod(x.id);
          }}
        />
        {isCredit ? (
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="installments"
              className="text-sm font-semibold text-ink"
            >
              {copy.installments}
            </label>
            <select
              id="installments"
              name="installments"
              value={installments}
              onChange={(e) => setInstallments(e.target.value)}
              aria-describedby="installments-dica"
              className="min-h-12 w-full rounded-xl border-2 border-line bg-surface px-4 text-base text-ink focus-visible:border-primary focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-brand-leaf/40"
            >
              <option value="1">{copy.cash}</option>
              {Array.from({ length: 23 }, (_, i) => i + 2).map((n) => (
                <option key={n} value={String(n)}>
                  {n}x
                </option>
              ))}
            </select>
            {err("installments") ? (
              <p className="text-sm text-danger">{err("installments")}</p>
            ) : (
              <p id="installments-dica" className="text-sm text-muted">
                {copy.installmentsHint}
              </p>
            )}
          </div>
        ) : null}
        {belongsTo ? (
          <ChipGroup
            name="belongsTo"
            legend={copy.belongsTo}
            options={belongsTo}
            value={owner}
            onChange={setOwner}
            error={err("belongsTo")}
          />
        ) : null}
        <Field
          name="description"
          label={copy.description}
          placeholder={copy.descriptionPlaceholder}
          maxLength={140}
          autoComplete="off"
          defaultValue={v.description}
          error={err("description")}
        />
        <Field
          name="purchaseDate"
          label={copy.date}
          type="date"
          max={today}
          defaultValue={v.purchaseDate ?? today}
          error={err("purchaseDate")}
        />
        <div className="sticky bottom-0 -mx-5 mt-auto bg-gradient-to-t from-bg via-bg to-bg/0 px-5 pt-6 pb-[max(env(safe-area-inset-bottom),0.25rem)]">
          <Button type="submit" pending={pending}>
            {initial ? copy.save : copy.submit}
          </Button>
        </div>
      </form>
      {initial ? (
        // Excluir pede um segundo toque, sem janela do navegador no meio.
        <form action={deleteExpenseAction} className="pt-1 pb-2">
          <input type="hidden" name="id" value={initial.id} />
          {/* key diferente: o React cria outro botão. Sem isso ele reaproveitaria o
              mesmo, trocando type="button" por "submit" no meio do clique, e o
              primeiro toque já excluía (achado no teste de navegador). */}
          {confirming ? (
            <Button
              key="confirmar"
              type="submit"
              variant="ghost"
              className="!text-danger"
            >
              {copy.confirmDelete}
            </Button>
          ) : (
            <Button
              key="perguntar"
              variant="ghost"
              className="!text-danger"
              onClick={() => setConfirming(true)}
            >
              {copy.delete}
            </Button>
          )}
        </form>
      ) : null}
    </div>
  );
}
