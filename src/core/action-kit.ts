import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/core/auth/server";
import { getDb } from "@/core/db/client";
import { onboardingStep } from "@/core/households/service";
import type { ErrorCode } from "@/core/i18n";
import { stepPath } from "./onboarding";

export type FormState = {
  fieldErrors?: Partial<Record<string, ErrorCode>>;
  formError?: ErrorCode;
  values?: Record<string, string | undefined>;
};
// Log the error type only, never emails or passwords.
export function logUnexpected(where: string, err: unknown) {
  console.error(`[${where}]`, err instanceof Error ? err.name : typeof err);
}
// The household always comes from the session, never from the form.
export async function sessionHouse(expected: "people" | "payment" | "done") {
  const h = await headers();
  const session = await getAuth().api.getSession({ headers: h });
  if (!session) redirect("/entrar");
  const current = await onboardingStep(getDb(), session.user.id);
  if (current.step !== expected) redirect(stepPath(current.step));
  return current.house;
}
