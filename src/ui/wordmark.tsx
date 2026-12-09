// "BROC." in Bricolage 800. The dot is leaf on light, lime on dark.
// The product name sits next to it and doesn't change with the language.
const PRODUCT = "finance";

export function Wordmark({
  className = "",
  tone = "auto",
}: {
  className?: string;
  tone?: "auto" | "dark";
}) {
  const dot =
    tone === "dark"
      ? "text-brand-lime"
      : "text-brand-leaf dark:text-brand-lime";
  return (
    <span className={`inline-flex items-baseline gap-1.5 ${className}`}>
      <span className="font-display font-extrabold tracking-[-0.02em]">
        BROC<span className={dot}>.</span>
      </span>
      <span className="font-display text-[0.55em] font-semibold tracking-wide opacity-70">
        {PRODUCT}
      </span>
    </span>
  );
}
