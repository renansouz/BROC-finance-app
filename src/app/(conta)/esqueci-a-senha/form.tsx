"use client";

import Link from "next/link";
import { useActionState } from "react";
import { type ForgotState, forgotPasswordAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import type { Messages } from "@/i18n";

type Props = { copy: Messages["forgot"]; errors: Messages["errors"] };

export function ForgotForm({ copy, errors }: Props) {
  const [state, action, pending] = useActionState<ForgotState, FormData>(
    forgotPasswordAction,
    {},
  );
  if (state.sent)
    return (
      <div className="flex flex-col gap-4">
        <p
          role="status"
          className="rounded-2xl border-2 border-primary/30 bg-primary/10 px-4 py-3 text-base text-ink"
        >
          {copy.sent}
        </p>
        <Link
          href="/entrar"
          className="min-h-11 text-center text-sm font-semibold text-primary underline-offset-4 hover:underline"
        >
          {copy.back}
        </Link>
      </div>
    );
  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      <FormMessage>
        {state.formError ? errors[state.formError] : undefined}
      </FormMessage>
      <Field
        name="email"
        label={copy.email}
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        required
        defaultValue={state.values?.email}
        error={
          state.fieldErrors?.email ? errors[state.fieldErrors.email] : undefined
        }
      />
      <Button type="submit" pending={pending}>
        {copy.submit}
      </Button>
      <Link
        href="/entrar"
        className="min-h-11 text-center text-sm font-semibold text-primary underline-offset-4 hover:underline"
      >
        {copy.back}
      </Link>
    </form>
  );
}
