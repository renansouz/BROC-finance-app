import type { Metadata, Viewport } from "next";
import { messagesFor } from "@/core/i18n";
import { PrivacyPolicy } from "@/marketing/privacy-policy";

const t = messagesFor("en").privacy;

export const metadata: Metadata = {
  title: { absolute: t.metaTitle },
  description: t.metaDescription,
  alternates: {
    canonical: "/en/privacy",
    languages: { "pt-BR": "/privacidade", en: "/en/privacy" },
  },
};
export const viewport: Viewport = { themeColor: "#f6f3ea" };

export default function Page() {
  return <PrivacyPolicy locale="en" />;
}
