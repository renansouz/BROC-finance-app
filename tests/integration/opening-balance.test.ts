import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authUsers, financialAccounts } from "@/core/db/schema";
import { withWorkspace } from "@/core/db/with-workspace";
import { createHouse } from "@/core/households/service";
import { newId } from "@/lib/ids";
import { setOpeningBalance } from "@/modules/finance/ledger/opening-balance";
import { type Actor, getAvailability } from "@/modules/finance/ledger/service";
import { resetTestDatabase } from "./helpers/test-db";

type Ctx = Awaited<ReturnType<typeof resetTestDatabase>>;
let ctx: Ctx;

type House = Awaited<ReturnType<typeof createHouse>>;
type AccountType = "checking" | "savings" | "benefit" | "credit_liability";

async function newHouse(label: string): Promise<House> {
  const userId = newId();
  await ctx.db
    .insert(authUsers)
    .values({ id: userId, name: label, email: `${label}@example.com` });
  return createHouse(ctx.db, userId, { name: label, displayName: label });
}

async function addAccount(ws: string, type: AccountType, name: string) {
  const id = newId();
  await withWorkspace(ctx.db, ws, async (tx) => {
    await tx.insert(financialAccounts).values({
      id,
      workspaceId: ws,
      name,
      type,
      restricted: type === "benefit",
    });
  });
  return id;
}

function actor(h: House): Actor {
  return { workspaceId: h.workspaceId, memberId: h.memberId };
}

function open(h: House, input: unknown) {
  return withWorkspace(ctx.db, h.workspaceId, (tx) =>
    setOpeningBalance(tx, actor(h), input),
  );
}

async function balanceOf(h: House, accountId: string) {
  const res = await withWorkspace(ctx.db, h.workspaceId, (tx) =>
    tx.execute(
      sql`select balance_minor from account_balances where account_id = ${accountId}::uuid`,
    ),
  );
  return Number(res.rows[0]?.balance_minor);
}

describe("opening balance", () => {
  let h: House;
  let other: House;
  let avail: House;

  beforeAll(async () => {
    ctx = await resetTestDatabase();
    h = await newHouse("casa-a");
    other = await newHouse("casa-b");
    avail = await newHouse("casa-c");
  });

  afterAll(async () => {
    await ctx.pool.end();
  });

  it("a positive balance becomes an inbound adjustment and shows in the account balance", async () => {
    const acc = await addAccount(h.workspaceId, "checking", "Corrente");
    const row = await open(h, {
      accountId: acc,
      balanceMinor: 150000,
      date: "2026-11-01",
    });
    expect(row).toMatchObject({
      kind: "adjustment",
      direction: "in",
      amountMinor: 150000,
      currency: "BRL",
      competenceMonth: "2026-11-01",
      idempotencyKey: `opening:${acc}`,
      description: "Saldo inicial",
    });
    expect(await balanceOf(h, acc)).toBe(150000);
  });

  it("a negative balance becomes an outbound adjustment", async () => {
    const acc = await addAccount(h.workspaceId, "checking", "Cheque especial");
    const row = await open(h, {
      accountId: acc,
      balanceMinor: -5000,
      date: "2026-11-01",
    });
    expect(row).toMatchObject({ direction: "out", amountMinor: 5000 });
    expect(await balanceOf(h, acc)).toBe(-5000);
  });

  it("a zero balance is rejected", async () => {
    const acc = await addAccount(h.workspaceId, "savings", "Zerada");
    await expect(
      open(h, { accountId: acc, balanceMinor: 0, date: "2026-11-01" }),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });

  it("a decimal amount is rejected", async () => {
    const acc = await addAccount(h.workspaceId, "savings", "Quebrada");
    await expect(
      open(h, { accountId: acc, balanceMinor: 10.5, date: "2026-11-01" }),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });

  it("an unknown field is rejected", async () => {
    const acc = await addAccount(h.workspaceId, "savings", "Extra");
    await expect(
      open(h, {
        accountId: acc,
        balanceMinor: 100,
        date: "2026-11-01",
        kind: "income",
      }),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });

  it("the account only accepts one opening balance", async () => {
    const acc = await addAccount(h.workspaceId, "savings", "Poupança");
    await open(h, { accountId: acc, balanceMinor: 20000, date: "2026-11-01" });
    await expect(
      open(h, { accountId: acc, balanceMinor: 99999, date: "2026-11-02" }),
    ).rejects.toMatchObject({ code: "opening_balance_exists" });
    expect(await balanceOf(h, acc)).toBe(20000);
  });

  it("another household's account doesn't accept an opening balance", async () => {
    const foreign = await addAccount(other.workspaceId, "checking", "Alheia");
    await expect(
      open(h, { accountId: foreign, balanceMinor: 1000, date: "2026-11-01" }),
    ).rejects.toMatchObject({ code: "account_not_found" });
  });

  it("free money sums the free accounts and VR stays apart", async () => {
    const w = avail.workspaceId;
    const checking = await addAccount(w, "checking", "Corrente");
    const savings = await addAccount(w, "savings", "Poupança");
    const vr = await addAccount(w, "benefit", "VR");
    const card = await addAccount(w, "credit_liability", "Cartão");
    await open(avail, {
      accountId: checking,
      balanceMinor: 120000,
      date: "2026-11-01",
    });
    await open(avail, {
      accountId: savings,
      balanceMinor: 80000,
      date: "2026-11-01",
    });
    await open(avail, {
      accountId: vr,
      balanceMinor: 45000,
      date: "2026-11-01",
    });
    await open(avail, {
      accountId: card,
      balanceMinor: -30000,
      date: "2026-11-01",
    });
    const result = await withWorkspace(ctx.db, w, (tx) => getAvailability(tx));
    expect(result).toEqual({ freeMinor: 200000, benefitMinor: 45000 });
  });
});
