import Link from "next/link";

type Props = { href: string; title: string; hint?: string };

export function LinkCard({ href, title, hint }: Props) {
  return (
    <Link
      href={href}
      className="flex min-h-14 flex-col justify-center rounded-2xl border-2 border-line bg-surface px-4 py-2 hover:border-primary focus-visible:outline-3 focus-visible:outline-brand-leaf"
    >
      <span className="text-sm font-semibold text-ink">{title}</span>
      {hint ? <span className="text-sm text-muted">{hint}</span> : null}
    </Link>
  );
}
