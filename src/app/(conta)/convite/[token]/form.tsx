"use client";

import { useActionState } from "react";
import { acceptInviteAction, type FormState } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import type { Messages } from "@/i18n";

type Props = {
  token: string;
  copy: Messages["invite"];
  errors: Messages["errors"];
};

export function AcceptForm({ token, copy, errors }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    acceptInviteAction,
    {},
  );
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="token" value={token} />
      <FormMessage>
        {state.formError ? errors[state.formError] : undefined}
      </FormMessage>
      <Button type="submit" pending={pending}>
        {copy.accept}
      </Button>
    </form>
  );
}
