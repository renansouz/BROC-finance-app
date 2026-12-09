import type { Metadata } from "next";
import { messagesFor } from "@/core/i18n";
import type { Locale } from "@/core/i18n/config";
import { SITE_URL } from "@/lib/site";

const PATH: Record<Locale, string> = { "pt-BR": "/", en: "/en" };
const OG_LOCALE: Record<Locale, string> = { "pt-BR": "pt_BR", en: "en_US" };

export function landingMetadata(locale: Locale): Metadata {
  const l = messagesFor(locale).landing;
  const image = `/og/${locale === "en" ? "en" : "pt"}.png`;
  return {
    metadataBase: new URL(SITE_URL),
    title: { absolute: l.metaTitle },
    description: l.metaDescription,
    alternates: {
      canonical: PATH[locale],
      languages: { "pt-BR": "/", en: "/en", "x-default": "/" },
    },
    openGraph: {
      type: "website",
      url: PATH[locale],
      siteName: "BROC. finance",
      title: l.metaTitle,
      description: l.metaDescription,
      locale: OG_LOCALE[locale],
      alternateLocale: Object.values(OG_LOCALE).filter(
        (v) => v !== OG_LOCALE[locale],
      ),
      images: [{ url: image, width: 1200, height: 630, alt: l.metaTitle }],
    },
    twitter: {
      card: "summary_large_image",
      title: l.metaTitle,
      description: l.metaDescription,
      images: [image],
    },
  };
}
