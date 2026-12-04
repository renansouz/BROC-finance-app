import type { Metadata } from "next";
import type { Messages } from "./index";
import { getMessages } from "./server";

type Options = { index?: boolean; referrer?: Metadata["referrer"] };

// Título da aba no idioma da pessoa. Por padrão a tela não vai para o Google: só a
// landing, em texto estático, é pública para busca.
export async function pageMeta(
  title: (m: Messages) => string,
  { index = false, referrer }: Options = {},
): Promise<Metadata> {
  return {
    title: title(await getMessages()),
    ...(index ? {} : { robots: { index: false, follow: false } }),
    ...(referrer ? { referrer } : {}),
  };
}
