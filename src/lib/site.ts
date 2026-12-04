// Endereço público do site, usado em links absolutos (compartilhamento, sitemap,
// dados estruturados). Vem do build; no desenvolvimento, o localhost.
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"
).replace(/\/+$/, "");
