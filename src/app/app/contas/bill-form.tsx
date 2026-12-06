"use client";

import { useActionState, useRef, useState } from "react";
import {
  createBillAction,
  deleteBillAction,
  type FormState,
  updateBillAction,
} from "@/app/actions";
import { Button } from "@/components/ui/button";
import { ChipGroup } from "@/components/ui/chip-group";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import type { Messages } from "@/i18n";
import { useScrollToError } from "@/lib/use-scroll-to-error";

type Option = { value: string; label: string };
export type BillInitial = {
  id: string;
  name: string;
  amount: string;
  amountKind: string;
  instrumentId: string;
  categoryId: string;
  belongsTo: string;
  dueDay: string;
  startMonth: string;
  endMonth: string;
};
type Props = {
  thisMonth: string; // AAAA-MM
  categories: Option[];
  belongsTo: Option[] | null;
  methods: Option[];
  defaultMethod: string;
  copy: Messages["bills"];
  errors: Messages["errors"];
  initial?: BillInitial;
};

// Cadastrar ou editar uma conta fixa mensal.
export function BillForm({
  thisMonth,
  categories,
  belongsTo,
  methods,
  defaultMethod,
  copy,
  errors,
  initial,
}: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    initial ? updateBillAction : createBillAction,
    {},
  );
  const formRef = useRef<HTMLFormElement>(null);
  useScrollToError(state, formRef);
  const v = { ...initial, ...state.values };
  const [category, setCategory] = useState(v.categoryId ?? "");
  const [owner, setOwner] = useState(
    v.belongsTo ?? (belongsTo ? "shared" : "me"),
  );
  const [kind, setKind] = useState(v.amountKind ?? "fixed");
  // O meio padrão da conta pode ser de outra pessoa da casa: aí sugere um meu.
  const [method, setMethod] = useState(
    methods.some((x) => x.value === v.instrumentId)
      ? (v.instrumentId as string)
      : defaultMethod,
  );
  const [confirming, setConfirming] = useState(false);
  const err = (f: string) => {
    const code = state.fieldErrors?.[f];
    return code ? errors[code] : undefined;
  };
  return (
    <div className="flex flex-1 flex-col gap-4 pt-4">
      <h1 className="font-display text-[clamp(1.6rem,7.5vw,2rem)] font-bold leading-tight text-ink">
        {initial ? copy.formTitleEdit : copy.formTitleNew}
      </h1>
      <form
        ref={formRef}
        action={action}
        noValidate
        className="flex flex-1 flex-col gap-4"
      >
        {initial ? <input type="hidden" name="id" value={initial.id} /> : null}
        <FormMessage>
          {state.formError ? errors[state.formError] : undefined}
        </FormMessage>
        <Field
          name="name"
          label={copy.name}
          placeholder={copy.namePlaceholder}
          maxLength={60}
          autoComplete="off"
          defaultValue={v.name}
          error={err("name")}
        />
        <ChipGroup
          name="amountKind"
          legend={copy.kind}
          options={[
            { value: "fixed", label: copy.kindFixed },
            { value: "variable", label: copy.kindVariable },
          ]}
          value={kind}
          onChange={setKind}
        />
        <p className="-mt-2 text-xs text-muted">
          {kind === "variable" ? copy.kindVariableHint : copy.kindFixedHint}
        </p>
        <Field
          name="amount"
          label={kind === "variable" ? copy.amountEstimated : copy.amount}
          inputMode="decimal"
          autoComplete="off"
          defaultValue={v.amount}
          error={err("amount")}
        />
        <ChipGroup
          name="categoryId"
          legend={copy.category}
          options={categories}
          value={category}
          onChange={setCategory}
          error={err("categoryId")}
        />
        {methods.length > 0 ? (
          <ChipGroup
            name="instrumentId"
            legend={copy.payFrom}
            options={methods}
            value={method}
            onChange={setMethod}
            error={err("instrumentId")}
          />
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
          name="dueDay"
          label={copy.dueDay}
          hint={copy.dueDayHint}
          inputMode="numeric"
          maxLength={2}
          autoComplete="off"
          placeholder="1–31"
          defaultValue={v.dueDay}
          error={err("dueDay")}
        />
        <Field
          name="startMonth"
          label={copy.startMonth}
          type="month"
          defaultValue={v.startMonth ?? thisMonth}
          error={err("startMonth")}
        />
        <Field
          name="endMonth"
          label={copy.endMonth}
          type="month"
          defaultValue={v.endMonth ?? ""}
          error={err("endMonth")}
        />
        <div className="sticky bottom-0 -mx-5 mt-auto bg-gradient-to-t from-bg via-bg to-bg/0 px-5 pt-6 pb-[max(env(safe-area-inset-bottom),0.25rem)]">
          <Button type="submit" pending={pending}>
            {initial ? copy.saveEdit : copy.save}
          </Button>
        </div>
      </form>
      {initial ? (
        <form action={deleteBillAction} className="pt-1 pb-2">
          <input type="hidden" name="id" value={initial.id} />
          <p className="pb-1 text-xs text-muted">{copy.deleteHint}</p>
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
