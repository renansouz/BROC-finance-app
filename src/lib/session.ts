import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { withUser } from "@/db/with-user";
import { withWorkspace } from "@/db/with-workspace";
import {
  listMyHouses,
  listPeople,
  onboardingStep,
} from "@/domain/households/service";
import { getAuth } from "@/lib/auth-server";

export type CurrentUser = { id: string; name: string };

// A sessão de verdade, conferida no banco. O primeiro await é sempre headers():
// assim o Next sabe que a página é dinâmica antes de getAuth() ler o segredo (S-62).
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const h = await headers();
  const session = await getAuth().api.getSession({ headers: h });
  if (!session) return null;
  return { id: session.user.id, name: session.user.name };
}

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/entrar");
  return user;
}

export function housesOf(userId: string) {
  return withUser(getDb(), userId, (tx) => listMyHouses(tx));
}

export function firstName(name: string) {
  return name.trim().split(/\s+/)[0] ?? name;
}

export function currentStep(userId: string) {
  return onboardingStep(getDb(), userId);
}

export function peopleOf(workspaceId: string) {
  return withWorkspace(getDb(), workspaceId, (tx) => listPeople(tx));
}
