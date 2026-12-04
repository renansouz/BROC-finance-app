// Ícones do app instalado (F6-02). São desenhados na hora, sem imagem guardada no Git:
// o mascote só entra depois que os direitos forem resolvidos (A-02).
export const ICON_SIZES = [192, 512] as const;
export type IconSize = (typeof ICON_SIZES)[number] | 180;
export const APPLE_ICON_SIZE = 180;

export const iconUrl = (size: number, maskable = false) =>
  `/pwa-icon/${size}${maskable ? "?maskable=1" : ""}`;
