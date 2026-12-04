import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { withUser } from "@/db/with-user";
import { withWorkspace } from "@/db/with-workspace";
import { listStatements } from "@/domain/credit/statements";
import { getExpense, listMonth } from "@/domain/expenses/service";
import {
  listCategories,
  listMyHouses,
  listPeople,
  onboardingStep,
} from "@/domain/households/service";
import { listMyPaymentMethods } from "@/domain/payments/service";
import { getAuth } from "@/lib/auth-server";
import { toCalendarDate } from "@/lib/dates";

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

type House = { workspaceId: string; memberId: string; timezone: string };

// Tudo o que a tela de lançar precisa, numa transação só da casa.
export function expenseFormData(house: House) {
  return withWorkspace(getDb(), house.workspaceId, async (tx) => ({
    methods: await listMyPaymentMethods(tx, house.memberId),
    categories: await listCategories(tx),
    people: await listPeople(tx),
  }));
}

export function monthOf(house: House, month: string) {
  return withWorkspace(getDb(), house.workspaceId, (tx) =>
    listMonth(tx, month),
  );
}

// "Hoje" no fuso da casa, não no do servidor.
export function todayIn(house: House) {
  return toCalendarDate(new Date(), house.timezone);
}

export function expenseToEdit(house: House, id: string) {
  return withWorkspace(getDb(), house.workspaceId, (tx) =>
    getExpense(tx, house.memberId, id),
  );
}

export function statementsFrom(house: House, fromDate: string) {
  return withWorkspace(getDb(), house.workspaceId, (tx) =>
    listStatements(tx, fromDate),
  );
}
