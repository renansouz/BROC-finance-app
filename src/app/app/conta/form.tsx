"use client";

import { useActionState, useRef, useState } from "react";
import { type FormState, updateProfileAction } from "@/app/actions";
import { Avatar } from "@/components/avatar";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import type { Messages } from "@/i18n";

type Props = {
  name: string;
  image: string | null;
  copy: Messages["account"];
  errors: Messages["errors"];
};

const SIZE = 256;

// Reduz a foto no próprio aparelho: quadrado de 256 px em JPEG. Assim ela é pequena
// o bastante para guardar na conta sem servidor de arquivos.
async function shrink(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    SIZE,
    SIZE,
  );
  return canvas.toDataURL("image/jpeg", 0.8);
}

export function ProfileForm({ name, image, copy, errors }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    updateProfileAction,
    {},
  );
  // "keep" mantém a foto, "remove" tira, ou a foto nova já reduzida.
  const [avatar, setAvatar] = useState("keep");
  const [failed, setFailed] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const shown = avatar === "keep" ? image : avatar === "remove" ? null : avatar;
  const displayName = state.values?.name ?? name;
  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      <FormMessage>
        {state.formError ? errors[state.formError] : undefined}
      </FormMessage>
      <input type="hidden" name="avatar" value={avatar} />
      <div className="flex items-center gap-4">
        <Avatar name={displayName} image={shown} size={72} />
        <div className="flex flex-col items-start gap-1">
          <button
            type="button"
            onClick={() => file.current?.click()}
            className="min-h-11 rounded-full px-3 text-sm font-semibold text-primary hover:underline focus-visible:outline-3 focus-visible:outline-brand-leaf"
          >
            {shown ? copy.changePhoto : copy.choosePhoto}
          </button>
          {shown ? (
            <button
              type="button"
              onClick={() => setAvatar("remove")}
              className="min-h-11 rounded-full px-3 text-sm font-semibold text-muted hover:text-danger focus-visible:outline-3 focus-visible:outline-brand-leaf"
            >
              {copy.removePhoto}
            </button>
          ) : null}
        </div>
        <input
          ref={file}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          aria-label={copy.photo}
          tabIndex={-1}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            try {
              setAvatar(await shrink(f));
              setFailed(false);
            } catch {
              setFailed(true);
            }
          }}
        />
      </div>
      <p className="text-sm text-muted">{copy.photoHint}</p>
      {failed || state.fieldErrors?.avatar ? (
        <p role="alert" className="text-sm font-semibold text-danger">
          {errors["profile.avatar"]}
        </p>
      ) : null}
      <Field
        name="name"
        label={copy.name}
        autoComplete="name"
        defaultValue={displayName}
        error={
          state.fieldErrors?.name ? errors[state.fieldErrors.name] : undefined
        }
      />
      <Button type="submit" pending={pending}>
        {copy.save}
      </Button>
    </form>
  );
}
