"use client";

import { useActionState, useState } from "react";
import { type FormState, startAction } from "@/app/actions";
import { Mascot } from "@/components/mascot";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { fill, type Messages } from "@/i18n";

type Kind = "individual" | "family";
type Props = {
  firstName: string;
  copy: Messages["start"];
  errors: Messages["errors"];
};

// Dois passos no mesmo formulário: (1) sozinho ou em família; (2) só para família,
// o nome. Sozinho termina no primeiro passo.
export function StartForm({ firstName, copy, errors }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    startAction,
    {},
  );
  const initialKind = (state.values?.kind as Kind | undefined) ?? null;
  const [kind, setKind] = useState<Kind | null>(initialKind);
  const [step, setStep] = useState<1 | 2>(initialKind === "family" ? 2 : 1);
  const kindError = state.fieldErrors?.kind
    ? errors[state.fieldErrors.kind]
    : undefined;
  const nameError = state.fieldErrors?.name
    ? errors[state.fieldErrors.name]
    : undefined;

  const options: {
    value: Kind;
    label: string;
    hint: string;
    pose: "padrao" | "celebrando";
  }[] = [
    {
      value: "individual",
      label: copy.individualLabel,
      hint: copy.individualHint,
      pose: "padrao",
    },
    {
      value: "family",
      label: copy.familyLabel,
      hint: copy.familyHint,
      pose: "celebrando",
    },
  ];

  return (
    <form
      action={action}
      noValidate
      className="flex flex-1 flex-col gap-[clamp(0.75rem,2.5dvh,1.25rem)]"
    >
      <input type="hidden" name="kind" value={kind ?? ""} />
      <FormMessage>
        {state.formError ? errors[state.formError] : undefined}
      </FormMessage>

      {step === 1 ? (
        <>
          <header className="flex flex-col gap-2 pt-[clamp(0.75rem,4dvh,2rem)] animate-rise">
            <p className="text-base font-semibold text-muted">
              {fill(copy.greeting, { name: firstName })}
            </p>
            <h1 className="font-display text-3xl font-bold leading-tight text-ink">
              {copy.kindTitle}
            </h1>
          </header>
          <fieldset
            className="flex flex-col gap-3"
            aria-describedby={kindError ? "kind-erro" : undefined}
          >
            <legend className="sr-only">{copy.kindLegend}</legend>
            {options.map((o, i) => (
              <label
                key={o.value}
                style={{ animationDelay: `${80 + i * 60}ms` }}
                className="flex min-h-[clamp(4.5rem,14dvh,6rem)] cursor-pointer items-center gap-4 rounded-2xl border-2 border-b-4 border-line bg-surface p-4 transition-[transform,border-color] duration-150 animate-rise active:translate-y-0.5 has-checked:border-primary has-checked:bg-primary/5 has-focus-visible:outline-3 has-focus-visible:outline-brand-leaf motion-reduce:transition-none"
              >
                <input
                  type="radio"
                  name="kind-choice"
                  value={o.value}
                  checked={kind === o.value}
                  onChange={() => setKind(o.value)}
                  className="sr-only"
                />
                <Mascot pose={o.pose} size={56} />
                <span className="flex flex-col gap-1">
                  <span className="font-display text-lg font-bold text-ink">
                    {o.label}
                  </span>
                  <span className="text-sm text-muted [@media(max-height:600px)]:text-xs">
                    {o.hint}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
          {kindError ? (
            <p id="kind-erro" className="text-sm text-danger">
              {kindError}
            </p>
          ) : null}
          <div className="mt-auto pt-4">
            {kind === "family" ? (
              <Button onClick={() => setStep(2)} disabled={!kind}>
                {copy.next}
              </Button>
            ) : (
              <Button type="submit" pending={pending} disabled={!kind}>
                {kind === "individual" ? copy.submitIndividual : copy.next}
              </Button>
            )}
          </div>
        </>
      ) : (
        <>
          <header className="flex flex-col gap-3 pt-[clamp(0.75rem,4dvh,2rem)] animate-rise">
            <Mascot pose="celebrando" size={88} fluid="h-[min(12dvh,104px)]" />
            <h1 className="font-display text-3xl font-bold leading-tight text-ink">
              {copy.familyTitle}
            </h1>
          </header>
          <Field
            name="name"
            label={copy.familyName}
            placeholder={copy.familyPlaceholder}
            autoComplete="off"
            autoCapitalize="words"
            required
            maxLength={80}
            defaultValue={state.values?.name}
            error={nameError}
            hint={copy.familyHintText}
          />
          <div className="mt-auto flex flex-col gap-3 pt-4">
            <Button type="submit" pending={pending}>
              {copy.submitFamily}
            </Button>
            <Button
              variant="ghost"
              onClick={() => setStep(1)}
              disabled={pending}
            >
              {copy.back}
            </Button>
          </div>
        </>
      )}
    </form>
  );
}
