import type { Viewport } from "next";
import { Landing } from "@/components/landing/landing";
import { landingMetadata } from "@/lib/landing-meta";

export const metadata = landingMetadata("en");
export const viewport: Viewport = { themeColor: "#f6f3ea" };

export default function Home() {
  return <Landing locale="en" />;
}
