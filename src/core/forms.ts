import { z } from "zod";
import type { ErrorCode } from "@/core/i18n";

export type FormResult<T, F extends string> =
  | { ok: true; data: T }
  | {
      ok: false;
      fieldErrors: Partial<Record<F, ErrorCode>>;
      values: Partial<Record<F, string>>;
    };
export const text = (f: FormData, key: string) => {
  const v = f.get(key);
  return typeof v === "string" ? v : "";
};
export const code = (c: ErrorCode) => ({ error: c });
export const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email(code("email.invalid")));
const signUpSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, code("name.required"))
    .max(60, code("name.tooLong")),
  email,
  password: z
    .string()
    .min(10, code("password.tooShort"))
    .max(128, code("password.tooLong")),
});
const signInSchema = z.object({
  email,
  password: z.string().min(1, code("password.required")),
});
const startSchema = z.discriminatedUnion(
  "kind",
  [
    z.object({ kind: z.literal("individual") }),
    z.object({
      kind: z.literal("family"),
      name: z
        .string()
        .trim()
        .min(1, code("family.required"))
        .max(80, code("family.tooLong")),
    }),
  ],
  code("kind.required"),
);
export function run<S extends z.ZodType, F extends string>(
  schema: S,
  form: FormData,
  fields: readonly F[],
  keep: readonly F[],
): FormResult<z.infer<S>, F> {
  const raw = Object.fromEntries(fields.map((k) => [k, text(form, k)]));
  const parsed = schema.safeParse(raw);
  if (parsed.success) return { ok: true, data: parsed.data };
  const fieldErrors: Partial<Record<F, ErrorCode>> = {};
  for (const issue of parsed.error.issues) {
    const key = (issue.path[0] ?? fields[0]) as F;
    fieldErrors[key] ??= issue.message as ErrorCode;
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
export const parseStart = (f: FormData) =>
  run(startSchema, f, ["kind", "name"], ["kind", "name"]);
// /convite/ + 43-char token (32 bytes, base64url)
const INVITE_PATH = /^\/convite\/[A-Za-z0-9_-]{43}$/;
export function afterSignUpPath(value: string | null | undefined): string {
  const next = safeNext(value);
  return INVITE_PATH.test(next) ? next : "/comecar";
}
// Only paths under /app. Blocks //evil.com and absolute URLs.
export function safeNext(value: string | null | undefined): string {
  if (!value?.startsWith("/") || value.startsWith("//")) return "/app";
  if (value.includes("\\")) return "/app";
  if (INVITE_PATH.test(value)) return value;
  if (
    value !== "/app" &&
    !value.startsWith("/app/") &&
    !value.startsWith("/app?")
  ) {
    return "/app";
  }
  return value;
}
export function parsePeople(
  form: FormData,
): FormResult<{ names: string[] }, "names"> {
  const names = form
    .getAll("names")
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .filter((v) => v.length > 0);
  const fail = (code: ErrorCode) => ({
    ok: false as const,
    fieldErrors: { names: code },
    values: { names: names.join("\n") },
  });
  if (names.length === 0) return fail("people.required");
  if (names.length > 8) return fail("people.tooMany");
  if (names.some((n) => n.length > 60)) return fail("people.tooLong");
  return { ok: true, data: { names } };
}
// Small PNG, JPEG or WebP data URLs only. No SVG, it can carry scripts.
export const MAX_AVATAR_CHARS = 60_000;
const avatarPattern = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;
export type ProfileData = { name: string; avatar: string };
type ProfileField = "name" | "avatar";
export function parseProfile(
  form: FormData,
): FormResult<ProfileData, ProfileField> {
  const name = text(form, "name").trim().replace(/\s+/g, " ");
  const avatar = text(form, "avatar");
  const fieldErrors: Partial<Record<ProfileField, ErrorCode>> = {};
  if (name.length < 1 || name.length > 60) fieldErrors.name = "profile.name";
  const photo = avatar !== "keep" && avatar !== "remove";
  if (
    photo &&
    (avatar.length > MAX_AVATAR_CHARS || !avatarPattern.test(avatar))
  )
    fieldErrors.avatar = "profile.avatar";
  if (Object.keys(fieldErrors).length > 0)
    return { ok: false, fieldErrors, values: { name } };
  return { ok: true, data: { name, avatar } };
}
const resetSchema = z.object({
  token: z.string().min(10, code("password.required")),
  password: z
    .string()
    .min(10, code("password.tooShort"))
    .max(128, code("password.tooLong")),
});
export const parseReset = (f: FormData) =>
  run(resetSchema, f, ["token", "password"], []);
const forgotSchema = z.object({ email });
export const parseForgot = (f: FormData) =>
  run(forgotSchema, f, ["email"], ["email"]);
