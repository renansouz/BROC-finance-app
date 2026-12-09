"use client";

import { useActionState } from "react";
import type { FormState } from "@/core/action-kit";
import { resetPasswordAction } from "@/core/actions";
import type { Messages } from "@/core/i18n";
import { Button } from "@/ui/button";
import { FormMessage } from "@/ui/form-message";
import { PasswordField } from "@/ui/password-field";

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
  const code = state.fieldErrors?.password ?? state.fieldErrors?.token;
  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <FormMessage>
        {state.formError ? errors[state.formError] : undefined}
      </FormMessage>
      <PasswordField
        name="password"
        label={copy.password}
        hint={copy.passwordHint}
        autoComplete="new-password"
        showLabel={common.showPassword}
        hideLabel={common.hidePassword}
        error={code ? errors[code] : undefined}
      />
      <Button type="submit" pending={pending}>
        {copy.submit}
      </Button>
    </form>
  );
}
