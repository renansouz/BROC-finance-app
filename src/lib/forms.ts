import { validate } from "uuid";
import { z } from "zod";
import { paymentKinds } from "@/domain/payments/kinds";
import type { ErrorCode } from "@/i18n";
import { isValidCalendarDate } from "@/lib/dates";
import { parseMoneyInput } from "@/lib/money";

// Validação dos formulários. Devolve códigos de erro, não texto: a tela traduz com
// o catálogo do idioma da pessoa. A senha nunca volta para o formulário.

export type FormResult<T, F extends string> =
  | { ok: true; data: T }
  | {
      ok: false;
      fieldErrors: Partial<Record<F, ErrorCode>>;
      values: Partial<Record<F, string>>;
    };

const text = (f: FormData, key: string) => {
  const v = f.get(key);
  return typeof v === "string" ? v : "";
};

const code = (c: ErrorCode) => ({ error: c });

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email(code("email.invalid")));

const signUpSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, code("name.required"))
    .max(60, code("name.tooLong")),
  email,
  password: z
    .string()
    .min(10, code("password.tooShort"))
    .max(128, code("password.tooLong")),
});

const signInSchema = z.object({
  email,
  password: z.string().min(1, code("password.required")),
});

const startSchema = z.discriminatedUnion(
  "kind",
  [
    z.object({ kind: z.literal("individual") }),
    z.object({
      kind: z.literal("family"),
      name: z
        .string()
        .trim()
        .min(1, code("family.required"))
        .max(80, code("family.tooLong")),
    }),
  ],
  code("kind.required"),
);

function run<S extends z.ZodType, F extends string>(
  schema: S,
  form: FormData,
  fields: readonly F[],
  keep: readonly F[],
): FormResult<z.infer<S>, F> {
  const raw = Object.fromEntries(fields.map((k) => [k, text(form, k)]));
  const parsed = schema.safeParse(raw);
  if (parsed.success) return { ok: true, data: parsed.data };
  const fieldErrors: Partial<Record<F, ErrorCode>> = {};
  for (const issue of parsed.error.issues) {
    const key = (issue.path[0] ?? fields[0]) as F;
    fieldErrors[key] ??= issue.message as ErrorCode;
  }
  const values = Object.fromEntries(keep.map((k) => [k, raw[k]])) as Partial<
    Record<F, string>
  >;
  return { ok: false, fieldErrors, values };
}

export const parseSignUp = (f: FormData) =>
  run(signUpSchema, f, ["name", "email", "password"], ["name", "email"]);

export const parseSignIn = (f: FormData) =>
  run(signInSchema, f, ["email", "password"], ["email"]);

export const parseStart = (f: FormData) =>
  run(startSchema, f, ["kind", "name"], ["kind", "name"]);

// Link de convite: /convite/ + token de 43 caracteres (32 bytes em base64url).
const INVITE_PATH = /^\/convite\/[A-Za-z0-9_-]{43}$/;

// Depois de criar a conta: segue o convite se veio de um, senão começa a casa nova.
export function afterSignUpPath(value: string | null | undefined): string {
  const next = safeNext(value);
  return INVITE_PATH.test(next) ? next : "/comecar";
}

// Para onde voltar depois de entrar. Só caminhos do próprio app: nada de outro
// site (//golpe.com, https://...) nem de telas fora de /app.
export function safeNext(value: string | null | undefined): string {
  if (!value?.startsWith("/") || value.startsWith("//")) return "/app";
  if (value.includes("\\")) return "/app";
  if (INVITE_PATH.test(value)) return value;
  if (
    value !== "/app" &&
    !value.startsWith("/app/") &&
    !value.startsWith("/app?")
  ) {
    return "/app";
  }
  return value;
}

// Nomes das pessoas da família: vários campos "names" no mesmo formulário.
export function parsePeople(
  form: FormData,
): FormResult<{ names: string[] }, "names"> {
  const names = form
    .getAll("names")
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .filter((v) => v.length > 0);
  const fail = (code: ErrorCode) => ({
    ok: false as const,
    fieldErrors: { names: code },
    values: { names: names.join("\n") },
  });
  if (names.length === 0) return fail("people.required");
  if (names.length > 8) return fail("people.tooMany");
  if (names.some((n) => n.length > 60)) return fail("people.tooLong");
  return { ok: true, data: { names } };
}

