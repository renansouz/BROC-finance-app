import { cookies } from "next/headers";
import { LANG_COOKIE, locales } from "@/i18n/config";

// A landing escolhe o idioma pelo endereço (/ ou /en). Ao entrar ou criar conta, o
// app passa a falar o mesmo idioma: grava o cookie e segue para a tela pedida.
const DESTINATIONS = ["/cadastrar", "/entrar"] as const;
const YEAR_SECONDS = 60 * 60 * 24 * 365;

export async function GET(req: Request, ctx: RouteContext<"/lang/[locale]">) {
  const { locale: raw } = await ctx.params;
  const locale = locales.find((l) => l === raw);
  const to = new URL(req.url).searchParams.get("to");
  const target = DESTINATIONS.find((d) => d === to) ?? "/entrar";
  if (locale) {
    (await cookies()).set(LANG_COOKIE, locale, {
      path: "/",
      maxAge: YEAR_SECONDS,
      sameSite: "lax",
    });
  }
  return new Response(null, { status: 303, headers: { location: target } });
}
