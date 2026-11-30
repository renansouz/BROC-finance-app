import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  financialAccounts,
  holders,
  members,
  transactions,
  transfers,
  workspaces,
} from "@/db/schema";
import { withWorkspace } from "@/db/with-workspace";
import { newId } from "@/lib/ids";
import { addAuthUser, resetTestDatabase } from "./helpers/test-db";

const enabled = process.env.BROC_DB_TESTS === "1";

type Ctx = Awaited<ReturnType<typeof resetTestDatabase>>;
let ctx: Ctx;

type House = {
  ws: string;
  member: string;
  holder: string;
  checking: string;
  savings: string;
  benefit: string;
  expenseId: string;
};

let houseA: House;
let houseB: House;

const FORBIDDEN = "42501";
const FK = "23503";

async function seedHouse(label: string): Promise<House> {
  const db = ctx.db;
  const h: House = {
    ws: newId(),
    member: newId(),
    holder: newId(),
    checking: newId(),
    savings: newId(),
    benefit: newId(),
    expenseId: newId(),
  };
  await db.insert(workspaces).values({ id: h.ws, name: label });
  const userId = newId();
  await addAuthUser(db, userId);
  await db.insert(members).values({
    id: h.member,
    workspaceId: h.ws,
    userId,
    role: "owner",
    displayName: label,
  });
  await db.insert(holders).values({
    id: h.holder,
    workspaceId: h.ws,
    memberId: h.member,
    name: label,
  });
  await db.insert(financialAccounts).values([
    { id: h.checking, workspaceId: h.ws, name: "Corrente", type: "checking" },
    { id: h.savings, workspaceId: h.ws, name: "Poupança", type: "savings" },
    {
      id: h.benefit,
      workspaceId: h.ws,
      name: "VR",
      type: "benefit",
      restricted: true,
    },
  ]);
  const base = {
    workspaceId: h.ws,
    purchaseDate: "2026-11-10",
    competenceMonth: "2026-11-01",
    registeredByMemberId: h.member,
    ownership: "shared" as const,
  };
  await db.insert(transactions).values([
    {
      ...base,
      id: newId(),
      accountId: h.checking,
      kind: "salary",
      direction: "in",
      amountMinor: 100000,
    },
    {
      ...base,
      id: newId(),
      accountId: h.checking,
      kind: "adjustment",
      direction: "in",
      amountMinor: 50000,
    },
    {
      ...base,
      id: h.expenseId,
      accountId: h.checking,
      kind: "expense",
      direction: "out",
      amountMinor: 24590,
    },
    {
      ...base,
      id: newId(),
      accountId: h.checking,
      kind: "expense",
      direction: "out",
      amountMinor: 99999,
      deletedAt: new Date(),
    },
    {
      ...base,
      id: newId(),
      accountId: h.benefit,
      kind: "benefit_credit",
      direction: "in",
      amountMinor: 80000,
    },
    {
      ...base,
      id: newId(),
      accountId: h.benefit,
      kind: "expense",
      direction: "out",
      amountMinor: 15000,
    },
  ]);
  await db.insert(transfers).values({
    id: newId(),
    workspaceId: h.ws,
    fromAccountId: h.checking,
    toAccountId: h.savings,
    amountMinor: 30000,
    transferDate: "2026-11-12",
    registeredByMemberId: h.member,
  });
  return h;
}

async function failCode(op: PromiseLike<unknown>): Promise<string | undefined> {
  try {
    await op;
  } catch (error) {
    const inner = (error as { cause?: unknown }).cause ?? error;
    return (inner as { code?: string }).code;
  }
  throw new Error("esperava erro, mas a operação passou");
}

function intruderRow(h: House) {
  return {
    id: newId(),
    workspaceId: h.ws,
    accountId: h.checking,
    kind: "expense" as const,
    direction: "out" as const,
    amountMinor: 100,
    purchaseDate: "2026-11-10",
    competenceMonth: "2026-11-01",
    registeredByMemberId: h.member,
    ownership: "shared" as const,
  };
}

