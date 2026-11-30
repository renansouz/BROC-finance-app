import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  cardProfiles,
  financialAccounts,
  holders,
  instruments,
  members,
  transactions,
  transfers,
  workspaces,
} from "@/db/schema";
import { newId } from "@/lib/ids";
import { addAuthUser, resetTestDatabase } from "./helpers/test-db";

const enabled = process.env.BROC_DB_TESTS === "1";

type Ctx = Awaited<ReturnType<typeof resetTestDatabase>>;
let ctx: Ctx;
const db = () => ctx.db;

type Seed = {
  ws: string;
  user: string;
  member: string;
  holder: string;
  account: string;
  instrument: string;
};
type TxInsert = typeof transactions.$inferInsert;
type TransferInsert = typeof transfers.$inferInsert;

async function seed(label: string): Promise<Seed> {
  const s: Seed = {
    ws: newId(),
    user: newId(),
    member: newId(),
    holder: newId(),
    account: newId(),
    instrument: newId(),
  };
  await db().insert(workspaces).values({ id: s.ws, name: label });
  await addAuthUser(db(), s.user);
  await db().insert(members).values({
    id: s.member,
    workspaceId: s.ws,
    userId: s.user,
    role: "owner",
    displayName: label,
  });
  await db().insert(holders).values({
    id: s.holder,
    workspaceId: s.ws,
    memberId: s.member,
    name: label,
  });
  await db().insert(financialAccounts).values({
    id: s.account,
    workspaceId: s.ws,
    name: "Conta",
    type: "checking",
    ownership: "shared",
  });
  await db().insert(instruments).values({
    id: s.instrument,
    workspaceId: s.ws,
    accountId: s.account,
    holderId: s.holder,
    name: "Débito",
    type: "debit_card",
    last4: "1234",
  });
  return s;
}

async function extraAccount(
  s: Seed,
  over: Partial<typeof financialAccounts.$inferInsert> = {},
): Promise<string> {
  const id = newId();
  await db()
    .insert(financialAccounts)
    .values({
      id,
      workspaceId: s.ws,
      name: "Extra",
      type: "savings",
      ownership: "shared",
      ...over,
    });
  return id;
}

function tx(s: Seed, over: Partial<TxInsert> = {}): TxInsert {
  return {
    id: newId(),
    workspaceId: s.ws,
    accountId: s.account,
    kind: "expense",
    direction: "out",
    amountMinor: 24590,
    purchaseDate: "2026-11-27",
    competenceMonth: "2026-11-01",
    registeredByMemberId: s.member,
    ownership: "shared",
    ...over,
  };
}

function transfer(
  s: Seed,
  to: string,
  over: Partial<TransferInsert> = {},
): TransferInsert {
  return {
    id: newId(),
    workspaceId: s.ws,
    fromAccountId: s.account,
    toAccountId: to,
    amountMinor: 50000,
    transferDate: "2026-11-27",
    registeredByMemberId: s.member,
    ...over,
  };
}

// Executa a operação e devolve o código e o nome da restrição violada pelo Postgres.
async function violation(
  op: PromiseLike<unknown>,
): Promise<{ code?: string; constraint?: string }> {
  try {
    await op;
  } catch (error) {
    const inner = (error as { cause?: unknown }).cause ?? error;
    const { code, constraint } = inner as {
      code?: string;
      constraint?: string;
    };
    return { code, constraint };
  }
  throw new Error("esperava violação de restrição, mas a operação passou");
}

const CHECK = "23514";
const FK = "23503";
const UNIQUE = "23505";

