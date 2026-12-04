"use client";

import { useEffect, useState } from "react";
import type { Messages } from "@/i18n";
import {
  INSTALL_STORAGE_KEY,
  nextInstallState,
  shouldOfferInstall,
} from "@/lib/install-prompt";

type InstallEvent = Event & { prompt: () => Promise<void> };
type Props = { copy: Messages["install"] };

// Convite para instalar (F6-09): na terceira visita, uma vez, e some se dispensar.
export function InstallHint({ copy }: Props) {
  const [show, setShow] = useState(false);
  const [ios, setIos] = useState(false);
  const [event, setEvent] = useState<InstallEvent | null>(null);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    let state = nextInstallState(null);
    try {
      state = nextInstallState(localStorage.getItem(INSTALL_STORAGE_KEY));
      localStorage.setItem(INSTALL_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Sem armazenamento (aba privada): não incomoda a pessoa.
      return;
    }
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    setShow(shouldOfferInstall({ ...state, installed: standalone }));
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (!show || (!ios && !event)) return null;

  function dismiss() {
    setShow(false);
    try {
      const v = JSON.parse(localStorage.getItem(INSTALL_STORAGE_KEY) ?? "{}");
      localStorage.setItem(
        INSTALL_STORAGE_KEY,
        JSON.stringify({ ...v, dismissed: true }),
      );
    } catch {
      // nada a fazer
    }
  }

  async function install() {
    await event?.prompt();
    dismiss();
  }

  return (
    <aside
      aria-label={copy.title}
      className="mb-4 rounded-2xl border-2 border-primary/30 bg-primary/10 px-4 py-3 animate-rise"
    >
      <p className="text-base font-bold text-ink">{copy.title}</p>
      <p className="mt-1 text-sm text-ink">{ios ? copy.iosSteps : copy.lead}</p>
      <div className="mt-2 flex items-center gap-2">
        {!ios && event ? (
          <button
            type="button"
            onClick={install}
            className="min-h-11 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary focus-visible:outline-3 focus-visible:outline-brand-leaf"
          >
            {copy.button}
          </button>
        ) : null}
        <button
          type="button"
          onClick={dismiss}
          className="min-h-11 rounded-full px-3 text-sm font-semibold text-muted hover:text-ink focus-visible:outline-3 focus-visible:outline-brand-leaf"
        >
          {copy.dismiss}
        </button>
      </div>
    </aside>
  );
}
