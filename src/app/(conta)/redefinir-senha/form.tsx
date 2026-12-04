"use client";

import { useActionState } from "react";
import { type FormState, resetPasswordAction } from "@/app/actions";
import { PasswordField } from "@/components/password-field";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import type { Messages } from "@/i18n";

type Props = {
  token: string;
  copy: Messages["reset"];
  common: Messages["common"];
  errors: Messages["errors"];
};

export function ResetForm({ token, copy, common, errors }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    resetPasswordAction,
    {},
  );
  const tokenError = state.fieldErrors?.token;
  const pwError = state.fieldErrors?.password;
  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <FormMessage>
        {tokenError
          ? errors[tokenError]
          : state.formError
            ? errors[state.formError]
            : undefined}
      </FormMessage>
      <PasswordField
        name="password"
        label={copy.password}
        autoComplete="new-password"
        showLabel={common.showPassword}
        hideLabel={common.hidePassword}
        error={pwError ? errors[pwError] : undefined}
      />
      <Button type="submit" pending={pending}>
        {copy.submit}
      </Button>
    </form>
  );
}
