"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

function Inner({ text }: { text: string }) {
  if (useSearchParams().get("senha") !== "1") return null;
  return (
    <p
      role="status"
      className="mb-3 rounded-2xl border-2 border-primary/30 bg-primary/10 px-4 py-2 text-sm font-semibold text-ink"
    >
      {text}
    </p>
  );
}

// Aviso depois de trocar a senha (?senha=1), lido no navegador para a página seguir estática.
export function ResetNotice({ text }: { text: string }) {
  return (
    <Suspense fallback={null}>
      <Inner text={text} />
    </Suspense>
  );
}
