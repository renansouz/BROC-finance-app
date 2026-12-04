import { AutoDismiss } from "@/components/auto-dismiss";
import { Mascot } from "@/components/mascot";

// Aviso de "feito" com o mascote. Some sozinho em 10 s e tira da URL o parâmetro que o
// trouxe, para não voltar ao recarregar a página.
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
      <Mascot pose="dando-joia" size={36} />
      {children}
    </AutoDismiss>
  );
}
