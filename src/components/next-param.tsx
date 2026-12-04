"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type ReactNode, Suspense } from "react";

// O destino depois de entrar (?next) é lido no navegador, dentro de um pedaço
// pequeno com Suspense. A página e o formulário continuam estáticos: se o formulário
// inteiro esperasse a URL, ele seria trocado por outro e apagaria o que a pessoa já
// digitou (aconteceu em servidor frio).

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

// Link para a outra tela de conta que leva o mesmo destino junto.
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
