import type { ReactNode } from "react";

export function PageTitle({
  title,
  lead,
}: {
  title: string;
  lead?: ReactNode;
}) {
  return (
    <section className="pt-[clamp(0.75rem,3dvh,1.5rem)] pb-4 animate-rise">
      <h1 className="font-display text-[clamp(1.6rem,7.5vw,2rem)] font-bold leading-tight text-ink">
        {title}
      </h1>
      {lead ? <p className="pt-2 text-base text-muted">{lead}</p> : null}
    </section>
  );
}
