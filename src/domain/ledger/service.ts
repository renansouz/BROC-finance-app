import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { validate } from "uuid";
import { z } from "zod";
import {
  categories,
  financialAccounts,
  instruments,
  transactions,
  transfers,
} from "@/db/schema";
import { entryKindEnum } from "@/db/schema/enums";
import type { Tx } from "@/db/with-workspace";
import { competenceMonth, isValidCalendarDate } from "@/lib/dates";
import { newId } from "@/lib/ids";
import {
  type AccountType,
  type Availability,
  type BenefitRuleCode,
  checkBenefitRules,
  computeAvailability,
  type EntryKind,
} from "./rules";

// "actor" vem da sessão, nunca do formulário (FR-21).
export type Actor = { workspaceId: string; memberId: string };

export type LedgerErrorCode =
  | BenefitRuleCode
  | "invalid_input"
  | "account_not_found"
  | "instrument_not_found"
  | "category_not_found"
  | "transfer_same_account"
  | "benefit_transfer_not_allowed"
  | "insert_failed"
  | "opening_balance_exists";

export class LedgerError extends Error {
  readonly code: LedgerErrorCode;
  constructor(code: LedgerErrorCode, message: string) {
    super(message);
    this.name = "LedgerError";
    this.code = code;
  }
}

const id = z.string().refine((v) => validate(v), "id inválido");
const calendarDate = z.string().refine(isValidCalendarDate, "data inválida");
const amount = z.number().int().positive();

const transactionInput = z.strictObject({
  kind: z.enum(entryKindEnum.enumValues),
  direction: z.enum(["in", "out"]).optional(),
  amountMinor: amount,
  purchaseDate: calendarDate,
  accountId: id.optional(),
  instrumentId: id.optional(),
  performedByHolderId: id.optional(),
  categoryId: id.optional(),
  ownership: z.enum(["individual", "shared"]).optional(),
  ownerMemberId: id.optional(),
  reversesId: id.optional(),
  description: z.string().max(500).optional(),
  idempotencyKey: z.string().min(1).max(200).optional(),
});

const transferInput = z.strictObject({
  fromAccountId: id,
  toAccountId: id,
  amountMinor: amount,
  transferDate: calendarDate,
  // Mês da fatura (AAAA-MM) quando a transferência paga um cartão.
  statementMonth: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional(),
  description: z.string().max(500).optional(),
  idempotencyKey: z.string().min(1).max(200).optional(),
});

function parse<T>(schema: z.ZodType<T>, raw: unknown): T {
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new LedgerError(
      "invalid_input",
      result.error.issues.map((i) => i.message).join("; "),
    );
  }
  return result.data;
}

const OUT_KINDS = new Set<EntryKind>(["expense", "fee"]);

function resolveDirection(
  kind: EntryKind,
  given: "in" | "out" | undefined,
): "in" | "out" {
  if (kind === "adjustment") {
    if (given === undefined) {
      throw new LedgerError("invalid_input", "ajuste exige a direção");
    }
    return given;
  }
  if (given !== undefined) {
    throw new LedgerError("invalid_input", "a direção vem do tipo");
  }
  return OUT_KINDS.has(kind) ? "out" : "in";
}

async function findAccount(tx: Tx, workspaceId: string, accountId: string) {
  const [row] = await tx
    .select()
    .from(financialAccounts)
    .where(
      and(
        eq(financialAccounts.workspaceId, workspaceId),
        eq(financialAccounts.id, accountId),
        isNull(financialAccounts.deletedAt),
      ),
    )
    .limit(1);
  return row;
}

