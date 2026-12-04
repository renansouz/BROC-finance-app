// "BROC." em Bricolage 800; o ponto é folha no claro e lima no escuro (11.5).
// Ao lado, menor, o produto: hoje "finance"; depois "fitness" e "diet".
// Nome do produto: não muda com o idioma.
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
