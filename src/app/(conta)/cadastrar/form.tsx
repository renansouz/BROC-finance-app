"use client";

import { useActionState } from "react";
import { type FormState, signUpAction } from "@/app/actions";
import { NextField, NextLink } from "@/components/next-param";
import { PasswordField } from "@/components/password-field";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import type { Messages } from "@/i18n";

type Props = {
  copy: Messages["signUp"];
  common: Messages["common"];
  errors: Messages["errors"];
  recovery: boolean; // há "esqueci a senha" (e-mail configurado)
};

export function SignUpForm({ copy, common, errors, recovery }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    signUpAction,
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
      <NextField />
      <FormMessage>
        {state.formError ? errors[state.formError] : undefined}
      </FormMessage>
      <Field
        name="name"
        label={copy.name}
        autoComplete="given-name"
        autoCapitalize="words"
        required
        maxLength={60}
        defaultValue={state.values?.name}
        error={err("name")}
      />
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
        autoComplete="new-password"
        showLabel={common.showPassword}
        hideLabel={common.hidePassword}
        hint={
          recovery
            ? copy.passwordHint
            : `${copy.passwordHint} ${copy.noRecovery}`
        }
        error={err("password")}
      />
      <div className="mt-auto flex flex-col gap-3 pt-4">
        <Button type="submit" pending={pending}>
          {copy.submit}
        </Button>
        <p className="text-center text-sm text-muted">
          {copy.hasAccount}{" "}
          <NextLink
            href="/entrar"
            className="font-semibold text-primary underline-offset-4 hover:underline"
          >
            {copy.signInLink}
          </NextLink>
        </p>
      </div>
    </form>
  );
}
