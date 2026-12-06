"use client";

import { useActionState, useState } from "react";
import { deleteAccountAction, type FormState } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { fill, type Messages } from "@/i18n";

type Props = { copy: Messages["deleteAccount"]; errors: Messages["errors"] };

export function DeleteAccountForm({ copy, errors }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    deleteAccountAction,
    {},
  );
  const [typed, setTyped] = useState("");
  const [armed, setArmed] = useState(false);
  const ready = typed.trim() === copy.word;
  const code = state.fieldErrors?.confirm;
  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      <FormMessage>
        {state.formError ? errors[state.formError] : undefined}
      </FormMessage>
      <Field
        name="confirm"
        label={fill(copy.confirmLabel, { word: copy.word })}
        autoComplete="off"
        autoCapitalize="characters"
        value={typed}
        onChange={(e) => {
          setTyped(e.target.value);
          setArmed(false);
        }}
        error={code ? fill(errors[code], {}) : undefined}
      />
      {armed && ready ? (
        <Button
          key="confirmar"
          type="submit"
          pending={pending}
          variant="ghost"
          className="!text-danger"
        >
          {copy.confirmSubmit}
        </Button>
      ) : (
        <Button
          key="armar"
          variant="ghost"
          className="!text-danger"
          disabled={!ready}
          onClick={() => setArmed(true)}
        >
          {copy.submit}
        </Button>
      )}
    </form>
  );
}
