import { type ReactNode, Suspense } from "react";
import { Loading } from "./loading";

export function FormShell({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col bg-bg px-5 pt-[max(env(safe-area-inset-top),0.75rem)] pb-[max(env(safe-area-inset-bottom),1rem)]">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <Suspense fallback={<Loading />}>{children}</Suspense>
      </div>
    </main>
  );
}
