"use client";

import Link from "next/link";
import { useActionState } from "react";
import { type FormState, signInAction } from "@/app/actions";
import { PasswordField } from "@/components/password-field";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import type { Messages } from "@/i18n";

type Props = {
  next?: string;
  copy: Messages["signIn"];
  common: Messages["common"];
  errors: Messages["errors"];
};

export function SignInForm({ next, copy, common, errors }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    signInAction,
    {},
  );
  const err = (k: string) => {
    const c = state.fieldErrors?.[k];
    return c ? errors[c] : undefined;
  };
  return (
    <form
      action={action}
      noValidate
      className="flex flex-1 flex-col gap-[clamp(0.75rem,2.5dvh,1.25rem)]"
    >
      <input type="hidden" name="next" value={next ?? ""} />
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
        error={err("email")}
      />
      <PasswordField
        name="password"
        label={copy.password}
        autoComplete="current-password"
        showLabel={common.showPassword}
        hideLabel={common.hidePassword}
        error={err("password")}
      />
      <div className="mt-auto flex flex-col gap-3 pt-4">
        <Button type="submit" pending={pending}>
          {copy.submit}
        </Button>
        <p className="text-center text-sm text-muted">
          {copy.noAccount}{" "}
          <Link
            href="/cadastrar"
            className="font-semibold text-primary underline-offset-4 hover:underline"
          >
            {copy.signUpLink}
          </Link>
        </p>
      </div>
    </form>
  );
}
