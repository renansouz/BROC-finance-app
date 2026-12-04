// Convite para instalar o app (F6-09): só na terceira visita, nunca para quem já
// instalou, e some de vez quando a pessoa dispensa.
export const INSTALL_AFTER_VISITS = 3;
export const INSTALL_STORAGE_KEY = "broc.install";

export type InstallState = { visits: number; dismissed: boolean };

export function shouldOfferInstall(s: InstallState & { installed: boolean }) {
  return !s.installed && !s.dismissed && s.visits >= INSTALL_AFTER_VISITS;
}

// Uma abertura = uma visita. O que estiver guardado e não fizer sentido vira estado novo.
export function nextInstallState(stored: string | null): InstallState {
  try {
    const v: unknown = stored === null ? null : JSON.parse(stored);
    if (
      typeof v === "object" &&
      v !== null &&
      "visits" in v &&
      typeof v.visits === "number" &&
      Number.isInteger(v.visits) &&
      v.visits >= 0 &&
      "dismissed" in v &&
      typeof v.dismissed === "boolean"
    )
      return { visits: v.visits + 1, dismissed: v.dismissed };
  } catch {
    // guardado ilegível: começa de novo
  }
  return { visits: 1, dismissed: false };
}
