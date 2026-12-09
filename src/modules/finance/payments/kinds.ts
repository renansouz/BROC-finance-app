// No DB imports here, so form validation can use it on the client.
export const paymentKinds = [
  "pix",
  "debit",
  "credit",
  "cash",
  "benefit",
  "other",
] as const;
export type PaymentKind = (typeof paymentKinds)[number];
