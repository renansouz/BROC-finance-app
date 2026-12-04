// Ícones do app instalado: o mascote sobre o creme da marca (public/icons). O
// "maskable" tem mais margem, porque o Android recorta em círculo ou gota.
export const ICON_SIZES = [192, 512] as const;

export const iconUrl = (size: number, maskable = false) =>
  `/icons/${maskable ? "maskable" : "icon"}-${size}.png`;
