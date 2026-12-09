import Link from "next/link";
import { redirect } from "next/navigation";
import { currentStep, requireUser } from "@/core/auth/session";
import { pageMeta } from "@/core/i18n/meta";
import { getMessages } from "@/core/i18n/server";
import { stepPath } from "@/core/onboarding";
import { PageShell } from "@/ui/page-shell";
import { PageTitle } from "@/ui/page-title";
import { DeleteAccountForm } from "./delete-form";

export const generateMetadata = () =>
  pageMeta((m) => m.deleteAccount.metaTitle);

export default function DeleteAccountPage() {
  return (
    <PageShell backHref="/app/conta" back={(m) => m.deleteAccount.back}>
      <Content />
    </PageShell>
  );
}

async function Content() {
  const m = await getMessages();
  const user = await requireUser();
  const current = await currentStep(user.id);
  if (current.step !== "done") redirect(stepPath(current.step));
  const c = m.deleteAccount;
  return (
    <>
      <PageTitle title={c.title} lead={c.lead} />
      <section className="flex flex-col gap-3">
        <div className="rounded-2xl border-2 border-line bg-surface px-4 py-3">
          <h2 className="text-sm font-bold text-ink">{c.aloneTitle}</h2>
          <p className="text-sm text-muted">{c.aloneBody}</p>
        </div>
        <div className="rounded-2xl border-2 border-line bg-surface px-4 py-3">
          <h2 className="text-sm font-bold text-ink">{c.sharedTitle}</h2>
          <p className="text-sm text-muted">{c.sharedBody}</p>
        </div>
        <p className="text-sm text-muted">{c.exportHint}</p>
      </section>
      <div className="mt-6 flex flex-col gap-3">
        <DeleteAccountForm copy={c} errors={m.errors} />
        <Link
          href="/app/conta"
          className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-brand-leaf"
        >
          {c.cancel}
        </Link>
      </div>
    </>
  );
}
