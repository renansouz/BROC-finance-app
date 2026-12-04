import Link from "next/link";
import { connection } from "next/server";
import { getMessages } from "@/i18n";
import { mailEnabled } from "@/lib/auth-server";

// "Esqueci minha senha" só aparece quando o e-mail está configurado (RESEND_API_KEY).
export async function ForgotLink() {
  await connection();
  if (!mailEnabled()) return null;
  return (
    <p className="pt-2 text-center text-sm">
      <Link
        href="/esqueci-a-senha"
        className="inline-flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-brand-leaf"
      >
        {getMessages().signIn.forgot}
      </Link>
    </p>
  );
}
