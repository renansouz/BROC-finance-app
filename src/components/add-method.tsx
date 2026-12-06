"use client";

import { useId, useState } from "react";
import { type AddMethodResult, addMethodAction } from "@/app/actions";
import { ChipGroup } from "@/components/ui/chip-group";
import type { PaymentKind } from "@/domain/payments/kinds";
import type { Messages } from "@/i18n";

type Props = {
  family: boolean;
  firstName: string;
  payment: Messages["payment"];
  copy: Messages["methods"];
  errors: Messages["errors"];
  // Avisa quem chamou do meio criado (a tela de lançar já o deixa escolhido).
  onAdded: (m: { id: string; name: string; credit: boolean }) => void;
};

const kinds: PaymentKind[] = [
  "pix",
  "debit",
  "credit",
  "cash",
  "benefit",
  "other",
];
const input =
  "min-h-12 w-full rounded-xl border-2 border-line bg-surface px-4 text-base text-ink focus-visible:border-primary focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-brand-leaf/40";

// "+ Novo meio": cadastra um meio sem sair da tela. Não é um <form>, porque fica
// dentro do formulário de gasto (formulário dentro de formulário não existe em HTML).
export function AddMethod({
  family,
  firstName,
  payment,
  copy,
  errors,
  onAdded,
}: Props) {
  const base = useId();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<PaymentKind>("pix");
  const [payer, setPayer] = useState<"me" | "shared">(family ? "shared" : "me");
  const [name, setName] = useState("");
  const [touched, setTouched] = useState(false);
  const [closing, setClosing] = useState("");
  const [due, setDue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const suggest = (k: PaymentKind, p: "me" | "shared") =>
    family && p === "me"
      ? `${payment.suggested[k]} ${firstName}`
      : payment.suggested[k];
  const pickKind = (k: PaymentKind) => {
    setKind(k);
    if (!touched) setName(suggest(k, payer));
  };
  const pickPayer = (p: "me" | "shared") => {
    setPayer(p);
    if (!touched) setName(suggest(kind, p));
  };
  const day = (v: string) => (/^\d{1,2}$/.test(v) ? Number(v) : undefined);

  const submit = async () => {
    setPending(true);
    setError(null);
    let res: AddMethodResult;
    try {
      res = await addMethodAction({
        name: name || suggest(kind, payer),
        kind,
        payer,
        ...(kind === "credit"
          ? { closingDay: day(closing), dueDay: day(due) }
          : {}),
      });
    } catch {
      res = { ok: false, error: "system" };
    }
    setPending(false);
    if (!res.ok) {
      setError(errors[res.error]);
      return;
    }
    onAdded({ id: res.id, name: res.name, credit: res.credit });
    setOpen(false);
    setName("");
    setTouched(false);
    setClosing("");
    setDue("");
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setName(suggest(kind, payer));
          setOpen(true);
        }}
        className="inline-flex min-h-11 items-center self-start rounded-full px-3 text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-brand-leaf"
      >
        {copy.addShort}
      </button>
    );
  }
  return (
    <fieldset className="flex flex-col gap-3 rounded-2xl border-2 border-line bg-surface p-4">
      <legend className="px-1 text-sm font-bold text-ink">
        {copy.addTitle}
      </legend>
      <ChipGroup
        name={`${base}-kind`}
        legend={copy.kind}
        options={kinds.map((k) => ({ value: k, label: payment.kinds[k] }))}
        value={kind}
        onChange={(v) => pickKind(v as PaymentKind)}
      />
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={`${base}-name`}
          className="text-sm font-semibold text-ink"
        >
          {payment.nameLabel}
        </label>
        <input
          id={`${base}-name`}
          value={name}
          maxLength={40}
          autoComplete="off"
          onChange={(e) => {
            setName(e.target.value);
            setTouched(true);
          }}
          className={input}
        />
      </div>
      {family ? (
        <ChipGroup
          name={`${base}-payer`}
          legend={payment.payerLabel}
          options={[
            { value: "shared", label: payment.payerShared },
            { value: "me", label: payment.payerMe },
          ]}
          value={payer}
          onChange={(v) => pickPayer(v as "me" | "shared")}
        />
      ) : null}
      {kind === "credit" ? (
        <div className="flex gap-3">
          <div className="flex flex-1 flex-col gap-1.5">
            <label
              htmlFor={`${base}-closing`}
              className="text-sm font-semibold text-ink"
            >
              {payment.closingLabel}
            </label>
            <input
              id={`${base}-closing`}
              value={closing}
              inputMode="numeric"
              maxLength={2}
              autoComplete="off"
              onChange={(e) => setClosing(e.target.value)}
              className={input}
            />
          </div>
          <div className="flex flex-1 flex-col gap-1.5">
            <label
              htmlFor={`${base}-due`}
              className="text-sm font-semibold text-ink"
            >
              {payment.dueLabel}
            </label>
            <input
              id={`${base}-due`}
              value={due}
              inputMode="numeric"
              maxLength={2}
              autoComplete="off"
              onChange={(e) => setDue(e.target.value)}
              className={input}
            />
          </div>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm font-semibold text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={submit}
          className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-bold text-on-primary disabled:opacity-60 focus-visible:outline-3 focus-visible:outline-brand-leaf"
        >
          {copy.addSubmit}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-muted hover:text-ink focus-visible:outline-3 focus-visible:outline-brand-leaf"
        >
          {copy.cancel}
        </button>
      </div>
    </fieldset>
  );
}
