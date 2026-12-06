import { redirect } from "next/navigation";
import { signOutAction } from "@/app/actions";
import { LanguageSwitch } from "@/components/language-switch";
import { LinkCard } from "@/components/link-card";
import { Notice } from "@/components/notice";
import { PageShell } from "@/components/page-shell";
import { PageTitle } from "@/components/page-title";
import { ThemePicker } from "@/components/theme-picker";
import { pageMeta } from "@/i18n/meta";
import { getLocale, getMessages } from "@/i18n/server";
import { stepPath } from "@/lib/onboarding";
import { currentStep, requireUser } from "@/lib/session";
import { ProfileForm } from "./form";

export const generateMetadata = () => pageMeta((m) => m.account.metaTitle);

export default function AccountPage({ searchParams }: PageProps<"/app/conta">) {
  return (
    <PageShell backHref="/app" back={(m) => m.account.back}>
      <Content searchParams={searchParams} />
    </PageShell>
  );
}

async function Content({
  searchParams,
}: Pick<PageProps<"/app/conta">, "searchParams">) {
  const m = await getMessages();
  const user = await requireUser();
  const current = await currentStep(user.id);
  if (current.step !== "done") redirect(stepPath(current.step));
  const { salvo } = await searchParams;
  return (
    <>
      <PageTitle title={m.account.title} />
      {salvo ? <Notice params={["salvo"]}>{m.account.saved}</Notice> : null}
      <ProfileForm
        name={user.name}
        image={user.image}
        copy={m.account}
        errors={m.errors}
      />
      <div className="mt-8">
        <ThemePicker
          legend={m.account.appearance}
          hint={m.account.appearanceHint}
          labels={{
            light: m.account.themeLight,
            dark: m.account.themeDark,
            system: m.account.themeSystem,
          }}
        />
      </div>
      <div className="mt-8">
        <LanguageSwitch
          current={await getLocale()}
          legend={m.account.languageLabel}
          hint={m.account.languageHint}
        />
      </div>
      <section className="mt-8 flex flex-col gap-2" aria-labelledby="cfg">
        <h2 id="cfg" className="text-base font-bold text-ink">
          {m.account.settings}
        </h2>
        <dl className="divide-y divide-line overflow-hidden rounded-2xl border-2 border-line bg-surface text-sm">
          <div className="flex justify-between gap-3 px-4 py-3">
            <dt className="text-muted">{m.account.houseCurrency}</dt>
            <dd className="font-semibold text-ink">{current.house.currency}</dd>
          </div>
        </dl>
      </section>
      <section className="mt-6 flex flex-col gap-2" aria-labelledby="tools">
        <h2 id="tools" className="text-base font-bold text-ink">
          {m.account.tools}
        </h2>
        <LinkCard
          href="/app/importar"
          title={m.account.importLink}
          hint={m.account.importHint}
        />
        <LinkCard
          href="/app/conta/pagamentos"
          title={m.account.methodsLink}
          hint={m.account.methodsHint}
        />
        <LinkCard
          href="/app/receitas"
          title={m.account.incomeLink}
          hint={m.account.incomeHint}
        />
        <LinkCard
          href="/app/conta/categorias"
          title={m.account.categoriesLink}
          hint={m.account.categoriesHint}
        />
      </section>
      <section className="mt-6 flex flex-col gap-2" aria-labelledby="priv">
        <h2 id="priv" className="text-base font-bold text-ink">
          {m.account.privacy}
        </h2>
        <a
          href="/app/conta/exportar"
          download
          className="flex min-h-14 flex-col justify-center rounded-2xl border-2 border-line bg-surface px-4 py-2 hover:border-primary focus-visible:outline-3 focus-visible:outline-brand-leaf"
        >
          <span className="text-sm font-semibold text-ink">
            {m.account.exportLink}
          </span>
          <span className="text-sm text-muted">{m.account.exportHint}</span>
        </a>
        <LinkCard
          href="/app/conta/excluir"
          title={m.account.deleteLink}
          hint={m.account.deleteHint}
        />
      </section>
      <form action={signOutAction} className="mt-8">
        <button
          type="submit"
          className="min-h-12 w-full rounded-2xl border-2 border-line px-4 text-base font-semibold text-ink hover:border-danger hover:text-danger focus-visible:outline-3 focus-visible:outline-brand-leaf"
        >
          {m.common.signOut}
        </button>
      </form>
    </>
  );
}
