"use client";

import { useActionState } from "react";
import { createHouseAction, type FormState } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";

export function CreateHouseForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(
    createHouseAction,
    {},
  );
  return (
    <form action={action} noValidate className="flex flex-1 flex-col gap-5">
      <FormMessage>{state.formError}</FormMessage>
      <Field
        name="name"
        label="Nome da casa"
        placeholder="Ex.: Nossa casa"
        autoComplete="off"
        autoCapitalize="sentences"
        required
        maxLength={80}
        defaultValue={state.values?.name}
        error={state.fieldErrors?.name}
        hint="Dá para mudar depois."
      />
      <div className="mt-auto pt-4">
        <Button type="submit" pending={pending}>
          Criar casa
        </Button>
      </div>
    </form>
  );
}
