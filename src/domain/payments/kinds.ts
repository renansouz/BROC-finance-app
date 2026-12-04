// Tipos de meio de pagamento que a pessoa escolhe. Arquivo sem banco, para a
// validação dos formulários poder usar sem puxar o driver do Postgres.
export const paymentKinds = [
  "pix",
  "debit",
  "credit",
  "cash",
  "benefit",
  "other",
] as const;
export type PaymentKind = (typeof paymentKinds)[number];
