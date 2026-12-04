"use client";

import { useEffect, useState } from "react";

// Aviso que some sozinho (10 s) e limpa da URL os parâmetros que o trouxeram.
export function AutoDismiss({
  children,
  params,
  seconds = 10,
  className,
}: {
  children: React.ReactNode;
  params: string[];
  seconds?: number;
  className?: string;
}) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const id = window.setTimeout(() => {
      setVisible(false);
      const url = new URL(window.location.href);
      const present = params.filter((p) => url.searchParams.has(p));
      for (const p of present) url.searchParams.delete(p);
      if (present.length > 0) window.history.replaceState(null, "", url);
    }, seconds * 1000);
    return () => window.clearTimeout(id);
  }, [params, seconds]);
  if (!visible) return null;
  return (
    <p role="status" className={className}>
      {children}
    </p>
  );
}
