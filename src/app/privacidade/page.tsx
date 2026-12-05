import type { Metadata, Viewport } from "next";
import { PrivacyPolicy } from "@/components/privacy-policy";
import { messagesFor } from "@/i18n";

const t = messagesFor("pt-BR").privacy;

export const metadata: Metadata = {
  title: { absolute: t.metaTitle },
  description: t.metaDescription,
  alternates: {
    canonical: "/privacidade",
    languages: { "pt-BR": "/privacidade", en: "/en/privacy" },
  },
};
export const viewport: Viewport = { themeColor: "#f6f3ea" };

export default function Page() {
  return <PrivacyPolicy locale="pt-BR" />;
}