const paymentItems = z
  .array(
    z
      .strictObject({
        name: z.string().trim().min(1).max(40),
        kind: z.enum(paymentKinds),
        payer: z.enum(["me", "shared"]),
        closingDay: z.number().int().min(1).max(31).optional(),
        dueDay: z.number().int().min(1).max(31).optional(),
      })
      .refine(
        (i) =>
          (i.closingDay === undefined && i.dueDay === undefined) ||
          i.kind === "credit",
        "dias só no crédito",
      ),
  )
  .max(12);

export type PaymentItem = z.infer<typeof paymentItems>[number];

// Meios de pagamento chegam como JSON num campo escondido (lista montada na tela).
export function parsePayment(
  form: FormData,
): FormResult<{ items: PaymentItem[] }, "items"> {
  const raw = text(form, "items");
  let json: unknown;
  try {
    json = JSON.parse(raw || "[]");
  } catch {
    json = null;
  }
  const parsed = paymentItems.safeParse(json);
  if (!parsed.success)
    return {
      ok: false,
      fieldErrors: { items: "payment.invalid" },
      values: { items: raw },
    };
  if (parsed.data.length === 0) {
    return {
      ok: false,
      fieldErrors: { items: "payment.required" },
      values: { items: raw },
    };
  }
  // Crédito precisa dos dois dias: sem eles não dá para saber a fatura da parcela.
  if (
    parsed.data.some(
      (i) =>
        i.kind === "credit" &&
        (i.closingDay === undefined || i.dueDay === undefined),
    )
  ) {
    return {
      ok: false,
      fieldErrors: { items: "payment.cardDays" },
      values: { items: raw },
    };
  }
  return { ok: true, data: { items: parsed.data } };
}

export type ExpenseData = {
  amountMinor: number;
  categoryId: string;
  instrumentId: string;
  belongsTo: string;
  purchaseDate: string;
  description?: string;
  installments: number;
  key: string;
};
type ExpenseField =
  | "amount"
  | "categoryId"
  | "instrumentId"
  | "belongsTo"
  | "purchaseDate"
  | "description"
  | "installments";

// Gasto: o valor chega como texto no formato do Brasil ("1.234,56") e vira centavos.
export function parseExpense(
  form: FormData,
): FormResult<ExpenseData, ExpenseField> {
  const raw = {
    amount: text(form, "amount"),
    categoryId: text(form, "categoryId"),
    instrumentId: text(form, "instrumentId"),
    belongsTo: text(form, "belongsTo"),
    purchaseDate: text(form, "purchaseDate"),
    description: text(form, "description").trim(),
  };
  // Sem o campo é à vista. Só números inteiros de 1 a 60 (o resto é recusado).
  const rawInstallments = form.has("installments")
    ? text(form, "installments")
    : "1";
  const installments = /^\d{1,2}$/.test(rawInstallments)
    ? Number(rawInstallments)
    : Number.NaN;
  const key = text(form, "key");
  const fieldErrors: Partial<Record<ExpenseField, ErrorCode>> = {};
  const money = parseMoneyInput(raw.amount);
  if (!money.ok || money.cents <= 0) fieldErrors.amount = "expense.amount";
  if (!validate(raw.categoryId)) fieldErrors.categoryId = "expense.category";
  if (!validate(raw.instrumentId)) fieldErrors.instrumentId = "expense.method";
  if (
    !(
      raw.belongsTo === "shared" ||
      raw.belongsTo === "me" ||
      validate(raw.belongsTo)
    )
  ) {
    fieldErrors.belongsTo = "expense.invalid";
  }
  if (!isValidCalendarDate(raw.purchaseDate))
    fieldErrors.purchaseDate = "expense.date";
  if (raw.description.length > 140)
    fieldErrors.description = "expense.description";
  if (!(installments >= 1 && installments <= 60))
    fieldErrors.installments = "expense.installments";
  if (!validate(key)) fieldErrors.belongsTo ??= "expense.invalid";
  if (Object.keys(fieldErrors).length > 0 || !money.ok) {
    return { ok: false, fieldErrors, values: raw };
  }
  return {
    ok: true,
    data: {
      amountMinor: money.cents,
      categoryId: raw.categoryId,
      instrumentId: raw.instrumentId,
      belongsTo: raw.belongsTo,
      purchaseDate: raw.purchaseDate,
      ...(raw.description ? { description: raw.description } : {}),
      installments,
      key,
    },
  };
}

