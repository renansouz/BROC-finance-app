import type { Viewport } from "next";
import { Landing } from "@/marketing/landing/landing";
import { landingMetadata } from "@/marketing/meta";

export const metadata = landingMetadata("pt-BR");
export const viewport: Viewport = { themeColor: "#f6f3ea" };

export default function Inicio() {
  return <Landing locale="pt-BR" />;
}
