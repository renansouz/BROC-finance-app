"use client";

import { useActionState, useRef, useState } from "react";
import {
  createIncomeAction,
  deleteIncomeAction,
  type FormState,
  updateIncomeAction,
} from "@/app/actions";
import { Button } from "@/components/ui/button";
import { ChipGroup } from "@/components/ui/chip-group";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import type { Messages } from "@/i18n";
import { useScrollToError } from "@/lib/use-scroll-to-error";

type Option = { value: string; label: string };
export type IncomeInitial = {
  id: string;
  name: string;
  amount: string;
  belongsTo: string;
  receiveDay: string;
  startMonth: string;
  endMonth: string;
};
type Props = {
  thisMonth: string; // AAAA-MM
  belongsTo: Option[] | null;
  copy: Messages["income"];
  errors: Messages["errors"];
  initial?: IncomeInitial;
};

// Cadastrar ou editar uma receita prevista.
export function IncomeForm({
  thisMonth,
  belongsTo,
  copy,
  errors,
  initial,
}: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    initial ? updateIncomeAction : createIncomeAction,
    {},
  );
  const formRef = useRef<HTMLFormElement>(null);
  useScrollToError(state, formRef);
  const v = { ...initial, ...state.values };
  const [owner, setOwner] = useState(v.belongsTo ?? "me");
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
        <Field
          name="amount"
          label={copy.amount}
          inputMode="decimal"
          autoComplete="off"
          defaultValue={v.amount}
          error={err("amount")}
        />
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
          name="receiveDay"
          label={copy.receiveDay}
          hint={copy.receiveDayHint}
          inputMode="numeric"
          maxLength={2}
          autoComplete="off"
          placeholder="1–31"
          defaultValue={v.receiveDay}
          error={err("receiveDay")}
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
        <form action={deleteIncomeAction} className="pt-1 pb-2">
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
