import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { revokeInviteAction } from "@/app/actions";
import { Mascot } from "@/components/mascot";
import { Wordmark } from "@/components/wordmark";
import { fill, getMessages } from "@/i18n";
import { stepPath } from "@/lib/onboarding";
import {
  currentStep,
  firstName,
  openInvitesOf,
  peopleOf,
  requireUser,
} from "@/lib/session";
import { InviteCard } from "./card";

export const metadata: Metadata = {
  title: getMessages().inviteManage.metaTitle,
  robots: { index: false, follow: false },
};

export default function ConvidarPage() {
  const m = getMessages();
  return (
    <main className="flex min-h-dvh flex-col bg-bg px-5 pt-[max(env(safe-area-inset-top),1rem)] pb-[max(env(safe-area-inset-bottom),1.5rem)]">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <header className="flex min-h-12 items-center justify-between">
          <Wordmark className="text-2xl text-ink" />
          <Link
            href="/app"
            className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold text-muted hover:text-ink focus-visible:outline-3 focus-visible:outline-brand-leaf"
          >
            {m.inviteManage.back}
          </Link>
        </header>
        <Suspense
          fallback={
            <div
              className="flex flex-1 items-center justify-center"
              aria-busy="true"
            >
              <Mascot pose="pensando" size={96} />
            </div>
          }
        >
          <Gate />
        </Suspense>
      </div>
    </main>
  );
}

async function Gate() {
  const m = getMessages();
  const user = await requireUser();
  const current = await currentStep(user.id);
  if (current.step !== "done") redirect(stepPath(current.step));
  const waiting = (await peopleOf(current.house.workspaceId)).filter(
    (p) => !p.hasLogin,
  );
  const open = new Set(await openInvitesOf(current.house.workspaceId));
  return (
    <>
      <section className="pt-[clamp(0.75rem,3dvh,1.5rem)] pb-4 animate-rise">
        <h1 className="font-display text-[clamp(1.6rem,7.5vw,2rem)] font-bold leading-tight text-ink">
          {m.inviteManage.title}
        </h1>
        <p className="mt-2 text-base text-muted">{m.inviteManage.lead}</p>
      </section>
      {waiting.length === 0 ? (
        <p className="rounded-2xl border-2 border-line bg-surface px-5 py-4 text-base text-muted">
          {m.inviteManage.everyoneIn}
        </p>
      ) : (
        <ul className="flex flex-col gap-4">
          {waiting.map((p) => (
            <li key={p.memberId}>
              <InviteCard
                memberId={p.memberId}
                name={p.displayName}
                inviterName={firstName(user.name)}
                copy={m.inviteManage}
                errors={m.errors}
                generateLabel={fill(m.inviteManage.generate, {
                  name: p.displayName,
                })}
              />
              {open.has(p.memberId) ? (
                <form action={revokeInviteAction} className="mt-1">
                  <input type="hidden" name="memberId" value={p.memberId} />
                  <p className="px-1 text-sm text-muted">
                    {fill(m.inviteManage.openNote, { name: p.displayName })}
                  </p>
                  <button
                    type="submit"
                    className="min-h-11 rounded-full px-3 text-sm font-semibold text-muted hover:text-danger focus-visible:outline-3 focus-visible:outline-brand-leaf"
                  >
                    {fill(m.inviteManage.revoke, { name: p.displayName })}
                  </button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
