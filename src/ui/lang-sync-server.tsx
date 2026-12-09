import { getLocale } from "@/core/i18n/server";
import { LangEffect } from "./lang-sync";

export async function LangSync() {
  return <LangEffect locale={await getLocale()} />;
}
