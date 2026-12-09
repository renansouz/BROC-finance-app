import { Mascot } from "./mascot";

export function Loading() {
  return (
    <div className="flex flex-1 items-center justify-center" aria-busy="true">
      <Mascot pose="thinking" size={96} />
    </div>
  );
}
