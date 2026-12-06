import { describe, expect, it } from "vitest";
import { parseBill, parseBillPayment } from "@/lib/forms";

const C = "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b";
const I = "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c";
const K = "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5d";
function form(base: Record<string, string>, over: Record<string, string> = {}) {
  const f = new FormData();
  for (const [k, v] of Object.entries({ ...base, ...over })) f.set(k, v);
  return f;
}
const bill = {
  name: "Aluguel",
  amount: "1.500,00",
  categoryId: C,
  belongsTo: "shared",
  dueDay: "10",
  startMonth: "2026-12",
  endMonth: "",
};
const payment = {
  billId: C,
  instrumentId: I,
  amount: "1.523,00",
  paidDate: "2026-12-04",
  key: K,
};

describe("parseBill", () => {
  it("lê o valor do Brasil, o dia e os meses", () => {
    expect(parseBill(form(bill))).toEqual({
      ok: true,
      data: {
        name: "Aluguel",
        amountMinor: 150_000,
        amountKind: "fixed",
        categoryId: C,
        belongsTo: "shared",
        dueDay: 10,
        startMonth: "2026-12",
      },
    });
  });

  it("o tipo de valor e o meio padrão entram; valor desconhecido vira fixo", () => {
    const r = parseBill(
      form(bill, { amountKind: "variable", instrumentId: I }),
    );
    expect(r.ok && r.data).toMatchObject({
      amountKind: "variable",
      instrumentId: I,
    });
    const odd = parseBill(form(bill, { amountKind: "qualquer" }));
    expect(odd.ok && odd.data.amountKind).toBe("fixed");
    expect(parseBill(form(bill, { instrumentId: "x" }))).toMatchObject({
      ok: false,
      fieldErrors: { instrumentId: "bill.method" },
    });
  });

  it("fim vazio some; fim preenchido vai", () => {
    const r = parseBill(form(bill, { endMonth: "2027-06" }));
    expect(r.ok && r.data.endMonth).toBe("2027-06");
  });

  it.each([
    ["name", "   ", "bill.name"],
    ["name", "x".repeat(61), "bill.name"],
    ["amount", "0", "bill.amount"],
    ["amount", "abc", "bill.amount"],
    ["categoryId", "x", "bill.category"],
    ["belongsTo", "x", "bill.invalid"],
    ["dueDay", "0", "bill.day"],
    ["dueDay", "32", "bill.day"],
    ["dueDay", "1a", "bill.day"],
    ["startMonth", "2026-13", "bill.month"],
    ["endMonth", "2026-11", "bill.month"],
  ])("recusa %s = %s", (field, value, code) => {
    const r = parseBill(form(bill, { [field]: value }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.values(r.fieldErrors)).toContain(code);
  });
});

describe("parseBillPayment", () => {
  it("lê valor, data, meio e chave", () => {
    expect(parseBillPayment(form(payment))).toEqual({
      ok: true,
      data: {
        billId: C,
        instrumentId: I,
        amountMinor: 152_300,
        paidDate: "2026-12-04",
        key: K,
      },
    });
  });

  it.each([
    ["amount", "0", "bill.amount"],
    ["paidDate", "2026-02-30", "bill.date"],
    ["instrumentId", "x", "bill.method"],
    ["billId", "x", "bill.invalid"],
    ["key", "x", "bill.invalid"],
  ])("recusa %s = %s", (field, value, code) => {
    const r = parseBillPayment(form(payment, { [field]: value }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.values(r.fieldErrors)).toContain(code);
  });
});