export type StatementPaymentData = {
  cardAccountId: string;
  statementMonth: string;
  fromAccountId: string;
  amountMinor: number;
  paidDate: string;
  key: string;
};
type StatementPaymentField =
  | "amount"
  | "paidDate"
  | "fromAccountId"
  | "statementMonth";

// Pagamento de fatura: valor no formato do Brasil, data e conta de onde sai.
export function parseStatementPayment(
  form: FormData,
): FormResult<StatementPaymentData, StatementPaymentField> {
  const raw = {
    cardAccountId: text(form, "cardAccountId"),
    statementMonth: text(form, "statementMonth"),
    fromAccountId: text(form, "fromAccountId"),
    amount: text(form, "amount"),
    paidDate: text(form, "paidDate"),
    key: text(form, "key"),
  };
  const fieldErrors: Partial<Record<StatementPaymentField, ErrorCode>> = {};
  const money = parseMoneyInput(raw.amount);
  if (!money.ok || money.cents <= 0) fieldErrors.amount = "statement.amount";
  if (!isValidCalendarDate(raw.paidDate))
    fieldErrors.paidDate = "statement.date";
  if (!validate(raw.fromAccountId))
    fieldErrors.fromAccountId = "statement.source";
  if (
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(raw.statementMonth) ||
    !validate(raw.cardAccountId) ||
    !validate(raw.key)
  ) {
    fieldErrors.statementMonth = "statement.invalid";
  }
  if (Object.keys(fieldErrors).length > 0 || !money.ok) {
    return { ok: false, fieldErrors, values: raw };
  }
  return {
    ok: true,
    data: {
      cardAccountId: raw.cardAccountId,
      statementMonth: raw.statementMonth,
      fromAccountId: raw.fromAccountId,
      amountMinor: money.cents,
      paidDate: raw.paidDate,
      key: raw.key,
    },
  };
}

export type BillData = {
  amountKind: "fixed" | "variable";
  instrumentId?: string;
  name: string;
  amountMinor: number;
  categoryId: string;
  belongsTo: string;
  dueDay: number;
  startMonth: string;
  endMonth?: string;
};
type BillField =
  | "instrumentId"
  | "name"
  | "amount"
  | "categoryId"
  | "belongsTo"
  | "dueDay"
  | "startMonth"
  | "endMonth";

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

// Conta fixa mensal: nome, valor, categoria, de quem é, dia do vencimento e meses.
export function parseBill(form: FormData): FormResult<BillData, BillField> {
  const raw = {
    name: text(form, "name").trim(),
    amount: text(form, "amount"),
    categoryId: text(form, "categoryId"),
    belongsTo: text(form, "belongsTo") || "shared",
    dueDay: text(form, "dueDay"),
    startMonth: text(form, "startMonth"),
    endMonth: text(form, "endMonth"),
    amountKind: (text(form, "amountKind") === "variable"
      ? "variable"
      : "fixed") as "fixed" | "variable",
    instrumentId: text(form, "instrumentId"),
  };
  const fieldErrors: Partial<Record<BillField, ErrorCode>> = {};
  const money = parseMoneyInput(raw.amount);
  const day = /^\d{1,2}$/.test(raw.dueDay) ? Number(raw.dueDay) : 0;
  if (raw.name.length < 1 || raw.name.length > 60)
    fieldErrors.name = "bill.name";
  if (!money.ok || money.cents <= 0) fieldErrors.amount = "bill.amount";
  if (!validate(raw.categoryId)) fieldErrors.categoryId = "bill.category";
  if (
    !(
      raw.belongsTo === "shared" ||
      raw.belongsTo === "me" ||
      validate(raw.belongsTo)
    )
  ) {
    fieldErrors.belongsTo = "bill.invalid";
  }
  if (day < 1 || day > 31) fieldErrors.dueDay = "bill.day";
  if (raw.instrumentId !== "" && !validate(raw.instrumentId))
    fieldErrors.instrumentId = "bill.method";
  if (!MONTH.test(raw.startMonth)) fieldErrors.startMonth = "bill.month";
  if (
    raw.endMonth !== "" &&
    (!MONTH.test(raw.endMonth) || raw.endMonth < raw.startMonth)
  ) {
    fieldErrors.endMonth = "bill.month";
  }
  if (Object.keys(fieldErrors).length > 0 || !money.ok) {
    return { ok: false, fieldErrors, values: raw };
  }
  return {
    ok: true,
    data: {
      name: raw.name,
      amountMinor: money.cents,
      amountKind: raw.amountKind,
      ...(raw.instrumentId ? { instrumentId: raw.instrumentId } : {}),
      categoryId: raw.categoryId,
      belongsTo: raw.belongsTo,
      dueDay: day,
      startMonth: raw.startMonth,
      ...(raw.endMonth ? { endMonth: raw.endMonth } : {}),
    },
  };
}

