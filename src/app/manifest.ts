import type { MetadataRoute } from "next";
import { ICON_SIZES, iconUrl } from "@/lib/pwa";

// iOS ignores background_color, so the real splash is the loading screen.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/app",
    name: "BROC. finance",
    short_name: "BROC.",
    description: "As finanças da casa, simples e juntas.",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    lang: "pt-BR",
    background_color: "#f6f3ea",
    theme_color: "#f6f3ea",
    icons: ICON_SIZES.flatMap((size) =>
      [false, true].map((maskable) => ({
        src: iconUrl(size, maskable),
        sizes: `${size}x${size}`,
        type: "image/png",
        purpose: maskable ? ("maskable" as const) : ("any" as const),
      })),
    ),
  };
}
