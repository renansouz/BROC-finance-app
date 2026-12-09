"use client";

import { useEffect } from "react";

// The root <html> is static (reading the cookie there would block the page),
// so lang gets the person's language here once the screen opens.
export function LangEffect({ locale }: { locale: string }) {
  useEffect(() => {
    const root = document.documentElement;
    if (root.dataset.langLocked !== undefined) return;
    root.lang = locale;
  }, [locale]);
  return null;
}
