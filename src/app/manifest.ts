import type { MetadataRoute } from "next";
import { ICON_SIZES, iconUrl } from "@/lib/pwa";

// Manifesto do app instalável (F6-02). O iPhone usa nome, ícones e theme_color daqui;
// background_color ele ignora (F6-01), então a abertura de verdade é a tela de carregar.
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
