import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { financialAccounts, instruments } from "./accounts";
import { auditColumns, money, pk, softDelete } from "./columns";
import { entryDirectionEnum, entryKindEnum, ownershipEnum } from "./enums";
import { holders, members, workspaceId } from "./workspace";

// Categorias de sistema têm chave estável (traduzida por idioma); as criadas pelo
// usuário ficam com o nome digitado.
export const categories = pgTable(
  "categories",
  {
    id: pk(),
    workspaceId: workspaceId(),
    systemKey: text("system_key"),
    name: text("name"),
    ...softDelete(),
    ...auditColumns(),
  },
  (t) => [
    unique("categories_workspace_id_key").on(t.workspaceId, t.id),
    uniqueIndex("categories_system_key_idx")
      .on(t.workspaceId, t.systemKey)
      .where(sql`${t.systemKey} is not null`),
    check(
      "categories_label_check",
      sql`${t.systemKey} is not null or ${t.name} is not null`,
    ),
  ],
);

export const merchants = pgTable(
  "merchants",
  {
    id: pk(),
    workspaceId: workspaceId(),
    name: text("name").notNull(),
    normalizedName: text("normalized_name").notNull(),
    ...softDelete(),
    ...auditColumns(),
  },
  (t) => [
    unique("merchants_workspace_id_key").on(t.workspaceId, t.id),
    unique("merchants_normalized_key").on(t.workspaceId, t.normalizedName),
  ],
);

// Quatro papéis separados (FR-21 a FR-24): registrado por, realizado por,
// instrumento e pertence a. amount_minor é sempre positivo; o sentido vem de direction.
export const transactions = pgTable(
  "transactions",
  {
    id: pk(),
    workspaceId: workspaceId(),
    accountId: uuid("account_id").notNull(),
    instrumentId: uuid("instrument_id"),
    kind: entryKindEnum("kind").notNull(),
    direction: entryDirectionEnum("direction").notNull(),
    amountMinor: money("amount_minor"),
    currency: text("currency").notNull().default("BRL"),
    purchaseDate: date("purchase_date", { mode: "string" }).notNull(),
    competenceMonth: date("competence_month", { mode: "string" }).notNull(),
    dueDate: date("due_date", { mode: "string" }),
    settledDate: date("settled_date", { mode: "string" }),
    description: text("description"),
    categoryId: uuid("category_id"),
    merchantId: uuid("merchant_id"),
    registeredByMemberId: uuid("registered_by_member_id").notNull(),
    performedByHolderId: uuid("performed_by_holder_id"),
    ownership: ownershipEnum("ownership").notNull().default("shared"),
    ownerMemberId: uuid("owner_member_id"),
    reversesId: uuid("reverses_id"),
    idempotencyKey: text("idempotency_key"),
    historical: boolean("historical").notNull().default(false),
    importBatchId: uuid("import_batch_id"),
    ...softDelete(),
    ...auditColumns(),
  },
  (t) => [
    unique("transactions_workspace_id_key").on(t.workspaceId, t.id),
    unique("transactions_idempotency_key").on(t.workspaceId, t.idempotencyKey),
    index("transactions_competence_idx").on(t.workspaceId, t.competenceMonth),
    index("transactions_account_idx").on(t.workspaceId, t.accountId),
    foreignKey({
      name: "transactions_account_fk",
      columns: [t.workspaceId, t.accountId],
      foreignColumns: [financialAccounts.workspaceId, financialAccounts.id],
    }),
    foreignKey({
      name: "transactions_instrument_fk",
      columns: [t.workspaceId, t.instrumentId],
      foreignColumns: [instruments.workspaceId, instruments.id],
    }),
    foreignKey({
      name: "transactions_registered_by_fk",
      columns: [t.workspaceId, t.registeredByMemberId],
      foreignColumns: [members.workspaceId, members.id],
    }),
    foreignKey({
      name: "transactions_performed_by_fk",
      columns: [t.workspaceId, t.performedByHolderId],
      foreignColumns: [holders.workspaceId, holders.id],
    }),
    foreignKey({
      name: "transactions_owner_fk",
      columns: [t.workspaceId, t.ownerMemberId],
      foreignColumns: [members.workspaceId, members.id],
    }),
    foreignKey({
      name: "transactions_import_batch_fk",
      columns: [t.workspaceId, t.importBatchId],
      foreignColumns: [importBatches.workspaceId, importBatches.id],
    }),
    index("transactions_import_batch_idx").on(t.workspaceId, t.importBatchId),
    foreignKey({
      name: "transactions_category_fk",
      columns: [t.workspaceId, t.categoryId],
      foreignColumns: [categories.workspaceId, categories.id],
    }),
    foreignKey({
      name: "transactions_merchant_fk",
      columns: [t.workspaceId, t.merchantId],
      foreignColumns: [merchants.workspaceId, merchants.id],
    }),
    foreignKey({
      name: "transactions_reverses_fk",
      columns: [t.workspaceId, t.reversesId],
      foreignColumns: [t.workspaceId, t.id],
    }),
    check("transactions_amount_check", sql`${t.amountMinor} > 0`),
    check("transactions_currency_check", sql`char_length(${t.currency}) = 3`),
    check(
      "transactions_direction_check",
      sql`(${t.kind} in ('expense', 'fee') and ${t.direction} = 'out') or (${t.kind} in ('income', 'salary', 'benefit_credit', 'cashback', 'refund') and ${t.direction} = 'in') or ${t.kind} = 'adjustment'`,
    ),
    check(
      "transactions_competence_check",
      sql`extract(day from ${t.competenceMonth}) = 1`,
    ),
    check(
      "transactions_refund_check",
      sql`(${t.kind} = 'refund') = (${t.reversesId} is not null)`,
    ),
    check(
      "transactions_owner_check",
      sql`(${t.ownership} = 'individual') = (${t.ownerMemberId} is not null)`,
    ),
  ],
);

