import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/core/db/client";
import { withUser } from "@/core/db/with-user";
import { withWorkspace } from "@/core/db/with-workspace";
import {
  listCategories,
  listMyHouses,
  listPeople,
  onboardingStep,
} from "@/core/households/service";
import { listOpenInvites } from "@/core/invites/service";
import { addMonths, toCalendarDate } from "@/lib/dates";
import {
  listBenefitCredits,
  listMyBenefits,
} from "@/modules/finance/benefits/service";
import {
  ensureBillsIn,
  getBill,
  listBills,
} from "@/modules/finance/bills/service";
import { listStatements } from "@/modules/finance/credit/statements";
import { getExpense, listMonth } from "@/modules/finance/expenses/service";
import { listImports } from "@/modules/finance/imports/service";
import {
  ensureIncomesIn,
  getIncome,
  listIncomes,
} from "@/modules/finance/income/service";
import {
  listMyPaymentMethods,
  listPaymentMethods,
} from "@/modules/finance/payments/service";
import { monthSummary } from "@/modules/finance/reports/month";
import { computeStreak, reminderFor } from "@/modules/finance/streak/rules";
import { recordingDays } from "@/modules/finance/streak/service";
import { getAuth } from "./server";

export type CurrentUser = {
  id: string;
  name: string;
  image: string | null;
};

// Real session check against the DB. headers() goes first so Next marks the
// page dynamic before getAuth() reads the secret.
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

export function expenseFormData(house: House) {
  return withWorkspace(getDb(), house.workspaceId, async (tx) => ({
    methods: await listMyPaymentMethods(tx, house.memberId),
    categories: await listCategories(tx),
    people: await listPeople(tx),
  }));
}

export function defaultBillMethod(
  methods: { instrumentId: string; instrumentType: string }[],
) {
  return (
    methods.find((x) => x.instrumentType === "pix")?.instrumentId ??
    methods[0]?.instrumentId ??
    ""
  );
}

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

// Today in the household's time zone, not the server's.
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

// Generate planned bills and income up to this month first, so the numbers
// don't depend on having opened the Bills screen.
export function summaryOf(house: House, month: string) {
  const today = todayIn(house);
  return withWorkspace(getDb(), house.workspaceId, async (tx) => {
    await ensureBillsIn(tx, house.workspaceId, today, month);
    await ensureIncomesIn(tx, house.workspaceId, today, month);
    return monthSummary(tx, month, today);
  });
}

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

export function benefitsOf(house: House) {
  return withWorkspace(getDb(), house.workspaceId, async (tx) => ({
    benefits: await listMyBenefits(tx, house.memberId),
    credits: await listBenefitCredits(tx, house.memberId),
  }));
}

export function importsOf(house: House) {
  return withWorkspace(getDb(), house.workspaceId, async (tx) => ({
    batches: await listImports(tx, house.memberId),
    methods: await listMyPaymentMethods(tx, house.memberId),
  }));
}

export function openInvitesOf(workspaceId: string) {
  return withWorkspace(getDb(), workspaceId, (tx) => listOpenInvites(tx));
}
