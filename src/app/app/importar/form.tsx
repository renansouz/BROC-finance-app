"use client";

import { useActionState } from "react";
import { type ImportState, importSheetAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import type { Messages } from "@/i18n";

type Props = { copy: Messages["sheet"]; errors: Messages["errors"] };
const SHOWN = 10;

export function ImportForm({ copy, errors }: Props) {
  const [state, action, pending] = useActionState<ImportState, FormData>(
    importSheetAction,
    {},
  );
  const fill = (t: string, v: Record<string, string | number>) =>
    Object.entries(v).reduce((s, [k, x]) => s.replace(`{${k}}`, String(x)), t);
  const reasons: string[] = [];
  if (state.formError) reasons.push(errors[state.formError]);
  if (state.sheetError)
    reasons.push(
      fill(copy.sheetErrors[state.sheetError], { line: state.line ?? "" }),
    );
  if (state.rules) reasons.push(fill(copy.rules, { line: state.line ?? "" }));
  if (state.duplicate) reasons.push(copy.duplicate);
  const rows = state.rowErrors ?? [];
  for (const e of rows.slice(0, SHOWN))
    reasons.push(
      fill(copy.rowError, {
        line: e.line,
        problem: copy.fields[e.field as keyof typeof copy.fields],
      }),
    );
  if (rows.length > SHOWN)
    reasons.push(fill(copy.moreErrors, { n: rows.length - SHOWN }));
  return (
    <form action={action} className="flex flex-col gap-4">
      {reasons.length > 0 ? (
        <div
          role="alert"
          className="rounded-2xl border-2 border-danger/40 bg-danger/10 px-4 py-3"
        >
          <p className="text-base font-bold text-danger">{copy.rejected}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink">
            {reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="file" className="text-sm font-semibold text-ink">
          {copy.file}
        </label>
        <input
          id="file"
          name="file"
          type="file"
          accept=".csv,text/csv"
          className="min-h-12 w-full rounded-2xl border-2 border-line bg-surface px-3 py-2 text-base text-ink file:mr-3 file:rounded-full file:border-0 file:bg-primary file:px-4 file:py-2 file:text-sm file:font-semibold file:text-on-primary"
        />
      </div>
      <Button type="submit" pending={pending}>
        {copy.submit}
      </Button>
    </form>
  );
}