export type BillPaymentData = {
  billId: string;
  instrumentId: string;
  amountMinor: number;
  paidDate: string;
  key: string;
};
type BillPaymentField = "amount" | "paidDate" | "instrumentId" | "billId";

// Confirmar o pagamento de uma conta fixa: valor real, data e como pagou.
export function parseBillPayment(
  form: FormData,
): FormResult<BillPaymentData, BillPaymentField> {
  const raw = {
    billId: text(form, "billId"),
    instrumentId: text(form, "instrumentId"),
    amount: text(form, "amount"),
    paidDate: text(form, "paidDate"),
    key: text(form, "key"),
  };
  const fieldErrors: Partial<Record<BillPaymentField, ErrorCode>> = {};
  const money = parseMoneyInput(raw.amount);
  if (!money.ok || money.cents <= 0) fieldErrors.amount = "bill.amount";
  if (!isValidCalendarDate(raw.paidDate)) fieldErrors.paidDate = "bill.date";
  if (!validate(raw.instrumentId)) fieldErrors.instrumentId = "bill.method";
  if (!validate(raw.billId) || !validate(raw.key)) {
    fieldErrors.billId = "bill.invalid";
  }
  if (Object.keys(fieldErrors).length > 0 || !money.ok) {
    return { ok: false, fieldErrors, values: raw };
  }
  return {
    ok: true,
    data: {
      billId: raw.billId,
      instrumentId: raw.instrumentId,
      amountMinor: money.cents,
      paidDate: raw.paidDate,
      key: raw.key,
    },
  };
}

export type BenefitCreditData = {
  instrumentId: string;
  amountMinor: number;
  date: string;
  key: string;
};
type BenefitCreditField = "amount" | "date" | "instrumentId";

// Recarga do VR: valor no formato do Brasil, data e qual VR.
export function parseBenefitCredit(
  form: FormData,
): FormResult<BenefitCreditData, BenefitCreditField> {
  const raw = {
    instrumentId: text(form, "instrumentId"),
    amount: text(form, "amount"),
    date: text(form, "date"),
    key: text(form, "key"),
  };
  const fieldErrors: Partial<Record<BenefitCreditField, ErrorCode>> = {};
  const money = parseMoneyInput(raw.amount);
  if (!money.ok || money.cents <= 0) fieldErrors.amount = "vr.amount";
  if (!isValidCalendarDate(raw.date)) fieldErrors.date = "vr.date";
  if (!validate(raw.instrumentId) || !validate(raw.key))
    fieldErrors.instrumentId = "vr.invalid";
  if (Object.keys(fieldErrors).length > 0 || !money.ok) {
    return { ok: false, fieldErrors, values: raw };
  }
  return {
    ok: true,
    data: {
      instrumentId: raw.instrumentId,
      amountMinor: money.cents,
      date: raw.date,
      key: raw.key,
    },
  };
}

// Foto do perfil: o navegador reduz a imagem antes de enviar. Aqui só aceito PNG, JPEG
// ou WebP em data URL e de tamanho pequeno. SVG fica de fora porque pode carregar script.
export const MAX_AVATAR_CHARS = 60_000;
const avatarPattern = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;

export type ProfileData = { name: string; avatar: string };
type ProfileField = "name" | "avatar";

// avatar: "keep" mantém, "remove" tira, ou a foto nova em data URL.
export function parseProfile(
  form: FormData,
): FormResult<ProfileData, ProfileField> {
  const name = text(form, "name").trim().replace(/\s+/g, " ");
  const avatar = text(form, "avatar");
  const fieldErrors: Partial<Record<ProfileField, ErrorCode>> = {};
  if (name.length < 1 || name.length > 60) fieldErrors.name = "profile.name";
  const photo = avatar !== "keep" && avatar !== "remove";
  if (
    photo &&
    (avatar.length > MAX_AVATAR_CHARS || !avatarPattern.test(avatar))
  )
    fieldErrors.avatar = "profile.avatar";
  if (Object.keys(fieldErrors).length > 0)
    return { ok: false, fieldErrors, values: { name } };
  return { ok: true, data: { name, avatar } };
}

