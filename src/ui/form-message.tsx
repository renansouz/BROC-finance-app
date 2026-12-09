import type { ReactNode } from "react";

export function FormMessage({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p
      role="alert"
      className="rounded-xl border-2 border-danger/30 bg-danger/10 px-4 py-3 text-sm font-medium text-danger"
    >
      {children}
    </p>
  );
}
