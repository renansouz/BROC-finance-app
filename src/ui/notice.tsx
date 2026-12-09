import { AutoDismiss } from "./auto-dismiss";
import { Mascot } from "./mascot";

// Goes away after 10 s and drops its URL param, so a reload doesn't bring it back.
export function Notice({
  params,
  children,
}: {
  params: string[];
  children: React.ReactNode;
}) {
  return (
    <AutoDismiss
      params={params}
      className="mb-4 flex items-center gap-3 rounded-2xl border-2 border-primary/30 bg-primary/10 px-4 py-2 text-sm font-semibold text-ink animate-rise"
    >
      <Mascot pose="thumbs-up" size={36} />
      {children}
    </AutoDismiss>
  );
}
