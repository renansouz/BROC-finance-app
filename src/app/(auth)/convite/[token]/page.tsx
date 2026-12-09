import Link from "next/link";
import { Suspense } from "react";
import { getCurrentUser } from "@/core/auth/session";
import { getDb } from "@/core/db/client";
import { fill } from "@/core/i18n";
import { pageMeta } from "@/core/i18n/meta";
import { getMessages } from "@/core/i18n/server";
import { InviteError, previewInvite } from "@/core/invites/service";
import { buttonClass } from "@/ui/button";
import { Loading } from "@/ui/loading";
import { Mascot } from "@/ui/mascot";
import { AcceptForm } from "./form";

// The token is in the URL: noindex and no referrer.
export const generateMetadata = () =>
  pageMeta((m) => m.invite.metaTitle, { referrer: "no-referrer" });

export default function InvitePage({ params }: PageProps<"/convite/[token]">) {
  return (
    <Suspense fallback={<Loading />}>
      <Invite params={params} />
    </Suspense>
  );
}

async function Invite({
  params,
}: Pick<PageProps<"/convite/[token]">, "params">) {
  const m = await getMessages();
  const user = await getCurrentUser();
  const { token } = await params;
  let invite: Awaited<ReturnType<typeof previewInvite>>;
  try {
    invite = await previewInvite(getDb(), token);
  } catch (err) {
    if (!(err instanceof InviteError)) throw err;
    return (
      <section className="flex flex-1 flex-col items-center justify-center gap-4 text-center animate-rise">
        <Mascot pose="thinking" size={110} />
        <h1 className="font-display text-2xl font-bold text-ink">
          {m.invite.invalidTitle}
        </h1>
        <p className="text-base text-muted">{m.errors["invite.invalid"]}</p>
        <Link
          href={user ? "/app" : "/"}
          className={buttonClass("secondary", "mt-2")}
        >
          {user ? m.invite.toHome : m.invite.backToStart}
        </Link>
      </section>
    );
  }
  const next = encodeURIComponent(`/convite/${token}`);
  return (
    <>
      <header className="flex items-end gap-3 pt-[clamp(0.75rem,4dvh,2rem)] pb-[clamp(0.75rem,3dvh,1.5rem)]">
        <Mascot
          pose="waving"
          size={84}
          fluid="h-[min(11dvh,99px)]"
          priority
          className="animate-rise"
        />
        <h1 className="pb-1 font-display text-3xl font-bold leading-tight text-ink animate-rise [animation-delay:60ms]">
          {fill(m.invite.title, { inviter: invite.inviterName })}
        </h1>
      </header>
      <p className="text-base text-muted">
        {fill(m.invite.lead, {
          house: invite.houseName,
          person: invite.personName,
        })}
      </p>
      <div className="mt-auto flex flex-col gap-3 pt-6">
        {user ? (
          <>
            <p className="text-center text-sm text-muted">
              {fill(m.invite.connectedAs, { name: user.name })}
            </p>
            <AcceptForm token={token} copy={m.invite} errors={m.errors} />
          </>
        ) : (
          <>
            <Link href={`/cadastrar?next=${next}`} className={buttonClass()}>
              {m.invite.createAccount}
            </Link>
            <Link
              href={`/entrar?next=${next}`}
              className={buttonClass("secondary")}
            >
              {m.invite.haveAccount}
            </Link>
          </>
        )}
      </div>
    </>
  );
}