describe.skipIf(!enabled)("schema: integridade no banco", () => {
  beforeAll(async () => {
    ctx = await resetTestDatabase();
  }, 60_000);

  afterAll(async () => {
    await ctx?.pool.end();
  });

  describe("casa e membros", () => {
    it("a casa nasce com idioma, país, moeda e fuso padrão", async () => {
      const s = await seed("Padrão");
      const [row] = await db()
        .select()
        .from(workspaces)
        .where(eq(workspaces.id, s.ws));
      expect(row).toMatchObject({
        locale: "pt-BR",
        country: "BR",
        currency: "BRL",
        timezone: "America/Sao_Paulo",
      });
    });

    it("a mesma pessoa não entra duas vezes na mesma casa, mas pode estar em duas", async () => {
      const a = await seed("A");
      const b = await seed("B");
      const dup = await violation(
        db().insert(members).values({
          id: newId(),
          workspaceId: a.ws,
          userId: a.user,
          role: "member",
          displayName: "Duplicado",
        }),
      );
      expect(dup).toEqual({
        code: UNIQUE,
        constraint: "members_workspace_user_key",
      });
      await db().insert(members).values({
        id: newId(),
        workspaceId: b.ws,
        userId: a.user,
        role: "member",
        displayName: "Em outra casa",
      });
    });

    it("portador não pode apontar para membro de outra casa", async () => {
      const a = await seed("A");
      const b = await seed("B");
      const bad = await violation(
        db().insert(holders).values({
          id: newId(),
          workspaceId: a.ws,
          memberId: b.member,
          name: "Intruso",
        }),
      );
      expect(bad).toEqual({ code: FK, constraint: "holders_member_fk" });
    });
  });

  describe("contas, cartões e instrumentos", () => {
    it("conta individual exige dono e conta compartilhada não pode ter dono", async () => {
      const s = await seed("Contas");
      const semDono = await violation(
        db().insert(financialAccounts).values({
          id: newId(),
          workspaceId: s.ws,
          name: "Sem dono",
          type: "checking",
          ownership: "individual",
        }),
      );
      expect(semDono).toEqual({
        code: CHECK,
        constraint: "financial_accounts_owner_check",
      });
      const comDono = await violation(
        db().insert(financialAccounts).values({
          id: newId(),
          workspaceId: s.ws,
          name: "Compartilhada com dono",
          type: "checking",
          ownership: "shared",
          ownerMemberId: s.member,
        }),
      );
      expect(comDono).toEqual({
        code: CHECK,
        constraint: "financial_accounts_owner_check",
      });
      await extraAccount(s, {
        ownership: "individual",
        ownerMemberId: s.member,
      });
    });

    it("conta de benefício precisa ser restrita (FR-18)", async () => {
      const s = await seed("VR");
      const livre = await violation(
        db().insert(financialAccounts).values({
          id: newId(),
          workspaceId: s.ws,
          name: "VR livre",
          type: "benefit",
          restricted: false,
        }),
      );
      expect(livre).toEqual({
        code: CHECK,
        constraint: "financial_accounts_benefit_check",
      });
      await extraAccount(s, { type: "benefit", restricted: true });
    });

    it("dono de conta de outra casa é recusado", async () => {
      const a = await seed("A");
      const b = await seed("B");
      const bad = await violation(
        db().insert(financialAccounts).values({
          id: newId(),
          workspaceId: a.ws,
          name: "Roubada",
          type: "checking",
          ownership: "individual",
          ownerMemberId: b.member,
        }),
      );
      expect(bad).toEqual({
        code: FK,
        constraint: "financial_accounts_owner_fk",
      });
    });

    it("cartão de crédito: fechamento e vencimento entre 1 e 31, um perfil por conta", async () => {
      const s = await seed("Cartão");
      const credit = await extraAccount(s, { type: "credit_liability" });
      const fecha = await violation(
        db().insert(cardProfiles).values({
          id: newId(),
          workspaceId: s.ws,
          accountId: credit,
          closingDay: 32,
          dueDay: 10,
        }),
      );
      expect(fecha).toEqual({
        code: CHECK,
        constraint: "card_profiles_closing_check",
      });
      const vence = await violation(
        db().insert(cardProfiles).values({
          id: newId(),
          workspaceId: s.ws,
          accountId: credit,
          closingDay: 5,
          dueDay: 0,
        }),
      );
      expect(vence).toEqual({
        code: CHECK,
        constraint: "card_profiles_due_check",
      });
      await db().insert(cardProfiles).values({
        id: newId(),
        workspaceId: s.ws,
        accountId: credit,
        closingDay: 5,
        dueDay: 12,
      });
      const dup = await violation(
        db().insert(cardProfiles).values({
          id: newId(),
          workspaceId: s.ws,
          accountId: credit,
          closingDay: 6,
          dueDay: 13,
        }),
      );
      expect(dup).toEqual({
        code: UNIQUE,
        constraint: "card_profiles_account_key",
      });
    });

    it("instrumento guarda só os 4 últimos dígitos do cartão", async () => {
      const s = await seed("Instrumento");
      const bad = await violation(
        db().insert(instruments).values({
          id: newId(),
          workspaceId: s.ws,
          accountId: s.account,
          holderId: s.holder,
          name: "Número inteiro",
          type: "credit_card",
          last4: "1234567812345678",
        }),
      );
      expect(bad).toEqual({
        code: CHECK,
        constraint: "instruments_last4_check",
      });
    });

    it("instrumento não liga conta ou portador de outra casa", async () => {
      const a = await seed("A");
      const b = await seed("B");
      const conta = await violation(
        db().insert(instruments).values({
          id: newId(),
          workspaceId: a.ws,
          accountId: b.account,
          holderId: a.holder,
          name: "Conta alheia",
          type: "debit_card",
        }),
      );
      expect(conta).toEqual({ code: FK, constraint: "instruments_account_fk" });
      const portador = await violation(
        db().insert(instruments).values({
          id: newId(),
          workspaceId: a.ws,
          accountId: a.account,
          holderId: b.holder,
          name: "Portador alheio",
          type: "debit_card",
        }),
      );
      expect(portador).toEqual({
        code: FK,
        constraint: "instruments_holder_fk",
      });
    });
  });

  describe("movimentações", () => {
    it("aceita uma despesa válida e devolve o maior inteiro seguro sem perder precisão", async () => {
      const s = await seed("Despesa");
      const id = newId();
      await db()
        .insert(transactions)
        .values(tx(s, { id, amountMinor: Number.MAX_SAFE_INTEGER }));
      const [row] = await db()
        .select()
        .from(transactions)
        .where(eq(transactions.id, id));
      expect(row?.amountMinor).toBe(Number.MAX_SAFE_INTEGER);
    });

    it("valor zero ou negativo é recusado", async () => {
      const s = await seed("Valor");
      for (const amountMinor of [0, -5]) {
        const bad = await violation(
          db().insert(transactions).values(tx(s, { amountMinor })),
        );
        expect(bad).toEqual({
          code: CHECK,
          constraint: "transactions_amount_check",
        });
      }
    });

    it("o sentido precisa combinar com o tipo (despesa sai, salário entra, ajuste vale nos dois)", async () => {
      const s = await seed("Sentido");
      const despesaEntrando = await violation(
        db()
          .insert(transactions)
          .values(tx(s, { kind: "expense", direction: "in" })),
      );
      expect(despesaEntrando).toEqual({
        code: CHECK,
        constraint: "transactions_direction_check",
      });
      const salarioSaindo = await violation(
        db()
          .insert(transactions)
          .values(tx(s, { kind: "salary", direction: "out" })),
      );
      expect(salarioSaindo).toEqual({
        code: CHECK,
        constraint: "transactions_direction_check",
      });
      await db()
        .insert(transactions)
        .values(tx(s, { kind: "salary", direction: "in" }));
      await db()
        .insert(transactions)
        .values(tx(s, { kind: "adjustment", direction: "in" }));
      await db()
        .insert(transactions)
        .values(tx(s, { kind: "adjustment", direction: "out" }));
    });

    it("a competência é sempre o dia 1 do mês", async () => {
      const s = await seed("Competência");
      const bad = await violation(
        db()
          .insert(transactions)
          .values(tx(s, { competenceMonth: "2026-11-15" })),
      );
      expect(bad).toEqual({
        code: CHECK,
        constraint: "transactions_competence_check",
      });
    });

    it("estorno só existe ligado à compra original (FR-14)", async () => {
      const s = await seed("Estorno");
      const original = tx(s);
      await db().insert(transactions).values(original);
      const semOriginal = await violation(
        db()
          .insert(transactions)
          .values(tx(s, { kind: "refund", direction: "in" })),
      );
      expect(semOriginal).toEqual({
        code: CHECK,
        constraint: "transactions_refund_check",
      });
      const despesaComOriginal = await violation(
        db()
          .insert(transactions)
          .values(tx(s, { reversesId: original.id })),
      );
      expect(despesaComOriginal).toEqual({
        code: CHECK,
        constraint: "transactions_refund_check",
      });
      await db()
        .insert(transactions)
        .values(
          tx(s, { kind: "refund", direction: "in", reversesId: original.id }),
        );
    });

    it("estorno não aponta para compra de outra casa", async () => {
      const a = await seed("A");
      const b = await seed("B");
      const deB = tx(b);
      await db().insert(transactions).values(deB);
      const bad = await violation(
        db()
          .insert(transactions)
          .values(
            tx(a, { kind: "refund", direction: "in", reversesId: deB.id }),
          ),
      );
      expect(bad).toEqual({ code: FK, constraint: "transactions_reverses_fk" });
    });

    it("movimentação individual exige dono e compartilhada não pode ter (FR-24)", async () => {
      const s = await seed("Pertence a");
      const semDono = await violation(
        db()
          .insert(transactions)
          .values(tx(s, { ownership: "individual" })),
      );
      expect(semDono).toEqual({
        code: CHECK,
        constraint: "transactions_owner_check",
      });
      await db()
        .insert(transactions)
        .values(tx(s, { ownership: "individual", ownerMemberId: s.member }));
    });

    it("não liga conta, instrumento ou membro de outra casa", async () => {
      const a = await seed("A");
      const b = await seed("B");
      const conta = await violation(
        db()
          .insert(transactions)
          .values(tx(a, { accountId: b.account })),
      );
      expect(conta).toEqual({
        code: FK,
        constraint: "transactions_account_fk",
      });
      const instrumento = await violation(
        db()
          .insert(transactions)
          .values(tx(a, { instrumentId: b.instrument })),
      );
      expect(instrumento).toEqual({
        code: FK,
        constraint: "transactions_instrument_fk",
      });
      const membro = await violation(
        db()
          .insert(transactions)
          .values(tx(a, { registeredByMemberId: b.member })),
      );
      expect(membro).toEqual({
        code: FK,
        constraint: "transactions_registered_by_fk",
      });
    });

    it("a chave de idempotência não duplica dentro da casa, mas vale em outra (FR-29)", async () => {
      const a = await seed("A");
      const b = await seed("B");
      await db()
        .insert(transactions)
        .values(tx(a, { idempotencyKey: "atalho-001" }));
      const dup = await violation(
        db()
          .insert(transactions)
          .values(tx(a, { idempotencyKey: "atalho-001" })),
      );
      expect(dup).toEqual({
        code: UNIQUE,
        constraint: "transactions_idempotency_key",
      });
      await db()
        .insert(transactions)
        .values(tx(b, { idempotencyKey: "atalho-001" }));
      await db().insert(transactions).values(tx(a));
      await db().insert(transactions).values(tx(a));
    });
  });

  describe("transferências", () => {
    it("aceita uma transferência entre duas contas da casa", async () => {
      const s = await seed("Transferência");
      const poupanca = await extraAccount(s);
      await db().insert(transfers).values(transfer(s, poupanca));
    });

    it("origem e destino precisam ser contas diferentes", async () => {
      const s = await seed("Mesma conta");
      const bad = await violation(
        db().insert(transfers).values(transfer(s, s.account)),
      );
      expect(bad).toEqual({
        code: CHECK,
        constraint: "transfers_accounts_check",
      });
    });

    it("valor zero é recusado", async () => {
      const s = await seed("Valor");
      const poupanca = await extraAccount(s);
      const bad = await violation(
        db()
          .insert(transfers)
          .values(transfer(s, poupanca, { amountMinor: 0 })),
      );
      expect(bad).toEqual({
        code: CHECK,
        constraint: "transfers_amount_check",
      });
    });

    it("o destino não pode ser conta de outra casa", async () => {
      const a = await seed("A");
      const b = await seed("B");
      const bad = await violation(
        db().insert(transfers).values(transfer(a, b.account)),
      );
      expect(bad).toEqual({ code: FK, constraint: "transfers_to_account_fk" });
    });
  });
});
