import { notFound } from "next/navigation";
import { mailEnabled } from "@/core/auth/server";
import { pageMeta } from "@/core/i18n/meta";
import { getMessages } from "@/core/i18n/server";
import { ForgotForm } from "./form";

export const generateMetadata = () => pageMeta((m) => m.reset.forgotMetaTitle);

export default async function ForgotPasswordPage() {
  if (!mailEnabled()) notFound();
  const m = await getMessages();
  return (
    <>
      <header className="pt-[clamp(0.75rem,4dvh,2rem)] pb-4">
        <h1 className="font-display text-3xl font-bold leading-tight text-ink">
          {m.reset.forgotTitle}
        </h1>
        <p className="text-sm text-muted">{m.reset.forgotLead}</p>
      </header>
      <ForgotForm copy={m.reset} errors={m.errors} />
    </>
  );
}
