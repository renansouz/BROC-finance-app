import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// A landing é pública; o app e a API, não.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/app", "/api", "/lang", "/comecar", "/convite"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