// Transferência entre contas da casa: nunca é receita nem despesa (FR-16).
export const transfers = pgTable(
  "transfers",
  {
    id: pk(),
    workspaceId: workspaceId(),
    fromAccountId: uuid("from_account_id").notNull(),
    toAccountId: uuid("to_account_id").notNull(),
    amountMinor: money("amount_minor"),
    currency: text("currency").notNull().default("BRL"),
    transferDate: date("transfer_date", { mode: "string" }).notNull(),
    settledDate: date("settled_date", { mode: "string" }),
    // Preenchido quando a transferência paga uma fatura do cartão (FR-09): o mês da
    // fatura, sempre no dia 1.
    statementMonth: date("statement_month", { mode: "string" }),
    description: text("description"),
    registeredByMemberId: uuid("registered_by_member_id").notNull(),
    idempotencyKey: text("idempotency_key"),
    ...softDelete(),
    ...auditColumns(),
  },
  (t) => [
    unique("transfers_workspace_id_key").on(t.workspaceId, t.id),
    unique("transfers_idempotency_key").on(t.workspaceId, t.idempotencyKey),
    foreignKey({
      name: "transfers_from_account_fk",
      columns: [t.workspaceId, t.fromAccountId],
      foreignColumns: [financialAccounts.workspaceId, financialAccounts.id],
    }),
    foreignKey({
      name: "transfers_to_account_fk",
      columns: [t.workspaceId, t.toAccountId],
      foreignColumns: [financialAccounts.workspaceId, financialAccounts.id],
    }),
    foreignKey({
      name: "transfers_registered_by_fk",
      columns: [t.workspaceId, t.registeredByMemberId],
      foreignColumns: [members.workspaceId, members.id],
    }),
    check(
      "transfers_statement_check",
      sql`${t.statementMonth} is null or extract(day from ${t.statementMonth}) = 1`,
    ),
    check("transfers_amount_check", sql`${t.amountMinor} > 0`),
    check("transfers_currency_check", sql`char_length(${t.currency}) = 3`),
    check(
      "transfers_accounts_check",
      sql`${t.fromAccountId} <> ${t.toAccountId}`,
    ),
  ],
);

// Parcela de uma compra no crédito (FR-11): compromisso futuro, nunca consumo. O
// consumo é a compra inteira, no mês dela. A parcela diz em qual fatura cai e quando
// vence. Excluir ou editar a compra refaz as parcelas (as antigas ficam guardadas).
export const installments = pgTable(
  "installments",
  {
    id: pk(),
    workspaceId: workspaceId(),
    purchaseId: uuid("purchase_id").notNull(),
    number: integer("number").notNull(),
    count: integer("count").notNull(),
    amountMinor: money("amount_minor"),
    statementMonth: date("statement_month", { mode: "string" }).notNull(),
    dueDate: date("due_date", { mode: "string" }).notNull(),
    settledDate: date("settled_date", { mode: "string" }),
    ...softDelete(),
    ...auditColumns(),
  },
  (t) => [
    unique("installments_workspace_id_key").on(t.workspaceId, t.id),
    uniqueIndex("installments_purchase_number_idx")
      .on(t.workspaceId, t.purchaseId, t.number)
      .where(sql`${t.deletedAt} is null`),
    index("installments_due_idx").on(t.workspaceId, t.dueDate),
    foreignKey({
      name: "installments_purchase_fk",
      columns: [t.workspaceId, t.purchaseId],
      foreignColumns: [transactions.workspaceId, transactions.id],
    }),
    check("installments_amount_check", sql`${t.amountMinor} > 0`),
    check(
      "installments_number_check",
      sql`${t.number} between 1 and ${t.count} and ${t.count} between 2 and 60`,
    ),
    check(
      "installments_statement_check",
      sql`extract(day from ${t.statementMonth}) = 1`,
    ),
  ],
);

