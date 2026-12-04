import type { Metadata, Viewport } from "next";
import { getLocale } from "@/i18n";
import { APPLE_ICON_SIZE } from "@/lib/pwa";
import { display, mono, sans } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "BROC.",
  applicationName: "BROC.",
  icons: { apple: `/pwa-icon/${APPLE_ICON_SIZE}` },
  appleWebApp: { capable: true, title: "BROC.", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f6f3ea",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang={getLocale()}
      className={`${sans.variable} ${mono.variable} ${display.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
