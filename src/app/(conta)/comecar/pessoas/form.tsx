"use client";

import { useActionState, useId, useState } from "react";
import { type FormState, peopleAction } from "@/app/actions";
import { Mascot } from "@/components/mascot";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import type { Messages } from "@/i18n";

type Props = { copy: Messages["people"]; errors: Messages["errors"] };

// Lista de nomes que cresce: cada campo vai como "names" no mesmo formulário.
export function PeopleForm({ copy, errors }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    peopleAction,
    {},
  );
  const initial = state.values?.names?.split("\n").filter(Boolean) ?? [""];
  const [rows, setRows] = useState(() =>
    initial.map((v, i) => ({ key: i, value: v })),
  );
  const [nextKey, setNextKey] = useState(initial.length);
  const base = useId();
  const error = state.fieldErrors?.names
    ? errors[state.fieldErrors.names]
    : undefined;

  return (
    <form
      action={action}
      noValidate
      className="flex flex-1 flex-col gap-[clamp(0.75rem,2.5dvh,1.25rem)]"
    >
      <header className="flex flex-col gap-3 pt-[clamp(0.75rem,4dvh,2rem)] animate-rise">
        <Mascot pose="celebrando" size={88} fluid="h-[min(12dvh,104px)]" />
        <h1 className="font-display text-3xl font-bold leading-tight text-ink">
          {copy.title}
        </h1>
        <p className="text-base text-muted">{copy.lead}</p>
      </header>
      <FormMessage>
        {state.formError ? errors[state.formError] : undefined}
      </FormMessage>
      <div
        className="flex flex-col gap-3"
        aria-describedby={error ? `${base}-erro` : undefined}
      >
        {rows.map((row, i) => (
          <div key={row.key} className="flex items-end gap-2 animate-rise">
            <div className="flex flex-1 flex-col gap-1.5">
              <label
                htmlFor={`${base}-${row.key}`}
                className="text-sm font-semibold text-ink"
              >
                {copy.nameLabel}
              </label>
              <input
                id={`${base}-${row.key}`}
                name="names"
                defaultValue={row.value}
                placeholder={i === 0 ? copy.namePlaceholder : undefined}
                autoComplete="off"
                autoCapitalize="words"
                maxLength={60}
                aria-invalid={error ? true : undefined}
                className="min-h-12 w-full rounded-xl border-2 border-line bg-surface px-4 text-base text-ink placeholder:text-muted/70 focus-visible:border-primary focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-brand-leaf/40 aria-invalid:border-danger"
              />
            </div>
            {rows.length > 1 ? (
              <button
                type="button"
                onClick={() =>
                  setRows((r) => r.filter((x) => x.key !== row.key))
                }
                className="min-h-12 rounded-full px-3 text-sm font-semibold text-muted hover:text-danger focus-visible:outline-3 focus-visible:outline-brand-leaf"
              >
                {copy.remove}
              </button>
            ) : null}
          </div>
        ))}
        {rows.length < 8 ? (
          <Button
            variant="secondary"
            onClick={() => {
              setRows((r) => [...r, { key: nextKey, value: "" }]);
              setNextKey((k) => k + 1);
            }}
          >
            + {copy.add}
          </Button>
        ) : null}
        {error ? (
          <p id={`${base}-erro`} className="text-sm text-danger">
            {error}
          </p>
        ) : null}
      </div>
      <div className="mt-auto pt-4">
        <Button type="submit" pending={pending}>
          {copy.submit}
        </Button>
      </div>
    </form>
  );
}