export async function createTransaction(
  tx: Tx,
  actor: Actor,
  raw: unknown,
): Promise<typeof transactions.$inferSelect> {
  const input = parse(transactionInput, raw);

  if ((input.accountId === undefined) === (input.instrumentId === undefined)) {
    throw new LedgerError(
      "invalid_input",
      "informe a conta ou o instrumento, nunca os dois nem nenhum",
    );
  }
  const ownership = input.ownership ?? "shared";
  if ((ownership === "individual") !== (input.ownerMemberId !== undefined)) {
    throw new LedgerError(
      "invalid_input",
      "pertence a individual exige o dono, e compartilhada não tem dono",
    );
  }
  if ((input.kind === "refund") !== (input.reversesId !== undefined)) {
    throw new LedgerError("invalid_input", "só o estorno aponta a original");
  }
  const direction = resolveDirection(input.kind, input.direction);

  let accountId = input.accountId;
  if (input.instrumentId !== undefined) {
    const [instrument] = await tx
      .select()
      .from(instruments)
      .where(
        and(
          eq(instruments.workspaceId, actor.workspaceId),
          eq(instruments.id, input.instrumentId),
          isNull(instruments.deletedAt),
        ),
      )
      .limit(1);
    if (!instrument) {
      throw new LedgerError("instrument_not_found", "instrumento não existe");
    }
    accountId = instrument.accountId;
  }
  if (accountId === undefined) {
    throw new LedgerError("invalid_input", "conta não definida");
  }
  const account = await findAccount(tx, actor.workspaceId, accountId);
  if (!account) {
    throw new LedgerError("account_not_found", "conta não existe");
  }

  let category: { benefitAllowed: boolean } | null = null;
  if (input.categoryId !== undefined) {
    const [row] = await tx
      .select()
      .from(categories)
      .where(
        and(
          eq(categories.workspaceId, actor.workspaceId),
          eq(categories.id, input.categoryId),
          isNull(categories.deletedAt),
        ),
      )
      .limit(1);
    if (!row) {
      throw new LedgerError("category_not_found", "categoria não existe");
    }
    category = { benefitAllowed: row.benefitAllowed };
  }

  const check = checkBenefitRules(account, input.kind, category);
  if (!check.ok) {
    throw new LedgerError(check.code, `regra do benefício: ${check.code}`);
  }

  const [row] = await tx
    .insert(transactions)
    .values({
      id: newId(),
      workspaceId: actor.workspaceId,
      accountId,
      instrumentId: input.instrumentId ?? null,
      kind: input.kind,
      direction,
      amountMinor: input.amountMinor,
      currency: account.currency,
      purchaseDate: input.purchaseDate,
      competenceMonth: `${competenceMonth(input.purchaseDate)}-01`,
      description: input.description ?? null,
      categoryId: input.categoryId ?? null,
      registeredByMemberId: actor.memberId,
      performedByHolderId: input.performedByHolderId ?? null,
      ownership,
      ownerMemberId: input.ownerMemberId ?? null,
      reversesId: input.reversesId ?? null,
      idempotencyKey: input.idempotencyKey ?? null,
    })
    .returning();
  if (!row) throw new LedgerError("insert_failed", "lançamento não gravado");
  return row;
}

export async function createTransfer(
  tx: Tx,
  actor: Actor,
  raw: unknown,
): Promise<typeof transfers.$inferSelect> {
  const input = parse(transferInput, raw);
  if (input.fromAccountId === input.toAccountId) {
    throw new LedgerError(
      "transfer_same_account",
      "origem e destino são a mesma conta",
    );
  }
  const found = await tx
    .select()
    .from(financialAccounts)
    .where(
      and(
        eq(financialAccounts.workspaceId, actor.workspaceId),
        inArray(financialAccounts.id, [input.fromAccountId, input.toAccountId]),
        isNull(financialAccounts.deletedAt),
      ),
    );
  const from = found.find((a) => a.id === input.fromAccountId);
  const to = found.find((a) => a.id === input.toAccountId);
  if (!from || !to) {
    throw new LedgerError("account_not_found", "conta não existe");
  }
  if (from.type === "benefit" || to.type === "benefit") {
    throw new LedgerError(
      "benefit_transfer_not_allowed",
      "o VR não faz transferência",
    );
  }
  if (from.currency !== to.currency) {
    throw new LedgerError(
      "invalid_input",
      "transferência entre moedas fica fora do v1",
    );
  }

  const [row] = await tx
    .insert(transfers)
    .values({
      id: newId(),
      workspaceId: actor.workspaceId,
      fromAccountId: input.fromAccountId,
      toAccountId: input.toAccountId,
      amountMinor: input.amountMinor,
      currency: from.currency,
      transferDate: input.transferDate,
      statementMonth: input.statementMonth
        ? `${input.statementMonth}-01`
        : null,
      description: input.description ?? null,
      registeredByMemberId: actor.memberId,
      idempotencyKey: input.idempotencyKey ?? null,
    })
    .returning();
  if (!row) throw new LedgerError("insert_failed", "transferência não gravada");
  return row;
}

export async function getAvailability(tx: Tx): Promise<Availability> {
  const res = await tx.execute(
    sql`select type, restricted, balance_minor from account_balances`,
  );
  return computeAvailability(
    res.rows.map((r) => ({
      type: String(r.type) as AccountType,
      restricted: Boolean(r.restricted),
      balanceMinor: Number(r.balance_minor),
    })),
  );
}
