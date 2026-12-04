import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import localFont from "next/font/local";

// Fontes servidas do próprio projeto (OFL): o build não depende do Google Fonts.
// Texto e interface: Geist. Valores: Geist Mono. Títulos: Bricolage Grotesque.
export const sans = GeistSans;
export const mono = GeistMono;

export const display = localFont({
  src: "../../node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2",
  variable: "--font-display",
  weight: "200 800",
  display: "swap",
});
