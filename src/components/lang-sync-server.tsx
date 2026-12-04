import { LangEffect } from "@/components/lang-sync";
import { getLocale } from "@/i18n/server";

export async function LangSync() {
  return <LangEffect locale={await getLocale()} />;
}
