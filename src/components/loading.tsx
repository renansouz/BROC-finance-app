import { Mascot } from "@/components/mascot";

// Espera de uma tela que lê sessão, idioma ou banco: o mascote no meio da página.
export function Loading() {
  return (
    <div className="flex flex-1 items-center justify-center" aria-busy="true">
      <Mascot pose="pensando" size={96} />
    </div>
  );
}
