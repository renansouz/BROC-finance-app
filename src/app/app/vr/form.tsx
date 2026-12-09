"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/core/action-kit";
import type { Messages } from "@/core/i18n";
import { benefitCreditAction } from "@/modules/finance/actions";
import { Button } from "@/ui/button";
import { ChipGroup } from "@/ui/chip-group";
import { Field } from "@/ui/field";
import { FormMessage } from "@/ui/form-message";

type Props = {
  today: string;
  options: { value: string; label: string }[];
  copy: Messages["vr"];
  errors: Messages["errors"];
};

// The key is created on open, so a double tap saves one top-up.
export function CreditForm({ today, options, copy, errors }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    benefitCreditAction,
    {},
  );
  const [key] = useState(() => crypto.randomUUID());
  const [which, setWhich] = useState(
    state.values?.instrumentId ?? options[0]?.value ?? "",
  );
  const err = (f: string) => {
    const code = state.fieldErrors?.[f];
    return code ? errors[code] : undefined;
  };
  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      <input type="hidden" name="key" value={key} />
      <FormMessage>
        {state.formError ? errors[state.formError] : undefined}
      </FormMessage>
      {options.length > 1 ? (
        <ChipGroup
          name="instrumentId"
          legend={copy.which}
          options={options}
          value={which}
          onChange={setWhich}
          error={err("instrumentId")}
        />
      ) : (
        <input type="hidden" name="instrumentId" value={options[0]?.value} />
      )}
      <Field
        name="amount"
        label={copy.amount}
        inputMode="decimal"
        autoComplete="off"
        defaultValue={state.values?.amount}
        error={err("amount")}
      />
      <Field
        name="date"
        label={copy.date}
        type="date"
        max={today}
        defaultValue={state.values?.date ?? today}
        error={err("date")}
      />
      <p className="text-sm text-muted">{copy.hint}</p>
      <Button type="submit" pending={pending}>
        {copy.submit}
      </Button>
    </form>
  );
}
