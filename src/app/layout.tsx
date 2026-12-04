import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { LangSync } from "@/components/lang-sync-server";
import { defaultLocale } from "@/i18n/config";
import { SPLASH_INIT_SCRIPT } from "@/lib/splash";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import { display, mono, sans } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "BROC.",
  applicationName: "BROC.",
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
      lang={defaultLocale}
      suppressHydrationWarning
      className={`${sans.variable} ${mono.variable} ${display.variable} h-full antialiased`}
    >
      <head>
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: texto fixo de src/lib/theme.ts, sem dado do usuário
          dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }}
        />
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: texto fixo de src/lib/splash.ts, sem dado do usuário
          dangerouslySetInnerHTML={{ __html: SPLASH_INIT_SCRIPT }}
        />
      </head>
      <body className="min-h-full flex flex-col">
        {children}
        <Suspense fallback={null}>
          <LangSync />
        </Suspense>
      </body>
    </html>
  );
}
