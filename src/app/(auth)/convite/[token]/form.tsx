"use client";

import { useActionState } from "react";
import type { FormState } from "@/core/action-kit";
import { acceptInviteAction } from "@/core/actions";
import type { Messages } from "@/core/i18n";
import { Button } from "@/ui/button";
import { FormMessage } from "@/ui/form-message";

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
