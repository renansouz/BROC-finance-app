import type { ReactNode } from "react";
import { Mascot, type MascotPose } from "@/components/mascot";
import { buttonClass } from "@/components/ui/button";
import { Wordmark } from "@/components/wordmark";
import { fill, type Messages, messagesFor } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { SITE_URL } from "@/lib/site";
import {
  money,
  SUMMARY,
  SUMMARY_TOTAL,
  screenCopy,
  WEEK,
  WEEK_TOTAL,
} from "./data";
import { HeroDemo } from "./hero-demo";
import { HowSteps } from "./how-steps";
import { InstallTabs } from "./install-tabs";
import { CountUp, LandingLock, RevealRoot } from "./motion";
import { Phone } from "./phone";
import { LauncherScreen } from "./screens";

// Entrar e criar conta passam por /lang/<idioma>: a conta nasce no idioma da página.
const go = (locale: Locale, to: "/cadastrar" | "/entrar") =>
  `/lang/${locale}?to=${to}`;

const CONTAINER = "mx-auto w-full max-w-6xl px-5 sm:px-8";

export function Landing({ locale }: { locale: Locale }) {
  const m = messagesFor(locale);
  const l = m.landing;
  const screens = screenCopy(m);
  return (
    <div lang={locale} className="theme-light bg-bg text-ink">
      <LandingLock locale={locale} />
      <RevealRoot />
      <JsonLd l={l} locale={locale} />
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-surface focus:px-4 focus:py-2 focus:font-semibold"
      >
        {l.skip}
      </a>
      <Header locale={locale} l={l} />

      <main id="conteudo">
        <Hero locale={locale} l={l} screens={screens} />
        <Problem locale={locale} l={l} />
        <section
          id="como-funciona"
          className="scroll-mt-20 py-16 sm:py-24 lg:py-32"
        >
          <div className={CONTAINER}>
            <SectionHead
              kicker={l.how.kicker}
              title={l.how.title}
              lead={l.how.lead}
            />
            <div className="pt-12 lg:pt-4">
              <HowSteps
                m={screens}
                locale={locale}
                steps={[l.how.steps.open, l.how.steps.type, l.how.steps.save]}
              />
            </div>
          </div>
        </section>
        <Month locale={locale} m={m} />
        <Who l={l} />
        <Install l={l} />
        <Faq l={l} />
        <Final locale={locale} l={l} />
      </main>
      <Footer locale={locale} l={l} />
    </div>
  );
}

type L = Messages["landing"];

function Kicker({
  children,
  dark = false,
}: {
  children: ReactNode;
  dark?: boolean;
}) {
  return (
    <p
      className={`inline-flex items-center gap-2 text-sm font-semibold ${dark ? "text-brand-lime" : "text-brand-leaf-deep"}`}
    >
      <span
        aria-hidden="true"
        className={`size-2 rounded-full ${dark ? "bg-brand-lime" : "bg-brand-leaf"}`}
      />
      {children}
    </p>
  );
}

function SectionHead({
  kicker,
  title,
  lead,
  dark = false,
}: {
  kicker: string;
  title: string;
  lead?: string;
  dark?: boolean;
}) {
  return (
    <div data-reveal className="flex max-w-3xl flex-col gap-4">
      <Kicker dark={dark}>{kicker}</Kicker>
      <h2
        className={`font-display text-[clamp(2rem,5.4vw,3.5rem)] font-extrabold leading-[1.02] tracking-[-0.03em] ${dark ? "text-white" : "text-ink"}`}
      >
        {title}
      </h2>
      {lead ? (
        <p className={`text-lg ${dark ? "text-white/70" : "text-muted"}`}>
          {lead}
        </p>
      ) : null}
    </div>
  );
}

