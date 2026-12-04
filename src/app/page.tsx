import type { Viewport } from "next";
import { Landing } from "@/components/landing/landing";
import { landingMetadata } from "@/lib/landing-meta";

export const metadata = landingMetadata("pt-BR");
export const viewport: Viewport = { themeColor: "#f6f3ea" };

export default function Inicio() {
  return <Landing locale="pt-BR" />;
}