// Conta fixa mensal: a regra. Não é gasto nem compromisso: só diz o que se
// espera todo mês. O previsto de cada mês fica em planned_bills e o gasto só nasce
// quando a pessoa confirma que pagou (FR: previsto, realizado e liquidado separados).
export const recurrenceRules = pgTable(
  "recurrence_rules",
  {
    id: pk(),
    workspaceId: workspaceId(),
    name: text("name").notNull(),
    amountMinor: money("amount_minor"),
    // fixed: o valor é sempre o mesmo. variable: o valor muda (luz, água); o previsto
    // passa a ser o último valor pago.
    amountKind: text("amount_kind").notNull().default("fixed"),
    categoryId: uuid("category_id").notNull(),
    instrumentId: uuid("instrument_id"),
    ownership: ownershipEnum("ownership").notNull().default("shared"),
    ownerMemberId: uuid("owner_member_id"),
    dueDay: integer("due_day").notNull(),
    startMonth: date("start_month", { mode: "string" }).notNull(),
    endMonth: date("end_month", { mode: "string" }),
    registeredByMemberId: uuid("registered_by_member_id").notNull(),
    ...softDelete(),
    ...auditColumns(),
  },
  (t) => [
    unique("recurrence_rules_workspace_id_key").on(t.workspaceId, t.id),
    foreignKey({
      name: "recurrence_rules_category_fk",
      columns: [t.workspaceId, t.categoryId],
      foreignColumns: [categories.workspaceId, categories.id],
    }),
    foreignKey({
      name: "recurrence_rules_instrument_fk",
      columns: [t.workspaceId, t.instrumentId],
      foreignColumns: [instruments.workspaceId, instruments.id],
    }),
    foreignKey({
      name: "recurrence_rules_owner_fk",
      columns: [t.workspaceId, t.ownerMemberId],
      foreignColumns: [members.workspaceId, members.id],
    }),
    foreignKey({
      name: "recurrence_rules_registered_by_fk",
      columns: [t.workspaceId, t.registeredByMemberId],
      foreignColumns: [members.workspaceId, members.id],
    }),
    check("recurrence_rules_amount_check", sql`${t.amountMinor} > 0`),
    check(
      "recurrence_rules_amount_kind_check",
      sql`${t.amountKind} in ('fixed', 'variable')`,
    ),
    check("recurrence_rules_day_check", sql`${t.dueDay} between 1 and 31`),
    check(
      "recurrence_rules_months_check",
      sql`extract(day from ${t.startMonth}) = 1 and (${t.endMonth} is null or (extract(day from ${t.endMonth}) = 1 and ${t.endMonth} >= ${t.startMonth}))`,
    ),
    check(
      "recurrence_rules_owner_check",
      sql`(${t.ownership} = 'individual') = (${t.ownerMemberId} is not null)`,
    ),
  ],
);

// O previsto de um mês para uma regra. Uma linha por regra e mês, para gerar
// duas vezes nunca duplicar. Status: planned (a pagar), paid (virou gasto, ligado em
// transaction_id) ou skipped (a pessoa pulou este mês).
export const plannedBills = pgTable(
  "planned_bills",
  {
    id: pk(),
    workspaceId: workspaceId(),
    ruleId: uuid("rule_id").notNull(),
    month: date("month", { mode: "string" }).notNull(),
    dueDate: date("due_date", { mode: "string" }).notNull(),
    amountMinor: money("amount_minor"),
    status: text("status").notNull().default("planned"),
    transactionId: uuid("transaction_id"),
    ...softDelete(),
    ...auditColumns(),
  },
  (t) => [
    unique("planned_bills_workspace_id_key").on(t.workspaceId, t.id),
    unique("planned_bills_rule_month_key").on(t.workspaceId, t.ruleId, t.month),
    index("planned_bills_month_idx").on(t.workspaceId, t.month),
    foreignKey({
      name: "planned_bills_rule_fk",
      columns: [t.workspaceId, t.ruleId],
      foreignColumns: [recurrenceRules.workspaceId, recurrenceRules.id],
    }),
    foreignKey({
      name: "planned_bills_transaction_fk",
      columns: [t.workspaceId, t.transactionId],
      foreignColumns: [transactions.workspaceId, transactions.id],
    }),
    check("planned_bills_amount_check", sql`${t.amountMinor} > 0`),
    check("planned_bills_month_check", sql`extract(day from ${t.month}) = 1`),
    check(
      "planned_bills_status_check",
      sql`${t.status} in ('planned', 'paid', 'skipped') and ((${t.status} = 'paid') = (${t.transactionId} is not null))`,
    ),
  ],
);

