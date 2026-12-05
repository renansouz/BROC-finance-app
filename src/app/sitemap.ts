import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const languages = { "pt-BR": `${SITE_URL}/`, en: `${SITE_URL}/en` };
  return [
    {
      url: `${SITE_URL}/`,
      changeFrequency: "monthly",
      priority: 1,
      alternates: { languages },
    },
    {
      url: `${SITE_URL}/en`,
      changeFrequency: "monthly",
      priority: 0.9,
      alternates: { languages },
    },
    {
      url: `${SITE_URL}/privacidade`,
      changeFrequency: "yearly",
      priority: 0.3,
      alternates: {
        languages: {
          "pt-BR": `${SITE_URL}/privacidade`,
          en: `${SITE_URL}/en/privacy`,
        },
      },
    },
    {
      url: `${SITE_URL}/en/privacy`,
      changeFrequency: "yearly",
      priority: 0.3,
      alternates: {
        languages: {
          "pt-BR": `${SITE_URL}/privacidade`,
          en: `${SITE_URL}/en/privacy`,
        },
      },
    },
  ];
}