describe.skipIf(!enabled)("isolamento entre casas (RLS)", () => {
  beforeAll(async () => {
    ctx = await resetTestDatabase();
    houseA = await seedHouse("Casa A");
    houseB = await seedHouse("Casa B");
  }, 60_000);

  afterAll(async () => {
    await ctx?.pool.end();
  });

  it("sem casa definida o app não enxerga nada (falha fechada)", async () => {
    const count = await ctx.db.transaction(async (tx) => {
      await tx.execute(sql`set local role broc_app`);
      const result = await tx.execute(
        sql`select count(*)::int as n from transactions`,
      );
      return result.rows[0]?.n;
    });
    expect(count).toBe(0);
  });

  it("cada casa vê só as próprias linhas em todas as tabelas", async () => {
    const tables = [
      "workspaces",
      "members",
      "holders",
      "invites",
      "financial_accounts",
      "card_profiles",
      "instruments",
      "categories",
      "merchants",
      "transactions",
      "transfers",
    ];
    const withData = new Set([
      "workspaces",
      "members",
      "holders",
      "financial_accounts",
      "transactions",
      "transfers",
    ]);
    for (const house of [houseA, houseB]) {
      for (const table of tables) {
        const column = table === "workspaces" ? "id" : "workspace_id";
        const rows = await withWorkspace(ctx.db, house.ws, async (tx) => {
          const result = await tx.execute(
            sql`select distinct ${sql.raw(column)}::text as w from ${sql.raw(table)}`,
          );
          return result.rows.map((row) => String(row.w));
        });
        expect(rows.every((w) => w === house.ws)).toBe(true);
        if (withData.has(table)) {
          expect(rows).toHaveLength(1);
        }
      }
    }
  });

  it("não consegue gravar na casa dos outros", async () => {
    const code = await failCode(
      withWorkspace(ctx.db, houseA.ws, async (tx) => {
        await tx.insert(transactions).values(intruderRow(houseB));
      }),
    );
    expect(code).toBe(FORBIDDEN);
  });

  it("não consegue alterar linhas dos outros", async () => {
    const updated = await withWorkspace(ctx.db, houseA.ws, async (tx) => {
      const result = await tx.execute(
        sql`update transactions set description = 'invasao' where workspace_id = ${houseB.ws} returning id`,
      );
      return result.rows;
    });
    expect(updated).toHaveLength(0);
    const [row] = await ctx.db
      .select({ description: transactions.description })
      .from(transactions)
      .where(eq(transactions.id, houseB.expenseId));
    expect(row?.description).toBeNull();
  });

  it("o app não apaga linhas (exclusão é lógica, FR-28)", async () => {
    const code = await failCode(
      withWorkspace(ctx.db, houseA.ws, async (tx) => {
        await tx.execute(
          sql`delete from transactions where workspace_id = ${houseA.ws}`,
        );
      }),
    );
    expect(code).toBe(FORBIDDEN);
  });

  it("referência cruzada continua barrada pela chave estrangeira composta", async () => {
    const code = await failCode(
      withWorkspace(ctx.db, houseA.ws, async (tx) => {
        await tx.insert(transactions).values({
          ...intruderRow(houseA),
          accountId: houseB.checking,
        });
      }),
    );
    expect(code).toBe(FK);
  });

  it("toda tabela do schema tem RLS ligado, forçado e com política", async () => {
    const result = await ctx.db.execute(sql`
      select c.relname::text as name,
             c.relrowsecurity as rls,
             c.relforcerowsecurity as forced,
             (select count(*)::int from pg_policies p
               where p.schemaname = 'public' and p.tablename = c.relname) as policies
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and c.relname !~ '^__'
    `);
    expect(result.rows.length).toBeGreaterThanOrEqual(11);
    for (const row of result.rows) {
      expect(row, `tabela ${String(row.name)}`).toMatchObject({
        rls: true,
        forced: true,
      });
      expect(
        Number(row.policies),
        `tabela ${String(row.name)}`,
      ).toBeGreaterThan(0);
    }
  });

  it("saldos somam os lançamentos, separam o VR e ignoram o excluído (FR-19, FR-30)", async () => {
    const rows = await withWorkspace(ctx.db, houseA.ws, async (tx) => {
      const result = await tx.execute(
        sql`select account_id::text as id, balance_minor::text as balance, type::text as type, restricted from account_balances`,
      );
      return result.rows;
    });
    expect(rows).toHaveLength(3);
    const byId = new Map(rows.map((r) => [String(r.id), Number(r.balance)]));
    expect(byId.get(houseA.checking)).toBe(95410);
    expect(byId.get(houseA.savings)).toBe(30000);
    expect(byId.get(houseA.benefit)).toBe(65000);
    const free = rows
      .filter((r) => !r.restricted && r.type !== "credit_liability")
      .reduce((sum, r) => sum + Number(r.balance), 0);
    const vr = rows
      .filter((r) => r.restricted)
      .reduce((sum, r) => sum + Number(r.balance), 0);
    expect(free).toBe(125410);
    expect(vr).toBe(65000);
  });

  it("a transferência vira duas entradas que somam zero (FR-16)", async () => {
    const rows = await withWorkspace(ctx.db, houseA.ws, async (tx) => {
      const result = await tx.execute(
        sql`select kind::text as kind, signed_minor::text as v from ledger_entries where source = 'transfer'`,
      );
      return result.rows;
    });
    expect(rows.map((r) => String(r.kind)).sort()).toEqual([
      "transfer_in",
      "transfer_out",
    ]);
    expect(rows.reduce((sum, r) => sum + Number(r.v), 0)).toBe(0);
  });

  it("o razão e os saldos mostram só a casa de quem consulta", async () => {
    for (const house of [houseA, houseB]) {
      const result = await withWorkspace(ctx.db, house.ws, async (tx) => {
        const ledger = await tx.execute(
          sql`select distinct workspace_id::text as w from ledger_entries`,
        );
        const balances = await tx.execute(
          sql`select distinct workspace_id::text as w from account_balances`,
        );
        return [ledger.rows, balances.rows];
      });
      for (const rows of result) {
        expect(rows.map((r) => String(r.w))).toEqual([house.ws]);
      }
    }
  });
});