// Receitas previstas: o que a pessoa espera receber todo mês (salário, aluguel que
// recebe). Mesmo desenho das contas fixas: a regra e o previsto de cada mês. Não
// lança nada no razão; "recebida" só guarda o valor e a data reais.
export const incomeRules = pgTable(
  "income_rules",
  {
    id: pk(),
    workspaceId: workspaceId(),
    name: text("name").notNull(),
    amountMinor: money("amount_minor"),
    ownership: ownershipEnum("ownership").notNull().default("individual"),
    ownerMemberId: uuid("owner_member_id"),
    receiveDay: integer("receive_day").notNull(),
    startMonth: date("start_month", { mode: "string" }).notNull(),
    endMonth: date("end_month", { mode: "string" }),
    registeredByMemberId: uuid("registered_by_member_id").notNull(),
    ...softDelete(),
    ...auditColumns(),
  },
  (t) => [
    unique("income_rules_workspace_id_key").on(t.workspaceId, t.id),
    foreignKey({
      name: "income_rules_owner_fk",
      columns: [t.workspaceId, t.ownerMemberId],
      foreignColumns: [members.workspaceId, members.id],
    }),
    foreignKey({
      name: "income_rules_registered_by_fk",
      columns: [t.workspaceId, t.registeredByMemberId],
      foreignColumns: [members.workspaceId, members.id],
    }),
    check("income_rules_amount_check", sql`${t.amountMinor} > 0`),
    check("income_rules_day_check", sql`${t.receiveDay} between 1 and 31`),
    check(
      "income_rules_months_check",
      sql`extract(day from ${t.startMonth}) = 1 and (${t.endMonth} is null or (extract(day from ${t.endMonth}) = 1 and ${t.endMonth} >= ${t.startMonth}))`,
    ),
    check(
      "income_rules_owner_check",
      sql`(${t.ownership} = 'individual') = (${t.ownerMemberId} is not null)`,
    ),
  ],
);

export const plannedIncomes = pgTable(
  "planned_incomes",
  {
    id: pk(),
    workspaceId: workspaceId(),
    ruleId: uuid("rule_id").notNull(),
    month: date("month", { mode: "string" }).notNull(),
    expectedDate: date("expected_date", { mode: "string" }).notNull(),
    amountMinor: money("amount_minor"),
    status: text("status").notNull().default("planned"),
    receivedDate: date("received_date", { mode: "string" }),
    ...softDelete(),
    ...auditColumns(),
  },
  (t) => [
    unique("planned_incomes_workspace_id_key").on(t.workspaceId, t.id),
    unique("planned_incomes_rule_month_key").on(
      t.workspaceId,
      t.ruleId,
      t.month,
    ),
    index("planned_incomes_month_idx").on(t.workspaceId, t.month),
    foreignKey({
      name: "planned_incomes_rule_fk",
      columns: [t.workspaceId, t.ruleId],
      foreignColumns: [incomeRules.workspaceId, incomeRules.id],
    }),
    check("planned_incomes_amount_check", sql`${t.amountMinor} > 0`),
    check("planned_incomes_month_check", sql`extract(day from ${t.month}) = 1`),
    check(
      "planned_incomes_status_check",
      sql`${t.status} in ('planned', 'received', 'skipped') and ((${t.status} = 'received') = (${t.receivedDate} is not null))`,
    ),
  ],
);

// Lote de importação da planilha: tudo o que veio de um arquivo fica junto, para
// desfazer de uma vez. O hash do conteúdo impede subir o mesmo arquivo duas vezes
// (vale enquanto o lote não for desfeito).
export const importBatches = pgTable(
  "import_batches",
  {
    id: pk(),
    workspaceId: workspaceId(),
    createdByMemberId: uuid("created_by_member_id").notNull(),
    fileHash: text("file_hash").notNull(),
    rowCount: integer("row_count").notNull(),
    totalMinor: money("total_minor"),
    undoneAt: timestamp("undone_at", { withTimezone: true }),
    ...auditColumns(),
  },
  (t) => [
    unique("import_batches_workspace_id_key").on(t.workspaceId, t.id),
    uniqueIndex("import_batches_file_key")
      .on(t.workspaceId, t.fileHash)
      .where(sql`${t.undoneAt} is null`),
    check("import_batches_rows_check", sql`${t.rowCount} > 0`),
    foreignKey({
      name: "import_batches_created_by_fk",
      columns: [t.workspaceId, t.createdByMemberId],
      foreignColumns: [members.workspaceId, members.id],
    }),
  ],
);
