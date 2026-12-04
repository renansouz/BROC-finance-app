// "BROC." em Bricolage 800; o ponto é folha no claro e lima no escuro (11.5).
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
    <span
      className={`font-display font-extrabold tracking-[-0.02em] ${className}`}
    >
      BROC<span className={dot}>.</span>
    </span>
  );
}
