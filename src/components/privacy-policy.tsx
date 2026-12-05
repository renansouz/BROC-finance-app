import { Wordmark } from "@/components/wordmark";
import { messagesFor } from "@/i18n";
import type { Locale } from "@/i18n/config";

const SECTIONS = [
  "who",
  "data",
  "purpose",
  "sees",
  "cookies",
  "keep",
  "rights",
  "contact",
  "changes",
] as const;

const LINKEDIN = "https://www.linkedin.com/in/renansilvadev/";

// Política de privacidade. Texto estático, um por idioma, prerenderizado.
export function PrivacyPolicy({ locale }: { locale: Locale }) {
  const t = messagesFor(locale).privacy;
  return (
    <main className="min-h-dvh bg-bg px-5 pt-[max(env(safe-area-inset-top),1.25rem)] pb-[max(env(safe-area-inset-bottom),2rem)]">
      <div className="mx-auto w-full max-w-2xl">
        <header className="flex items-center justify-between pb-8">
          <a href={locale === "en" ? "/en" : "/"} aria-label="BROC.">
            <Wordmark className="text-2xl text-ink" />
          </a>
          <a
            href={locale === "en" ? "/en" : "/"}
            className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold text-muted hover:text-ink"
          >
            {t.back}
          </a>
        </header>
        <h1 className="font-display text-4xl font-bold text-ink">{t.title}</h1>
        <p className="mt-2 text-sm text-muted">{t.updated}</p>
        <p className="mt-6 text-lg text-ink">{t.intro}</p>
        {SECTIONS.map((key) => (
          <section key={key} className="mt-8">
            <h2 className="font-display text-xl font-bold text-ink">
              {t[key].h}
            </h2>
            <p className="mt-2 leading-relaxed text-ink/85">{t[key].p}</p>
            {key === "contact" ? (
              <a
                href={LINKEDIN}
                target="_blank"
                rel="noopener"
                className="mt-4 inline-flex min-h-11 items-center rounded-full bg-primary px-6 text-sm font-semibold text-on-primary"
              >
                {t.contact.cta}
              </a>
            ) : null}
          </section>
        ))}
      </div>
    </main>
  );
}
