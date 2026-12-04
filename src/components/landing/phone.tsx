import type { ReactNode } from "react";

type Props = {
  children: ReactNode;
  // A tela é desenhada em 300 x 630 px; o zoom muda o tamanho sem refazer o layout.
  scale?: number;
  label?: string;
  className?: string;
};

// Moldura de celular em CSS. Com label, vira uma imagem para o leitor de tela; sem
// label, é decoração (o texto ao lado já explica).
export function Phone({ children, scale = 1, label, className = "" }: Props) {
  const a11y = label
    ? ({ role: "img", "aria-label": label } as const)
    : ({ "aria-hidden": true } as const);
  return (
    <div {...a11y} className={`shrink-0 ${className}`} style={{ zoom: scale }}>
      <div className="relative h-[630px] w-[300px] rounded-[52px] bg-[#0e1a13] p-[10px] shadow-[0_40px_80px_-24px_rgba(7,39,24,0.55),0_18px_36px_-18px_rgba(7,39,24,0.45),inset_0_0_0_2px_rgba(255,255,255,0.08)]">
        <div className="relative size-full overflow-hidden rounded-[42px] bg-bg">
          <div className="absolute top-[10px] left-1/2 z-20 h-[26px] w-[92px] -translate-x-1/2 rounded-full bg-[#0e1a13]" />
          <StatusBar />
          <div inert className="absolute inset-x-0 top-[46px] bottom-0">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatusBar() {
  return (
    <div className="absolute inset-x-0 top-0 z-10 flex h-[46px] items-center justify-between px-[30px] pt-[4px] text-[13px] font-semibold text-ink">
      <span>9:41</span>
      <span className="flex items-center gap-[5px]">
        <svg
          viewBox="0 0 18 12"
          className="h-[10px] w-[16px]"
          aria-hidden="true"
        >
          <rect x="0" y="8" width="3" height="4" rx="1" fill="currentColor" />
          <rect x="5" y="5" width="3" height="7" rx="1" fill="currentColor" />
          <rect x="10" y="2" width="3" height="10" rx="1" fill="currentColor" />
          <rect x="15" y="0" width="3" height="12" rx="1" fill="currentColor" />
        </svg>
        <svg
          viewBox="0 0 26 12"
          className="h-[11px] w-[24px]"
          aria-hidden="true"
        >
          <rect
            x="0.5"
            y="0.5"
            width="22"
            height="11"
            rx="3.5"
            fill="none"
            stroke="currentColor"
            opacity="0.4"
          />
          <rect x="2" y="2" width="17" height="8" rx="2" fill="currentColor" />
          <rect
            x="24"
            y="4"
            width="2"
            height="4"
            rx="1"
            fill="currentColor"
            opacity="0.4"
          />
        </svg>
      </span>
    </div>
  );
}
