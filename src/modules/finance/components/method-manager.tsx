"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import type { FormState } from "@/core/action-kit";
import { fill, type Messages } from "@/core/i18n";
import {
  deleteMethodAction,
  renameMethodAction,
} from "@/modules/finance/actions";
import { Button } from "@/ui/button";
import { FormMessage } from "@/ui/form-message";
import { AddMethod } from "./add-method";

export type MethodItem = { id: string; name: string };

type Props = {
  items: MethodItem[];
  family: boolean;
  firstName: string;
  payment: Messages["payment"];
  copy: Messages["methods"];
  errors: Messages["errors"];
};

const ghost =
  "inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold focus-visible:outline-3 focus-visible:outline-brand-leaf";

function Row({
  item,
  copy,
  errors,
}: { item: MethodItem } & Pick<Props, "copy" | "errors">) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [removed, removeAction, removing] = useActionState<FormState, FormData>(
    deleteMethodAction,
    {},
  );
  const [renamed, renameAction, renaming] = useActionState<FormState, FormData>(
    renameMethodAction,
    {},
  );
  const nameError = renamed.fieldErrors?.name;
  return (
    <li className="flex flex-col gap-2 px-4 py-2">
      {editing ? (
        <form action={renameAction} noValidate className="flex flex-col gap-2">
          <input type="hidden" name="id" value={item.id} />
          <label
            htmlFor={`name-${item.id}`}
            className="text-sm font-semibold text-ink"
          >
            {copy.newName}
          </label>
          <input
            id={`name-${item.id}`}
            name="name"
            defaultValue={renamed.values?.name ?? item.name}
            autoComplete="off"
            maxLength={40}
            aria-invalid={nameError ? true : undefined}
            className="min-h-12 w-full rounded-xl border-2 border-line bg-surface px-4 text-base text-ink focus-visible:border-primary focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-brand-leaf/40 aria-invalid:border-danger"
          />
          {nameError ? (
            <p role="alert" className="text-sm font-semibold text-danger">
              {errors[nameError]}
            </p>
          ) : null}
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
            {item.name}
          </span>
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => setEditing(true)}
              aria-label={fill(copy.renameLabel, { name: item.name })}
              className={`${ghost} text-primary hover:underline`}
            >
              {copy.rename}
            </button>
            <form action={removeAction}>
              <input type="hidden" name="id" value={item.id} />
              {confirming ? (
                <button
                  key="confirmar"
                  type="submit"
                  disabled={removing}
                  aria-label={fill(copy.deleteLabel, { name: item.name })}
                  className={`${ghost} font-bold text-danger disabled:opacity-60`}
                >
                  {copy.confirmDelete}
                </button>
              ) : (
                <button
                  key="excluir"
                  type="button"
                  onClick={() => setConfirming(true)}
                  aria-label={fill(copy.deleteLabel, { name: item.name })}
                  className={`${ghost} text-muted hover:text-danger`}
                >
                  {copy.delete}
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

export function MethodManager({
  items,
  family,
  firstName,
  payment,
  copy,
  errors,
}: Props) {
  const router = useRouter();
  return (
    <div className="flex flex-col gap-6">
      {items.length === 0 ? (
        <p className="rounded-2xl border-2 border-line bg-surface px-5 py-4 text-base text-muted">
          {copy.empty}
        </p>
      ) : (
        <ul
          aria-label={copy.list}
          className="divide-y divide-line overflow-hidden rounded-2xl border-2 border-line bg-surface"
        >
          {items.map((item) => (
            <Row key={item.id} item={item} copy={copy} errors={errors} />
          ))}
        </ul>
      )}
      <AddMethod
        family={family}
        firstName={firstName}
        payment={payment}
        copy={copy}
        errors={errors}
        onAdded={() => router.refresh()}
      />
    </div>
  );
}
