"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type ReactNode, Suspense } from "react";

// ?next is read on the client inside a small Suspense boundary. If the whole form
// waited for the URL it would remount and wipe what was typed (seen on a cold server).

function Hidden() {
  const next = useSearchParams().get("next") ?? "";
  return <input type="hidden" name="next" value={next} />;
}

export function NextField() {
  return (
    <Suspense fallback={<input type="hidden" name="next" value="" />}>
      <Hidden />
    </Suspense>
  );
}

type LinkProps = { href: string; className?: string; children: ReactNode };

function Carry({ href, className, children }: LinkProps) {
  const next = useSearchParams().get("next");
  const to = next ? `${href}?next=${encodeURIComponent(next)}` : href;
  return (
    <Link href={to} className={className}>
      {children}
    </Link>
  );
}

export function NextLink(props: LinkProps) {
  return (
    <Suspense
      fallback={
        <Link href={props.href} className={props.className}>
          {props.children}
        </Link>
      }
    >
      <Carry {...props} />
    </Suspense>
  );
}
