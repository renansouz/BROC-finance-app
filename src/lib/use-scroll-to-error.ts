"use client";

import { type RefObject, useEffect } from "react";

// After a failed submit, scroll the first error into view. Each submit returns a
// new state object, so it fires even when the message repeats.
export function useScrollToError(
  state: unknown,
  ref: RefObject<HTMLElement | null>,
) {
  useEffect(() => {
    if (!state) return;
    const target = ref.current?.querySelector<HTMLElement>(
      '[role="alert"], [aria-invalid="true"]',
    );
    if (!target) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({
      block: "center",
      behavior: calm ? "auto" : "smooth",
    });
  }, [state, ref]);
}
