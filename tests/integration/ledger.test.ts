import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  categories,
  financialAccounts,
  holders,
  instruments,
  members,
  workspaces,
} from "@/db/schema";
import { type Tx, withWorkspace } from "@/db/with-workspace";
import {
  type Actor,
  createTransaction,
  createTransfer,
  getAvailability,
} from "@/domain/ledger/service";
import { newId } from "@/lib/ids";
import { addAuthUser, resetTestDatabase } from "./helpers/test-db";

const enabled = process.env.BROC_DB_TESTS === "1";

type Ctx = Awaited<ReturnType<typeof resetTestDatabase>>;
let ctx: Ctx;

type House = {
  ws: string;
  renan: string;
  nicole: string;
  renanHolder: string;
  checking: string;
  savings: string;
  vr: string;
  sofisa: string;
  food: string;
  leisure: string;
};

async function seedHouse(label: string): Promise<House> {
  const h: House = {
    ws: newId(),
    renan: newId(),
    nicole: newId(),
    renanHolder: newId(),
    checking: newId(),
    savings: newId(),
    vr: newId(),
    sofisa: newId(),
    food: newId(),
    leisure: newId(),
  };
  const db = ctx.db;
  await db.insert(workspaces).values({ id: h.ws, name: label });
  const renanUser = newId();
  const nicoleUser = newId();
  await addAuthUser(db, renanUser);
  await addAuthUser(db, nicoleUser);
  await db.insert(members).values([
    {
      id: h.renan,
      workspaceId: h.ws,
      userId: renanUser,
      role: "owner",
      displayName: "Renan",
    },
    {
      id: h.nicole,
      workspaceId: h.ws,
      userId: nicoleUser,
      role: "member",
      displayName: "Nicole",
    },
  ]);
  await db.insert(holders).values({
    id: h.renanHolder,
    workspaceId: h.ws,
    memberId: h.renan,
    name: "Renan",
  });
  await db.insert(financialAccounts).values([
    { id: h.checking, workspaceId: h.ws, name: "Corrente", type: "checking" },
    { id: h.savings, workspaceId: h.ws, name: "Poupança", type: "savings" },
    {
      id: h.vr,
      workspaceId: h.ws,
      name: "VR",
      type: "benefit",
      restricted: true,
    },
  ]);
  await db.insert(instruments).values({
    id: h.sofisa,
    workspaceId: h.ws,
    accountId: h.checking,
    holderId: h.renanHolder,
    name: "Sofisa adicional",
    type: "debit_card",
    last4: "1234",
  });
  await db.insert(categories).values([
    {
      id: h.food,
      workspaceId: h.ws,
      name: "Supermercado",
      benefitAllowed: true,
    },
    { id: h.leisure, workspaceId: h.ws, name: "Lazer" },
  ]);
  return h;
}

function inHouse<T>(h: House, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withWorkspace(ctx.db, h.ws, fn);
}

function actor(h: House, memberId: string): Actor {
  return { workspaceId: h.ws, memberId };
}

async function balances(h: House): Promise<Record<string, number>> {
  const res = await inHouse(h, (tx) =>
    tx.execute(sql`select account_id, balance_minor from account_balances`),
  );
  const out: Record<string, number> = {};
  for (const r of res.rows) {
    out[String(r.account_id)] = Number(r.balance_minor);
  }
  return out;
}