export type IncomeData = {
  name: string;
  amountMinor: number;
  belongsTo: string;
  receiveDay: number;
  startMonth: string;
  endMonth?: string;
};
type IncomeField =
  | "name"
  | "amount"
  | "belongsTo"
  | "receiveDay"
  | "startMonth"
  | "endMonth";

// Receita prevista: nome, valor, de quem é, dia em que costuma receber e meses.
export function parseIncome(
  form: FormData,
): FormResult<IncomeData, IncomeField> {
  const raw = {
    name: text(form, "name").trim(),
    amount: text(form, "amount"),
    belongsTo: text(form, "belongsTo") || "shared",
    receiveDay: text(form, "receiveDay"),
    startMonth: text(form, "startMonth"),
    endMonth: text(form, "endMonth"),
  };
  const fieldErrors: Partial<Record<IncomeField, ErrorCode>> = {};
  const money = parseMoneyInput(raw.amount);
  const day = /^\d{1,2}$/.test(raw.receiveDay) ? Number(raw.receiveDay) : 0;
  if (raw.name.length < 1 || raw.name.length > 60)
    fieldErrors.name = "income.name";
  if (!money.ok || money.cents <= 0) fieldErrors.amount = "income.amount";
  if (
    !(
      raw.belongsTo === "shared" ||
      raw.belongsTo === "me" ||
      validate(raw.belongsTo)
    )
  )
    fieldErrors.belongsTo = "income.invalid";
  if (day < 1 || day > 31) fieldErrors.receiveDay = "income.day";
  if (!MONTH.test(raw.startMonth)) fieldErrors.startMonth = "income.month";
  if (
    raw.endMonth !== "" &&
    (!MONTH.test(raw.endMonth) || raw.endMonth < raw.startMonth)
  )
    fieldErrors.endMonth = "income.month";
  if (Object.keys(fieldErrors).length > 0 || !money.ok)
    return { ok: false, fieldErrors, values: raw };
  return {
    ok: true,
    data: {
      name: raw.name,
      amountMinor: money.cents,
      belongsTo: raw.belongsTo,
      receiveDay: day,
      startMonth: raw.startMonth,
      ...(raw.endMonth ? { endMonth: raw.endMonth } : {}),
    },
  };
}

export type IncomeReceiveData = {
  plannedId: string;
  amountMinor: number;
  receivedDate: string;
};
type IncomeReceiveField = "amount" | "receivedDate" | "plannedId";

// Marcar "recebi": valor real e data.
export function parseIncomeReceive(
  form: FormData,
): FormResult<IncomeReceiveData, IncomeReceiveField> {
  const raw = {
    plannedId: text(form, "plannedId"),
    amount: text(form, "amount"),
    receivedDate: text(form, "receivedDate"),
  };
  const fieldErrors: Partial<Record<IncomeReceiveField, ErrorCode>> = {};
  const money = parseMoneyInput(raw.amount);
  if (!money.ok || money.cents <= 0) fieldErrors.amount = "income.amount";
  if (!isValidCalendarDate(raw.receivedDate))
    fieldErrors.receivedDate = "income.date";
  if (!validate(raw.plannedId)) fieldErrors.plannedId = "income.invalid";
  if (Object.keys(fieldErrors).length > 0 || !money.ok)
    return { ok: false, fieldErrors, values: raw };
  return {
    ok: true,
    data: {
      plannedId: raw.plannedId,
      amountMinor: money.cents,
      receivedDate: raw.receivedDate,
    },
  };
}

const resetSchema = z.object({
  token: z.string().min(10, code("password.required")),
  password: z
    .string()
    .min(10, code("password.tooShort"))
    .max(128, code("password.tooLong")),
});
export const parseReset = (f: FormData) =>
  run(resetSchema, f, ["token", "password"], []);

const forgotSchema = z.object({ email });
export const parseForgot = (f: FormData) =>
  run(forgotSchema, f, ["email"], ["email"]);
