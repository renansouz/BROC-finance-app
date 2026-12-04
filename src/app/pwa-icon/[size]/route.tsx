import { ImageResponse } from "next/og";
import { APPLE_ICON_SIZE, ICON_SIZES } from "@/lib/pwa";

const ALLOWED: readonly number[] = [...ICON_SIZES, APPLE_ICON_SIZE];

// Ícone do app: "B." da marca sobre o verde-floresta. O "maskable" deixa margem
// de segurança (o Android recorta em círculo ou gota); o resto é quadrado inteiro.
export async function GET(req: Request, ctx: RouteContext<"/pwa-icon/[size]">) {
  const { size: raw } = await ctx.params;
  const size = Number(raw);
  if (!ALLOWED.includes(size)) return new Response(null, { status: 404 });
  const maskable = new URL(req.url).searchParams.has("maskable");
  const font = Math.round(size * (maskable ? 0.42 : 0.56));
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#072718",
        color: "#f6f3ea",
        fontSize: font,
        fontWeight: 800,
        letterSpacing: -font * 0.04,
      }}
    >
      B<span style={{ color: "#1b9c52" }}>.</span>
    </div>,
    {
      width: size,
      height: size,
      headers: { "cache-control": "public, max-age=86400" },
    },
  );
}
