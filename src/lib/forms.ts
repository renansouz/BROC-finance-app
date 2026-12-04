import { z } from "zod";

// Validação dos formulários de entrada. Roda no servidor (server actions) e as
// mensagens já saem em português para a tela. A senha nunca volta para o formulário.

export type FormResult<T, F extends string> =
  | { ok: true; data: T }
  | {
      ok: false;
      fieldErrors: Partial<Record<F, string>>;
      values: Partial<Record<F, string>>;
    };

const text = (f: FormData, key: string) => {
  const v = f.get(key);
  return typeof v === "string" ? v : "";
};

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: "Escreva um e-mail válido." }));

const newPassword = z
  .string()
  .min(10, { error: "A senha precisa ter pelo menos 10 caracteres." })
  .max(128, { error: "A senha pode ter no máximo 128 caracteres." });

const signUpSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: "Diga como quer ser chamado." })
    .max(60, { error: "Use até 60 caracteres." }),
  email,
  password: newPassword,
});

const signInSchema = z.object({
  email,
  password: z.string().min(1, { error: "Digite a sua senha." }),
});

const houseSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: "Dê um nome para a casa." })
    .max(80, { error: "Use até 80 caracteres." }),
});

function run<S extends z.ZodObject, F extends string & keyof z.infer<S>>(
  schema: S,
  form: FormData,
  fields: readonly F[],
  keep: readonly F[],
): FormResult<z.infer<S>, F> {
  const raw = Object.fromEntries(fields.map((k) => [k, text(form, k)]));
  const parsed = schema.safeParse(raw);
  if (parsed.success) return { ok: true, data: parsed.data };
  const fieldErrors: Partial<Record<F, string>> = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path[0] as F;
    fieldErrors[key] ??= issue.message;
  }
  const values = Object.fromEntries(keep.map((k) => [k, raw[k]])) as Partial<
    Record<F, string>
  >;
  return { ok: false, fieldErrors, values };
}

export const parseSignUp = (f: FormData) =>
  run(signUpSchema, f, ["name", "email", "password"], ["name", "email"]);

export const parseSignIn = (f: FormData) =>
  run(signInSchema, f, ["email", "password"], ["email"]);

export const parseHouse = (f: FormData) =>
  run(houseSchema, f, ["name"], ["name"]);

// Para onde voltar depois de entrar. Só caminhos do próprio app: nada de outro
// site (//golpe.com, https://...) nem de telas fora de /app.
export function safeNext(value: string | null | undefined): string {
  if (!value?.startsWith("/") || value.startsWith("//")) return "/app";
  if (value.includes("\\")) return "/app";
  if (
    value !== "/app" &&
    !value.startsWith("/app/") &&
    !value.startsWith("/app?")
  ) {
    return "/app";
  }
  return value;
}
