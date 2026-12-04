"use client";

import Link from "next/link";
import { useActionState } from "react";
import { type FormState, signUpAction } from "@/app/actions";
import { PasswordField } from "@/components/password-field";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";

export function SignUpForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(
    signUpAction,
    {},
  );
  return (
    <form action={action} noValidate className="flex flex-1 flex-col gap-5">
      <FormMessage>{state.formError}</FormMessage>
      <Field
        name="name"
        label="Como você quer ser chamado?"
        autoComplete="given-name"
        autoCapitalize="words"
        required
        maxLength={60}
        defaultValue={state.values?.name}
        error={state.fieldErrors?.name}
      />
      <Field
        name="email"
        label="E-mail"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        required
        defaultValue={state.values?.email}
        error={state.fieldErrors?.email}
      />
      <PasswordField
        name="password"
        label="Senha"
        autoComplete="new-password"
        hint="Pelo menos 10 caracteres. Uma frase curta funciona bem."
        error={state.fieldErrors?.password}
      />
      <div className="mt-auto flex flex-col gap-3 pt-4">
        <Button type="submit" pending={pending}>
          Criar conta
        </Button>
        <p className="text-center text-sm text-muted">
          Já tem conta?{" "}
          <Link
            href="/entrar"
            className="font-semibold text-primary underline-offset-4 hover:underline"
          >
            Entrar
          </Link>
        </p>
      </div>
    </form>
  );
}
