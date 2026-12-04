import { Mascot } from "./mascot";
import { Wordmark } from "./wordmark";

// Só aparece quando o <html> tem data-splash (ver src/lib/splash.ts).
export function Splash() {
  return (
    <div className="broc-splash" aria-hidden="true">
      <Mascot pose="acenando" size={120} priority />
      <Wordmark className="text-4xl text-ink" />
    </div>
  );
}
