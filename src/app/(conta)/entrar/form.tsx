"use client";

import Link from "next/link";
import { useActionState } from "react";
import { type FormState, signInAction } from "@/app/actions";
import { PasswordField } from "@/components/password-field";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";

export function SignInForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    signInAction,
    {},
  );
  return (
    <form action={action} noValidate className="flex flex-1 flex-col gap-5">
      <input type="hidden" name="next" value={next ?? ""} />
      <FormMessage>{state.formError}</FormMessage>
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
        autoComplete="current-password"
        error={state.fieldErrors?.password}
      />
      <div className="mt-auto flex flex-col gap-3 pt-4">
        <Button type="submit" pending={pending}>
          Entrar
        </Button>
        <p className="text-center text-sm text-muted">
          Ainda não tem conta?{" "}
          <Link
            href="/cadastrar"
            className="font-semibold text-primary underline-offset-4 hover:underline"
          >
            Criar conta
          </Link>
        </p>
      </div>
    </form>
  );
}