function LangSwitch({ locale, label }: { locale: Locale; label: string }) {
  const item = (to: Locale, href: string, text: string) => (
    <a
      href={href}
      hrefLang={to}
      lang={to}
      aria-current={locale === to ? "true" : undefined}
      className={`inline-flex min-h-9 min-w-9 items-center justify-center rounded-full px-2.5 text-xs font-bold tracking-wide focus-visible:outline-3 focus-visible:outline-brand-leaf ${locale === to ? "bg-brand-forest text-white" : "text-muted hover:text-ink"}`}
    >
      {text}
    </a>
  );
  return (
    <nav
      aria-label={label}
      className="flex items-center rounded-full border border-line bg-surface/80 p-0.5"
    >
      {item("pt-BR", "/", "PT")}
      {item("en", "/en", "EN")}
    </nav>
  );
}

function Header({ locale, l }: { locale: Locale; l: L }) {
  return (
    <header className="landing-header fixed inset-x-0 top-0 z-40 pt-[env(safe-area-inset-top)]">
      <div
        className={`${CONTAINER} flex h-16 items-center justify-between gap-3`}
      >
        <a
          href={locale === "en" ? "/en" : "/"}
          className="rounded-md focus-visible:outline-3 focus-visible:outline-brand-leaf"
        >
          <Wordmark className="text-[1.35rem] text-ink sm:text-[1.6rem]" />
        </a>
        <div className="flex items-center gap-1 sm:gap-3">
          <LangSwitch locale={locale} label={l.nav.language} />
          <a
            href={go(locale, "/entrar")}
            className="inline-flex min-h-11 items-center rounded-full px-2 text-sm font-semibold text-ink hover:text-brand-leaf-deep sm:px-3 focus-visible:outline-3 focus-visible:outline-brand-leaf"
          >
            {l.nav.signIn}
          </a>
          <a
            href={go(locale, "/cadastrar")}
            className="hidden min-h-11 items-center rounded-full bg-brand-forest px-5 text-sm font-semibold text-white hover:bg-brand-leaf-deep focus-visible:outline-3 focus-visible:outline-brand-leaf sm:inline-flex"
          >
            {l.nav.signUp}
          </a>
        </div>
      </div>
    </header>
  );
}

