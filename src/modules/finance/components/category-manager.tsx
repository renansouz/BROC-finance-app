"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/core/action-kit";
import { fill, type Messages } from "@/core/i18n";
import {
  addCategoryAction,
  removeCategoryAction,
  renameCategoryAction,
} from "@/modules/finance/actions";
import { Button } from "@/ui/button";
import { Field } from "@/ui/field";
import { FormMessage } from "@/ui/form-message";

export type CategoryItem = { id: string; label: string; custom: boolean };

type Props = {
  items: CategoryItem[];
  from: "comecar" | "conta";
  copy: Messages["categoryPage"];
  errors: Messages["errors"];
};

const ghost =
  "inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold focus-visible:outline-3 focus-visible:outline-brand-leaf";

function Row({
  item,
  from,
  copy,
  errors,
}: { item: CategoryItem } & Omit<Props, "items">) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [removed, removeAction, removing] = useActionState<FormState, FormData>(
    removeCategoryAction,
    {},
  );
  const [renamed, renameAction, renaming] = useActionState<FormState, FormData>(
    renameCategoryAction,
    {},
  );
  const nameError = renamed.fieldErrors?.name;
  return (
    <li className="flex flex-col gap-2 px-4 py-2">
      {editing ? (
        <form action={renameAction} noValidate className="flex flex-col gap-2">
          <input type="hidden" name="id" value={item.id} />
          <input type="hidden" name="from" value={from} />
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={`name-${item.id}`}
              className="text-sm font-semibold text-ink"
            >
              {copy.newName}
            </label>
            <input
              id={`name-${item.id}`}
              name="name"
              defaultValue={renamed.values?.name ?? item.label}
              autoComplete="off"
              maxLength={60}
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? `name-${item.id}-erro` : undefined}
              className="min-h-12 w-full rounded-xl border-2 border-line bg-surface px-4 text-base text-ink focus-visible:border-primary focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-brand-leaf/40 aria-invalid:border-danger"
            />
            {nameError ? (
              <p
                id={`name-${item.id}-erro`}
                role="alert"
                className="text-sm font-semibold text-danger"
              >
                {errors[nameError]}
              </p>
            ) : null}
          </div>
          <div className="flex gap-2">
            <Button type="submit" pending={renaming}>
              {copy.save}
            </Button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className={`${ghost} text-muted hover:text-ink`}
            >
              {copy.cancel}
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <span className="min-w-0 flex-1 break-words text-base font-semibold text-ink">
            {item.label}
          </span>
          <div className="flex items-center">
            {item.custom ? (
              <button
                type="button"
                onClick={() => setEditing(true)}
                aria-label={fill(copy.renameLabel, { name: item.label })}
                className={`${ghost} text-primary hover:underline`}
              >
                {copy.rename}
              </button>
            ) : null}
            <form action={removeAction}>
              <input type="hidden" name="id" value={item.id} />
              <input type="hidden" name="from" value={from} />
              {confirming ? (
                <button
                  key="confirmar"
                  type="submit"
                  disabled={removing}
                  aria-label={fill(copy.removeLabel, { name: item.label })}
                  className={`${ghost} font-bold text-danger disabled:opacity-60`}
                >
                  {copy.confirmRemove}
                </button>
              ) : (
                <button
                  key="excluir"
                  type="button"
                  onClick={() => setConfirming(true)}
                  aria-label={fill(copy.removeLabel, { name: item.label })}
                  className={`${ghost} text-muted hover:text-danger`}
                >
                  {copy.remove}
                </button>
              )}
            </form>
          </div>
        </div>
      )}
      <FormMessage>
        {removed.formError ? errors[removed.formError] : undefined}
      </FormMessage>
    </li>
  );
}

export function CategoryManager({ items, from, copy, errors }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    addCategoryAction,
    {},
  );
  const nameError = state.fieldErrors?.name;
  return (
    <div className="flex flex-col gap-6">
      <ul
        aria-label={copy.list}
        className="divide-y divide-line overflow-hidden rounded-2xl border-2 border-line bg-surface"
      >
        {items.map((item) => (
          <Row
            key={item.id}
            item={item}
            from={from}
            copy={copy}
            errors={errors}
          />
        ))}
      </ul>
      <form action={action} noValidate className="flex flex-col gap-3">
        <input type="hidden" name="from" value={from} />
        <FormMessage>
          {state.formError ? errors[state.formError] : undefined}
        </FormMessage>
        <Field
          name="name"
          label={copy.add}
          placeholder={copy.addPlaceholder}
          autoComplete="off"
          maxLength={60}
          defaultValue={state.values?.name}
          error={nameError ? errors[nameError] : undefined}
        />
        <Button type="submit" variant="secondary" pending={pending}>
          {copy.addSubmit}
        </Button>
      </form>
    </div>
  );
}
