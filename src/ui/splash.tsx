import { Mascot } from "./mascot";
import { Wordmark } from "./wordmark";

export function Splash() {
  return (
    <div className="broc-splash" aria-hidden="true">
      <Mascot pose="waving" size={120} priority />
      <Wordmark className="text-4xl text-ink" />
    </div>
  );
}
