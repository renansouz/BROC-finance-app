"use client";

import { useActionState, useEffect, useState } from "react";
import { createInviteAction, type InviteState } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { fill, type Messages } from "@/i18n";

type Props = {
  memberId: string;
  name: string;
  inviterName: string;
  generateLabel: string;
  copy: Messages["inviteManage"];
  errors: Messages["errors"];
};

export function InviteCard({
  memberId,
  name,
  inviterName,
  generateLabel,
  copy,
  errors,
}: Props) {
  const [state, action, pending] = useActionState<InviteState, FormData>(
    createInviteAction,
    {},
  );
  const [copied, setCopied] = useState(false);
  // A folha de compartilhar do celular (WhatsApp, Mensagens, E-mail...) só existe em
  // alguns aparelhos: decide depois de montar, para o servidor e o navegador baterem.
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(typeof navigator.share === "function"), []);
  const text = (l: string) =>
    fill(copy.whatsappText, { inviter: inviterName, link: l });

  async function shareLink() {
    if (!link) return;
    try {
      await navigator.share({ text: text(link) });
    } catch {
      // Cancelado pela pessoa: nada a fazer.
    }
  }
  const link = state.link;

  async function copyLink() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      // Sem permissão para copiar: o campo continua selecionável à mão.
      setCopied(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border-2 border-line bg-surface p-4">
      <h2 className="font-display text-lg font-bold text-ink">{name}</h2>
      <FormMessage>
        {state.formError ? errors[state.formError] : undefined}
      </FormMessage>
      {link ? (
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
            {copy.linkLabel}
            <input
              readOnly
              value={link}
              onFocus={(e) => e.currentTarget.select()}
              className="min-h-12 w-full rounded-xl border-2 border-line bg-bg px-3 text-sm font-normal text-ink"
            />
          </label>
          {canShare ? (
            <Button type="button" onClick={shareLink}>
              {copy.share}
            </Button>
          ) : null}
          <Button
            type="button"
            variant={canShare ? "secondary" : "primary"}
            onClick={copyLink}
          >
            {copy.copy}
          </Button>
          <p role="status" className="min-h-5 text-center text-sm text-primary">
            {copied ? copy.copied : ""}
          </p>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(text(link))}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 w-full items-center justify-center rounded-full border-2 border-b-4 border-line bg-surface px-6 text-base font-semibold text-ink"
          >
            {copy.whatsapp}
          </a>
          <p className="text-sm text-muted">{copy.expires}</p>
        </div>
      ) : null}
      <form action={action}>
        <input type="hidden" name="memberId" value={memberId} />
        <Button
          type="submit"
          variant={link ? "ghost" : "primary"}
          pending={pending}
        >
          {link ? copy.regenerate : generateLabel}
        </Button>
      </form>
    </div>
  );
}
