import type { Metadata } from "next";
import type { Messages } from "@/core/i18n";
import { getMessages } from "./server";

type Options = { index?: boolean; referrer?: Metadata["referrer"] };

// Only the landing is indexable.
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
