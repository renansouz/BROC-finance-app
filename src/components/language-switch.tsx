import { setLanguageAction } from "@/app/actions";
import { type Locale, locales } from "@/i18n/config";

// Cada idioma aparece escrito nele mesmo: quem não lê o atual ainda acha o seu.
const NAMES: Record<Locale, string> = { "pt-BR": "Português", en: "English" };

type Props = {
  current: Locale;
  legend?: string;
  hint?: string;
  compact?: boolean;
};

export function LanguageSwitch({ current, legend, hint, compact }: Props) {
  if (compact)
    return (
      <div className="flex justify-center gap-1 pt-2">
        {locales.map((l) => (
          <form key={l} action={setLanguageAction}>
            <input type="hidden" name="locale" value={l} />
            <button
              type="submit"
              lang={l}
              aria-pressed={l === current}
              className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold focus-visible:outline-3 focus-visible:outline-brand-leaf ${
                l === current
                  ? "text-ink underline"
                  : "text-muted hover:text-ink"
              }`}
            >
              {NAMES[l]}
            </button>
          </form>
        ))}
      </div>
    );
  return (
    <fieldset className="flex flex-col gap-2">
      {legend ? (
        <legend className="pb-1 text-base font-bold text-ink">{legend}</legend>
      ) : null}
      {hint ? <p className="text-sm text-muted">{hint}</p> : null}
      <div className="flex gap-2">
        {locales.map((l) => (
          <form key={l} action={setLanguageAction} className="flex-1">
            <input type="hidden" name="locale" value={l} />
            <button
              type="submit"
              lang={l}
              aria-pressed={l === current}
              className={`min-h-12 w-full rounded-2xl border-2 px-4 text-base font-semibold focus-visible:outline-3 focus-visible:outline-brand-leaf ${
                l === current
                  ? "border-primary bg-primary/10 text-ink"
                  : "border-line bg-surface text-muted hover:border-primary"
              }`}
            >
              {NAMES[l]}
            </button>
          </form>
        ))}
      </div>
    </fieldset>
  );
}
