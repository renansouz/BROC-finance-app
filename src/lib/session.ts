import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { withUser } from "@/db/with-user";
import { withWorkspace } from "@/db/with-workspace";
import { listBenefitCredits, listMyBenefits } from "@/domain/benefits/service";
import { ensureBillsIn, getBill, listBills } from "@/domain/bills/service";
import { listStatements } from "@/domain/credit/statements";
import { getExpense, listMonth } from "@/domain/expenses/service";
import {
  listCategories,
  listMyHouses,
  listPeople,
  onboardingStep,
} from "@/domain/households/service";
import { listImports } from "@/domain/imports/service";
import {
  ensureIncomesIn,
  getIncome,
  listIncomes,
} from "@/domain/income/service";
import { listOpenInvites } from "@/domain/invites/service";
import {
  listMyPaymentMethods,
  listPaymentMethods,
} from "@/domain/payments/service";
import { monthSummary } from "@/domain/reports/month";
import { computeStreak, reminderFor } from "@/domain/streak/rules";
import { recordingDays } from "@/domain/streak/service";
import { getAuth } from "@/lib/auth-server";
import { addMonths, toCalendarDate } from "@/lib/dates";

export type CurrentUser = {
  id: string;
  name: string;
  image: string | null;
};

// A sessão de verdade, conferida no banco. O primeiro await é sempre headers():
// assim o Next sabe que a página é dinâmica antes de getAuth() ler o segredo.
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const h = await headers();
  const session = await getAuth().api.getSession({ headers: h });
  if (!session) return null;
  return {
    id: session.user.id,
    name: session.user.name,
    image: session.user.image ?? null,
  };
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

// "Pago com" padrão de uma conta nova: Pix da pessoa; se não tiver, o primeiro meio.
export function defaultBillMethod(
  methods: { instrumentId: string; instrumentType: string }[],
) {
  return (
    methods.find((x) => x.instrumentType === "pix")?.instrumentId ??
    methods[0]?.instrumentId ??
    ""
  );
}

// Sequência de dias anotando de quem está logado, no fuso da casa.
export async function streakOf(house: House, today: string) {
  const days = await withWorkspace(getDb(), house.workspaceId, (tx) =>
    recordingDays(tx, house.memberId, house.timezone),
  );
  return reminderFor(computeStreak(days, today), days.length > 0);
}

export function categoriesOf(workspaceId: string) {
  return withWorkspace(getDb(), workspaceId, (tx) => listCategories(tx));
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

// Contas de onde sai o dinheiro de um pagamento: corrente e dinheiro, uma por conta.
export function payingAccounts(house: House) {
  return withWorkspace(getDb(), house.workspaceId, async (tx) => {
    const all = await listPaymentMethods(tx);
    const seen = new Map<string, string>();
    for (const m of all) {
      if (
        (m.accountType === "checking" || m.accountType === "cash") &&
        !seen.has(m.accountId)
      )
        seen.set(m.accountId, m.name);
    }
    return [...seen].map(([accountId, name]) => ({ accountId, name }));
  });
}

// Previsto do mês atual e do seguinte; gera o que falta antes de ler (idempotente).
export function billsFor(house: House, today: string) {
  const first = today.slice(0, 7);
  const next = addMonths(`${first}-01`, 1).slice(0, 7);
  return withWorkspace(getDb(), house.workspaceId, async (tx) => {
    await ensureBillsIn(tx, house.workspaceId, today);
    return {
      current: await listBills(tx, first),
      next: await listBills(tx, next),
    };
  });
}

export function billToEdit(house: House, id: string) {
  return withWorkspace(getDb(), house.workspaceId, (tx) =>
    getBill(tx, house.memberId, id),
  );
}

// O Resumo gera o previsto (contas e receitas) até o mês pedido antes de ler: assim
// os números não dependem de ter aberto a tela de Contas antes.
export function summaryOf(house: House, month: string) {
  const today = todayIn(house);
  return withWorkspace(getDb(), house.workspaceId, async (tx) => {
    await ensureBillsIn(tx, house.workspaceId, today, month);
    await ensureIncomesIn(tx, house.workspaceId, today, month);
    return monthSummary(tx, month, today);
  });
}

// Receitas previstas do mês atual e do seguinte (gera o que falta antes de ler).
export function incomesFor(house: House, today: string) {
  const first = today.slice(0, 7);
  const next = addMonths(`${first}-01`, 1).slice(0, 7);
  return withWorkspace(getDb(), house.workspaceId, async (tx) => {
    await ensureIncomesIn(tx, house.workspaceId, today);
    return {
      current: await listIncomes(tx, first),
      next: await listIncomes(tx, next),
    };
  });
}

export function incomeToEdit(house: House, id: string) {
  return withWorkspace(getDb(), house.workspaceId, (tx) =>
    getIncome(tx, house.memberId, id),
  );
}

export function myMethodsOf(house: House) {
  return withWorkspace(getDb(), house.workspaceId, (tx) =>
    listMyPaymentMethods(tx, house.memberId),
  );
}

// Os VRs da pessoa e as últimas recargas. Vazio quando ela não tem VR.
export function benefitsOf(house: House) {
  return withWorkspace(getDb(), house.workspaceId, async (tx) => ({
    benefits: await listMyBenefits(tx, house.memberId),
    credits: await listBenefitCredits(tx, house.memberId),
  }));
}

// Importações ainda valendo e os nomes dos meios da pessoa (para o modelo da planilha).
export function importsOf(house: House) {
  return withWorkspace(getDb(), house.workspaceId, async (tx) => ({
    batches: await listImports(tx, house.memberId),
    methods: await listMyPaymentMethods(tx, house.memberId),
  }));
}

// Quem na casa tem um convite aberto (link gerado e ainda não usado).
export function openInvitesOf(workspaceId: string) {
  return withWorkspace(getDb(), workspaceId, (tx) => listOpenInvites(tx));
}
