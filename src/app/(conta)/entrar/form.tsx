"use client";

import { useActionState } from "react";
import { type FormState, signInAction } from "@/app/actions";
import { NextField, NextLink } from "@/components/next-param";
import { PasswordField } from "@/components/password-field";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import type { Messages } from "@/i18n";

type Props = {
  copy: Messages["signIn"];
  common: Messages["common"];
  errors: Messages["errors"];
  forgot: string | null; // texto do link "esqueci a senha"; null sem e-mail configurado
};

export function SignInForm({ copy, common, errors, forgot }: Props) {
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
      <NextField />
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
      {forgot ? (
        <NextLink
          href="/esqueci-senha"
          className="-mt-2 self-start text-sm font-semibold text-primary underline-offset-4 hover:underline"
        >
          {forgot}
        </NextLink>
      ) : null}
      <div className="mt-auto flex flex-col gap-3 pt-4">
        <Button type="submit" pending={pending}>
          {copy.submit}
        </Button>
        <p className="text-center text-sm text-muted">
          {copy.noAccount}{" "}
          <NextLink
            href="/cadastrar"
            className="font-semibold text-primary underline-offset-4 hover:underline"
          >
            {copy.signUpLink}
          </NextLink>
        </p>
      </div>
    </form>
  );
}