describe.skipIf(!enabled)("ledger no Postgres (F2-17)", () => {
  let roles: House;
  let benefit: House;
  let transfer: House;
  let avail: House;

  beforeAll(async () => {
    ctx = await resetTestDatabase();
    roles = await seedHouse("papeis");
    benefit = await seedHouse("beneficio");
    transfer = await seedHouse("transferencia");
    avail = await seedHouse("disponibilidade");
  });

  afterAll(async () => {
    await ctx.pool.end();
  });

  describe("FR-25 e os quatro papéis", () => {
    it("Nicole registra, Renan realizou, instrumento Sofisa adicional, compartilhada", async () => {
      const row = await inHouse(roles, (tx) =>
        createTransaction(tx, actor(roles, roles.nicole), {
          kind: "expense",
          amountMinor: 24590,
          purchaseDate: "2026-11-15",
          instrumentId: roles.sofisa,
          performedByHolderId: roles.renanHolder,
          categoryId: roles.food,
        }),
      );
      expect(row).toMatchObject({
        registeredByMemberId: roles.nicole,
        performedByHolderId: roles.renanHolder,
        instrumentId: roles.sofisa,
        accountId: roles.checking,
        ownership: "shared",
        ownerMemberId: null,
        direction: "out",
        amountMinor: 24590,
        currency: "BRL",
        competenceMonth: "2026-11-01",
      });
    });

    it("FR-21: o registrado por não pode vir do formulário", async () => {
      await expect(
        inHouse(roles, (tx) =>
          createTransaction(tx, actor(roles, roles.nicole), {
            kind: "expense",
            amountMinor: 1000,
            purchaseDate: "2026-11-15",
            accountId: roles.checking,
            registeredByMemberId: roles.renan,
          }),
        ),
      ).rejects.toMatchObject({ code: "invalid_input" });
    });

    it("FR-23: informar conta e instrumento juntos é erro", async () => {
      await expect(
        inHouse(roles, (tx) =>
          createTransaction(tx, actor(roles, roles.nicole), {
            kind: "expense",
            amountMinor: 1000,
            purchaseDate: "2026-11-15",
            accountId: roles.checking,
            instrumentId: roles.sofisa,
          }),
        ),
      ).rejects.toMatchObject({ code: "invalid_input" });
    });

    it("FR-23: não informar nem conta nem instrumento é erro", async () => {
      await expect(
        inHouse(roles, (tx) =>
          createTransaction(tx, actor(roles, roles.nicole), {
            kind: "expense",
            amountMinor: 1000,
            purchaseDate: "2026-11-15",
          }),
        ),
      ).rejects.toMatchObject({ code: "invalid_input" });
    });

    it("FR-24: pertence a individual exige o dono", async () => {
      await expect(
        inHouse(roles, (tx) =>
          createTransaction(tx, actor(roles, roles.nicole), {
            kind: "expense",
            amountMinor: 1000,
            purchaseDate: "2026-11-15",
            accountId: roles.checking,
            ownership: "individual",
          }),
        ),
      ).rejects.toMatchObject({ code: "invalid_input" });
    });

    it("FR-24: pertence a individual com dono é gravado", async () => {
      const row = await inHouse(roles, (tx) =>
        createTransaction(tx, actor(roles, roles.nicole), {
          kind: "expense",
          amountMinor: 1000,
          purchaseDate: "2026-11-15",
          accountId: roles.checking,
          ownership: "individual",
          ownerMemberId: roles.renan,
        }),
      );
      expect(row).toMatchObject({
        ownership: "individual",
        ownerMemberId: roles.renan,
      });
    });
  });

  describe("FR-18 no serviço", () => {
    it("o crédito mensal do VR entra como benefit_credit", async () => {
      const row = await inHouse(benefit, (tx) =>
        createTransaction(tx, actor(benefit, benefit.renan), {
          kind: "benefit_credit",
          amountMinor: 50000,
          purchaseDate: "2026-11-05",
          accountId: benefit.vr,
        }),
      );
      expect(row).toMatchObject({ kind: "benefit_credit", direction: "in" });
      expect((await balances(benefit))[benefit.vr]).toBe(50000);
    });

    it("o VR recusa salário", async () => {
      await expect(
        inHouse(benefit, (tx) =>
          createTransaction(tx, actor(benefit, benefit.renan), {
            kind: "salary",
            amountMinor: 50000,
            purchaseDate: "2026-11-05",
            accountId: benefit.vr,
          }),
        ),
      ).rejects.toMatchObject({ code: "benefit_kind_not_allowed" });
    });

    it("o VR aceita supermercado e recusa lazer", async () => {
      await inHouse(benefit, (tx) =>
        createTransaction(tx, actor(benefit, benefit.renan), {
          kind: "expense",
          amountMinor: 10000,
          purchaseDate: "2026-11-06",
          accountId: benefit.vr,
          categoryId: benefit.food,
        }),
      );
      await expect(
        inHouse(benefit, (tx) =>
          createTransaction(tx, actor(benefit, benefit.renan), {
            kind: "expense",
            amountMinor: 10000,
            purchaseDate: "2026-11-06",
            accountId: benefit.vr,
            categoryId: benefit.leisure,
          }),
        ),
      ).rejects.toMatchObject({ code: "benefit_category_not_allowed" });
    });

    it("benefit_credit em conta comum é recusado", async () => {
      await expect(
        inHouse(benefit, (tx) =>
          createTransaction(tx, actor(benefit, benefit.renan), {
            kind: "benefit_credit",
            amountMinor: 50000,
            purchaseDate: "2026-11-05",
            accountId: benefit.checking,
          }),
        ),
      ).rejects.toMatchObject({
        code: "benefit_credit_requires_benefit_account",
      });
    });
  });

  describe("FR-16: transferência", () => {
    it("move o saldo e não é receita nem despesa", async () => {
      const h = transfer;
      await inHouse(h, async (tx) => {
        await createTransaction(tx, actor(h, h.renan), {
          kind: "salary",
          amountMinor: 100000,
          purchaseDate: "2026-11-05",
          accountId: h.checking,
        });
        await createTransfer(tx, actor(h, h.renan), {
          fromAccountId: h.checking,
          toAccountId: h.savings,
          amountMinor: 40000,
          transferDate: "2026-11-06",
        });
      });

      const b = await balances(h);
      expect(b[h.checking]).toBe(60000);
      expect(b[h.savings]).toBe(40000);
      expect(b[h.vr]).toBe(0);
      expect(Object.values(b).reduce((a, c) => a + c, 0)).toBe(100000);

      const counts = await inHouse(h, (tx) =>
        tx.execute(
          sql`select count(*) filter (where kind in ('expense', 'income'))::int as consumo, count(*)::int as total from transactions`,
        ),
      );
      expect(counts.rows[0]).toMatchObject({ consumo: 0, total: 1 });

      const entries = await inHouse(h, (tx) =>
        tx.execute(
          sql`select kind, signed_minor from ledger_entries where source = 'transfer' order by signed_minor`,
        ),
      );
      expect(entries.rows.map((r) => [r.kind, Number(r.signed_minor)])).toEqual(
        [
          ["transfer_out", -40000],
          ["transfer_in", 40000],
        ],
      );
    });

    it("recusa a mesma conta nas duas pontas", async () => {
      const h = transfer;
      await expect(
        inHouse(h, (tx) =>
          createTransfer(tx, actor(h, h.renan), {
            fromAccountId: h.checking,
            toAccountId: h.checking,
            amountMinor: 100,
            transferDate: "2026-11-06",
          }),
        ),
      ).rejects.toMatchObject({ code: "transfer_same_account" });
    });

    it("recusa valor zero", async () => {
      const h = transfer;
      await expect(
        inHouse(h, (tx) =>
          createTransfer(tx, actor(h, h.renan), {
            fromAccountId: h.checking,
            toAccountId: h.savings,
            amountMinor: 0,
            transferDate: "2026-11-06",
          }),
        ),
      ).rejects.toMatchObject({ code: "invalid_input" });
    });

    it("recusa conta que a casa não enxerga", async () => {
      const h = transfer;
      await expect(
        inHouse(h, (tx) =>
          createTransfer(tx, actor(h, h.renan), {
            fromAccountId: h.checking,
            toAccountId: newId(),
            amountMinor: 100,
            transferDate: "2026-11-06",
          }),
        ),
      ).rejects.toMatchObject({ code: "account_not_found" });
    });

    it("recusa transferência de ou para o VR", async () => {
      const h = transfer;
      await expect(
        inHouse(h, (tx) =>
          createTransfer(tx, actor(h, h.renan), {
            fromAccountId: h.vr,
            toAccountId: h.checking,
            amountMinor: 100,
            transferDate: "2026-11-06",
          }),
        ),
      ).rejects.toMatchObject({ code: "benefit_transfer_not_allowed" });
    });
  });

  describe("FR-19: disponibilidade no banco", () => {
    it("separa o disponível livre do saldo do VR", async () => {
      const h = avail;
      await inHouse(h, async (tx) => {
        const a = actor(h, h.renan);
        await createTransaction(tx, a, {
          kind: "salary",
          amountMinor: 300000,
          purchaseDate: "2026-11-05",
          accountId: h.checking,
        });
        await createTransaction(tx, a, {
          kind: "benefit_credit",
          amountMinor: 50000,
          purchaseDate: "2026-11-05",
          accountId: h.vr,
        });
        await createTransaction(tx, a, {
          kind: "expense",
          amountMinor: 10000,
          purchaseDate: "2026-11-07",
          accountId: h.checking,
          categoryId: h.leisure,
        });
      });
      const result = await inHouse(h, (tx) => getAvailability(tx));
      expect(result).toEqual({ freeMinor: 290000, benefitMinor: 50000 });
    });
  });
});
