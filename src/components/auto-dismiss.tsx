"use client";

import { useEffect, useState } from "react";

// Aviso que some sozinho (10 s) e limpa o parâmetro da URL, para não voltar ao recarregar.
export function AutoDismiss({
  children,
  param,
  seconds = 10,
  className,
}: {
  children: React.ReactNode;
  param: string;
  seconds?: number;
  className?: string;
}) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const id = window.setTimeout(() => {
      setVisible(false);
      const url = new URL(window.location.href);
      if (url.searchParams.has(param)) {
        url.searchParams.delete(param);
        window.history.replaceState(null, "", url);
      }
    }, seconds * 1000);
    return () => window.clearTimeout(id);
  }, [param, seconds]);
  if (!visible) return null;
  return (
    <p role="status" className={className}>
      {children}
    </p>
  );
}
