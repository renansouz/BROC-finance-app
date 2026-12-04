import { redirect } from "next/navigation";
import { revokeInviteAction } from "@/app/actions";
import { PageShell } from "@/components/page-shell";
import { PageTitle } from "@/components/page-title";
import { fill } from "@/i18n";
import { pageMeta } from "@/i18n/meta";
import { getMessages } from "@/i18n/server";
import { stepPath } from "@/lib/onboarding";
import {
  currentStep,
  firstName,
  openInvitesOf,
  peopleOf,
  requireUser,
} from "@/lib/session";
import { InviteCard } from "./card";

export const generateMetadata = () => pageMeta((m) => m.inviteManage.metaTitle);

export default function ConvidarPage() {
  return (
    <PageShell backHref="/app" back={(m) => m.inviteManage.back}>
      <Gate />
    </PageShell>
  );
}

async function Gate() {
  const m = await getMessages();
  const user = await requireUser();
  const current = await currentStep(user.id);
  if (current.step !== "done") redirect(stepPath(current.step));
  const waiting = (await peopleOf(current.house.workspaceId)).filter(
    (p) => !p.hasLogin,
  );
  const open = new Set(await openInvitesOf(current.house.workspaceId));
  return (
    <>
      <PageTitle title={m.inviteManage.title} lead={m.inviteManage.lead} />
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
