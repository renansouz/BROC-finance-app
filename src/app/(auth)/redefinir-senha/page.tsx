import Link from "next/link";
import { notFound } from "next/navigation";
import { mailEnabled } from "@/core/auth/server";
import { pageMeta } from "@/core/i18n/meta";
import { getMessages } from "@/core/i18n/server";
import { ResetForm } from "./form";

export const generateMetadata = () => pageMeta((m) => m.reset.newMetaTitle);

export default async function ResetPasswordPage({
  searchParams,
}: PageProps<"/redefinir-senha">) {
  if (!mailEnabled()) notFound();
  const m = await getMessages();
  const q = await searchParams;
  const token = typeof q.token === "string" ? q.token : "";
  // Better Auth redirects here with ?error=INVALID_TOKEN.
  const bad = !token || q.error !== undefined;
  return (
    <>
      <header className="pt-[clamp(0.75rem,4dvh,2rem)] pb-4">
        <h1 className="font-display text-3xl font-bold leading-tight text-ink">
          {m.reset.newTitle}
        </h1>
      </header>
      {bad ? (
        <div className="flex flex-col gap-4">
          <p className="rounded-2xl border-2 border-line bg-surface px-4 py-3 text-base text-ink">
            {m.reset.invalid}
          </p>
          <Link
            href="/esqueci-senha"
            className="text-center text-sm font-semibold text-primary underline-offset-4 hover:underline"
          >
            {m.reset.forgotLink}
          </Link>
        </div>
      ) : (
        <ResetForm
          token={token}
          copy={m.reset}
          common={m.common}
          errors={m.errors}
        />
      )}
    </>
  );
}
