// Install prompt: 3rd visit only, never once installed, gone once dismissed.
export const INSTALL_AFTER_VISITS = 3;
export const INSTALL_STORAGE_KEY = "broc.install";

export type InstallState = { visits: number; dismissed: boolean };

export function shouldOfferInstall(s: InstallState & { installed: boolean }) {
  return !s.installed && !s.dismissed && s.visits >= INSTALL_AFTER_VISITS;
}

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
    // unreadable, start over
  }
  return { visits: 1, dismissed: false };
}