function Hero({
  locale,
  l,
  screens,
}: {
  locale: Locale;
  l: L;
  screens: ReturnType<typeof screenCopy>;
}) {
  return (
    <section className="relative overflow-hidden">
      <div
        className={`${CONTAINER} grid items-center gap-10 pt-24 pb-16 lg:min-h-[100svh] lg:grid-cols-2 lg:gap-6 lg:py-24`}
      >
        <div className="flex flex-col items-center text-center lg:order-last">
          <h1
            className={`hero-in max-w-[14em] font-display font-extrabold leading-[1.05] tracking-[-0.03em] text-ink ${
              locale === "en"
                ? "text-[clamp(2rem,4.4vw,3.15rem)]"
                : "text-[clamp(2.1rem,4.8vw,3.4rem)]"
            }`}
          >
            <span className="block">{l.hero.titleLine1}</span>
            <span className="block pt-1">
              <span className="hero-underline text-brand-leaf-deep">
                {l.hero.titleLine2}
              </span>
            </span>
          </h1>
          <p className="hero-in max-w-md pt-5 text-[clamp(1.02rem,1.6vw,1.15rem)] leading-relaxed text-muted [animation-delay:120ms]">
            {l.hero.lead}
          </p>
          <div className="hero-in flex w-full max-w-sm flex-col gap-3 pt-8 [animation-delay:220ms]">
            <a
              href={go(locale, "/cadastrar")}
              className={buttonClass("primary", "!min-h-14 !text-lg")}
            >
              {l.hero.cta}
            </a>
            <a
              href={go(locale, "/entrar")}
              className={buttonClass("secondary", "!min-h-14")}
            >
              {l.hero.secondary}
            </a>
          </div>
          <p className="hero-in pt-4 text-sm text-muted [animation-delay:300ms]">
            {l.hero.note}
          </p>
        </div>

        <div className="relative flex justify-center">
          <div
            aria-hidden="true"
            className="hero-blob pointer-events-none absolute top-1/2 left-1/2 size-[min(34rem,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-lime/45"
          />
          <div className="hero-phone-wrap hero-rise relative">
            <HeroDemo m={screens} locale={locale} label={l.hero.demoLabel} />
            <div className="hero-mascot absolute -bottom-4 -left-24 sm:-left-28">
              <Mascot
                pose="com-celular"
                size={170}
                priority
                className="animate-float"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Problem({ locale, l }: { locale: Locale; l: L }) {
  return (
    <section className="relative overflow-hidden bg-brand-forest py-24 text-white lg:py-32">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-40 -bottom-40 size-[40rem] rounded-full bg-[radial-gradient(circle,rgba(27,156,82,0.35),rgba(27,156,82,0)_65%)]"
      />
      <div
        className={`${CONTAINER} relative grid items-center gap-14 lg:grid-cols-2 lg:gap-20`}
      >
        <div className="flex flex-col gap-6">
          <SectionHead dark kicker={l.problem.kicker} title={l.problem.title} />
          <p
            data-reveal
            className="max-w-lg text-lg leading-relaxed text-white/75"
          >
            {l.problem.body}
          </p>
          <p
            data-reveal
            className="max-w-lg font-display text-2xl font-bold leading-snug text-brand-lime lg:text-3xl"
          >
            {l.problem.punch}
          </p>
        </div>
        <div data-reveal className="flex justify-center lg:justify-end">
          <div className="receipt w-full max-w-sm -rotate-2 rounded-t-[22px] bg-[#fbfaf5] px-6 pt-6 pb-10 text-ink shadow-[0_40px_80px_-30px_rgba(0,0,0,0.6)]">
            <div className="flex items-center justify-between border-b-2 border-dashed border-line pb-4">
              <p className="font-display text-lg font-bold">
                {l.problem.receiptTitle}
              </p>
              <span className="rounded-full bg-accent/60 px-2.5 py-0.5 text-xs font-semibold text-on-accent">
                {l.problem.receiptNote}
              </span>
            </div>
            <ul className="flex flex-col py-3 font-mono text-[0.95rem]">
              {WEEK.map((w, i) => (
                <li
                  key={w.item}
                  className="receipt-row flex justify-between py-1.5"
                  style={{ "--i": i } as React.CSSProperties}
                >
                  <span>{l.problem.items[w.item]}</span>
                  <span className="tabular-nums">{money(w.minor, locale)}</span>
                </li>
              ))}
            </ul>
            <div className="flex items-baseline justify-between border-t-2 border-dashed border-line pt-4">
              <span className="font-semibold">{l.problem.total}</span>
              <span className="font-display text-3xl font-extrabold text-danger">
                <CountUp
                  to={WEEK_TOTAL}
                  format={locale === "en" ? "brl-en" : "brl-pt"}
                />
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function BentoCard({
  title,
  body,
  children,
  className = "",
  delay = 0,
}: {
  title: string;
  body: string;
  children?: ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <article
      data-reveal
      style={{ "--d": `${delay}ms` } as React.CSSProperties}
      className={`flex flex-col gap-4 rounded-[28px] border border-line bg-surface p-6 shadow-[0_24px_48px_-36px_rgba(7,39,24,0.45)] ${className}`}
    >
      {children}
      <div className="mt-auto flex flex-col gap-1.5">
        <h3 className="font-display text-xl font-bold text-ink">{title}</h3>
        <p className="text-[0.98rem] leading-relaxed text-muted">{body}</p>
      </div>
    </article>
  );
}

function Month({ locale, m }: { locale: Locale; m: Messages }) {
  const l = m.landing;
  const k = l.month;
  const top = Math.max(...SUMMARY.map((s) => s.minor));
  return (
    <section className="bg-[#efeadb] py-16 sm:py-24 lg:py-32">
      <div className={CONTAINER}>
        <SectionHead kicker={k.kicker} title={k.title} />
        <div className="grid gap-4 pt-12 md:grid-cols-2 lg:grid-cols-3 lg:gap-5">
          <BentoCard
            title={k.summary.title}
            body={k.summary.body}
            className="md:col-span-2"
          >
            <div className="grid gap-5 sm:grid-cols-[0.9fr_1.1fr] sm:items-start">
              <div className="rounded-[22px] border-b-4 border-primary-edge bg-primary p-5 text-on-primary">
                <p className="text-sm opacity-90">{l.mock.month}</p>
                <p className="font-display text-[clamp(1.9rem,4vw,2.6rem)] font-bold tabular-nums leading-tight">
                  {money(SUMMARY_TOTAL, locale)}
                </p>
                <p className="mt-3 inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
                  ↓ {l.mock.vsLast}
                </p>
              </div>
              <ul className="flex flex-col gap-3.5">
                {SUMMARY.map((s) => (
                  <li key={s.category} className="flex flex-col gap-1.5">
                    <span className="flex justify-between text-sm">
                      <span className="font-semibold text-ink">
                        {m.categories[s.category]}
                      </span>
                      <span className="tabular-nums text-muted">
                        {money(s.minor, locale)}
                      </span>
                    </span>
                    <span className="h-2.5 overflow-hidden rounded-full bg-line">
                      <span
                        className="bar block h-full rounded-full bg-brand-leaf"
                        style={{
                          width: `${Math.round((s.minor / top) * 100)}%`,
                        }}
                      />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </BentoCard>

          <BentoCard title={k.card.title} body={k.card.body} delay={80}>
            <div className="relative overflow-hidden rounded-[18px] bg-[linear-gradient(135deg,#0a7a3a,#072718)] p-4 text-white">
              <div className="flex items-start justify-between">
                <span className="text-sm font-semibold">{l.mock.card}</span>
                <span className="text-xs text-white/70">{l.mock.cardDue}</span>
              </div>
              <p className="pt-6 font-display text-2xl font-bold tabular-nums">
                {money(128450, locale)}
              </p>
              <span className="mt-2 inline-flex rounded-full bg-brand-lime px-2.5 py-0.5 text-xs font-semibold text-brand-forest">
                {fill(l.mock.installment, { n: "3", total: "10" })}
              </span>
            </div>
          </BentoCard>

          <BentoCard title={k.bills.title} body={k.bills.body} delay={120}>
            <ul className="divide-y divide-line overflow-hidden rounded-[18px] border border-line">
              {(
                [
                  ["rent", 180000, true],
                  ["internet", 12990, true],
                  ["gym", 9990, false],
                ] as const
              ).map(([key, minor, paid]) => (
                <li
                  key={key}
                  className="flex items-center justify-between px-3.5 py-2.5 text-sm"
                >
                  <span className="flex items-center gap-2.5 font-semibold text-ink">
                    <span
                      aria-hidden="true"
                      className={`flex size-5 items-center justify-center rounded-full text-[0.65rem] ${paid ? "bg-brand-leaf text-white" : "border-2 border-line"}`}
                    >
                      {paid ? "✓" : ""}
                    </span>
                    {l.mock[key]}
                  </span>
                  <span className="tabular-nums text-muted">
                    {money(minor, locale)}
                  </span>
                </li>
              ))}
            </ul>
          </BentoCard>

          <BentoCard title={k.benefit.title} body={k.benefit.body} delay={0}>
            <div className="rounded-[18px] bg-benefit p-4 text-on-benefit">
              <p className="text-sm font-semibold">{l.mock.benefitBalance}</p>
              <p className="font-display text-2xl font-bold tabular-nums">
                {money(41230, locale)}
              </p>
            </div>
          </BentoCard>

          <BentoCard title={k.couple.title} body={k.couple.body} delay={80}>
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 font-semibold">
                  <span className="flex size-8 items-center justify-center rounded-full bg-primary font-display font-bold text-on-primary">
                    A
                  </span>
                  {l.mock.partnerA}
                </span>
                <span className="flex items-center gap-2 font-semibold">
                  {l.mock.partnerB}
                  <span className="flex size-8 items-center justify-center rounded-full bg-benefit font-display font-bold text-on-benefit">
                    L
                  </span>
                </span>
              </div>
              <div className="flex h-3 overflow-hidden rounded-full">
                <span className="h-full w-[56%] bg-primary" />
                <span className="h-full w-[44%] bg-benefit" />
              </div>
              <div className="flex justify-between text-xs tabular-nums text-muted">
                <span>{money(123040, locale)}</span>
                <span>{money(98030, locale)}</span>
              </div>
            </div>
          </BentoCard>
        </div>
      </div>
    </section>
  );
}

function Who({ l }: { l: L }) {
  const cards: { pose: MascotPose; c: { title: string; body: string } }[] = [
    { pose: "pensando", c: l.who.quit },
    { pose: "surpreso", c: l.who.lost },
    { pose: "feliz", c: l.who.shared },
  ];
  return (
    <section className="py-16 sm:py-24 lg:py-32">
      <div className={CONTAINER}>
        <SectionHead kicker={l.who.kicker} title={l.who.title} />
        <div className="grid gap-4 pt-12 md:grid-cols-3 lg:gap-5">
          {cards.map(({ pose, c }, i) => (
            <article
              key={c.title}
              data-reveal
              style={{ "--d": `${i * 90}ms` } as React.CSSProperties}
              className="group flex gap-4 rounded-[28px] border border-line bg-surface p-5 md:flex-col md:p-6"
            >
              <Mascot
                pose={pose}
                size={64}
                className="transition-transform duration-300 group-hover:-translate-y-1 group-hover:-rotate-3"
              />
              <div className="flex flex-col gap-2 md:gap-3">
                <h3 className="font-display text-xl font-bold leading-tight text-ink md:text-2xl">
                  {c.title}
                </h3>
                <p className="text-base leading-relaxed text-muted">{c.body}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function Install({ l }: { l: L }) {
  const i = l.install;
  return (
    <section className="relative overflow-hidden bg-[#efeadb] py-16 sm:py-24 lg:py-32">
      <div
        className={`${CONTAINER} grid items-center gap-14 lg:grid-cols-[1.1fr_0.9fr]`}
      >
        <div className="flex flex-col gap-8">
          <SectionHead kicker={i.kicker} title={i.title} lead={i.lead} />
          <div data-reveal>
            <InstallTabs
              labels={{ iphone: i.iphone, android: i.android }}
              steps={{
                iphone: [
                  i.iphoneSteps.one,
                  i.iphoneSteps.two,
                  i.iphoneSteps.three,
                  i.iphoneSteps.four,
                ],
                android: [
                  i.androidSteps.one,
                  i.androidSteps.two,
                  i.androidSteps.three,
                  i.androidSteps.four,
                ],
              }}
            />
          </div>
        </div>
        <div data-reveal className="hidden justify-center md:flex">
          <div className="install-phone-wrap">
            <Phone label={i.phoneLabel}>
              <LauncherScreen tapped />
            </Phone>
          </div>
        </div>
      </div>
    </section>
  );
}

function Faq({ l }: { l: L }) {
  const f = l.faq;
  const items = [f.free, f.bank, f.devices, f.couple, f.privacy, f.sheet];
  return (
    <section className="py-16 sm:py-24 lg:py-32">
      <div className={`${CONTAINER} grid gap-10 lg:grid-cols-[0.8fr_1.2fr]`}>
        <div data-reveal className="flex flex-col gap-6">
          <h2 className="font-display text-[clamp(2rem,5.4vw,3.5rem)] font-extrabold leading-[1.02] tracking-[-0.03em] text-ink">
            {f.title}
          </h2>
          <Mascot
            pose="apontando-direita"
            size={120}
            className="hidden lg:block"
          />
        </div>
        <div className="flex flex-col gap-3">
          {items.map((it) => (
            <details
              key={it.q}
              data-reveal
              className="group rounded-[22px] border border-line bg-surface px-5 open:shadow-[0_20px_40px_-32px_rgba(7,39,24,0.5)]"
            >
              <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-semibold text-ink focus-visible:outline-3 focus-visible:outline-brand-leaf [&::-webkit-details-marker]:hidden">
                {it.q}
                <span
                  aria-hidden="true"
                  className="flex size-8 shrink-0 items-center justify-center rounded-full bg-bg text-xl text-brand-leaf-deep transition-transform duration-300 group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p className="pb-5 text-base leading-relaxed text-muted">
                {it.a}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function Final({ locale, l }: { locale: Locale; l: L }) {
  return (
    <section className="px-3 pb-6 sm:px-6">
      <div
        data-reveal
        className="relative mx-auto max-w-6xl overflow-hidden rounded-[40px] bg-brand-forest px-6 py-16 text-center text-white sm:px-12 lg:py-24"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-40 left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(195,232,114,0.35),rgba(195,232,114,0)_65%)]"
        />
        <div className="relative flex flex-col items-center gap-6">
          <Mascot
            pose="celebrando"
            size={150}
            className="animate-float drop-shadow-[0_24px_32px_rgba(0,0,0,0.35)]"
          />
          <h2 className="max-w-3xl font-display text-[clamp(2.1rem,6vw,4rem)] font-extrabold leading-[1.02] tracking-[-0.03em]">
            {l.final.title}
          </h2>
          <p className="text-lg text-white/75">{l.final.body}</p>
          <a
            href={go(locale, "/cadastrar")}
            className={buttonClass(
              "primary",
              "!w-auto px-10 !min-h-14 !text-lg !border-[#8fb84a] !bg-brand-lime !text-brand-forest",
            )}
          >
            {l.final.cta}
          </a>
        </div>
      </div>
    </section>
  );
}

function Footer({ locale, l }: { locale: Locale; l: L }) {
  return (
    <footer className="pt-10 pb-[max(env(safe-area-inset-bottom),2rem)]">
      <div
        className={`${CONTAINER} flex flex-col gap-6 border-t border-line pt-8 sm:flex-row sm:items-center sm:justify-between`}
      >
        <div className="flex flex-col gap-1">
          <Wordmark className="text-2xl text-ink" />
          <p className="text-sm text-muted">{l.footer.tagline}</p>
        </div>
        <div className="flex items-center gap-5 text-sm">
          <a
            href={go(locale, "/entrar")}
            className="font-semibold text-ink hover:text-brand-leaf-deep"
          >
            {l.nav.signIn}
          </a>
          <a
            href={go(locale, "/cadastrar")}
            className="font-semibold text-ink hover:text-brand-leaf-deep"
          >
            {l.nav.signUp}
          </a>
        </div>
      </div>
      <div
        className={`${CONTAINER} flex flex-col gap-1 pt-6 text-xs text-muted sm:flex-row sm:justify-between`}
      >
        <p>
          {l.footer.rights}{" "}
          <a
            href={locale === "en" ? "/en/privacy" : "/privacidade"}
            className="font-semibold text-ink underline-offset-4 hover:text-brand-leaf-deep hover:underline"
          >
            {l.footer.privacy}
          </a>
        </p>
        <p>
          {l.footer.madeBy}{" "}
          <a
            href="https://www.linkedin.com/in/renansilvadev/"
            target="_blank"
            rel="noopener"
            className="font-semibold text-ink underline-offset-4 hover:text-brand-leaf-deep hover:underline"
          >
            Renan de Souza Silva
          </a>
        </p>
      </div>
    </footer>
  );
}

// Dados estruturados para buscadores e assistentes: o que é o app e as perguntas.
function JsonLd({ l, locale }: { l: L; locale: Locale }) {
  const url = locale === "en" ? `${SITE_URL}/en` : SITE_URL;
  const f = l.faq;
  const data = [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "BROC. finance",
      url,
      description: l.metaDescription,
      applicationCategory: "FinanceApplication",
      operatingSystem: "iOS, Android, Web",
      inLanguage: locale,
      offers: { "@type": "Offer", price: "0", priceCurrency: "BRL" },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      inLanguage: locale,
      mainEntity: [f.free, f.bank, f.devices, f.couple, f.privacy, f.sheet].map(
        (q) => ({
          "@type": "Question",
          name: q.q,
          acceptedAnswer: { "@type": "Answer", text: q.a },
        }),
      ),
    },
  ];
  return (
    <script
      type="application/ld+json"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON dos textos do próprio catálogo, com < escapado
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(data).replace(/</g, "\\u003c"),
      }}
    />
  );
}
