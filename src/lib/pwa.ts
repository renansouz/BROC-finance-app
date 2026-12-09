// Maskable icons get extra padding because Android crops them.
export const ICON_SIZES = [192, 512] as const;

export const iconUrl = (size: number, maskable = false) =>
  `/icons/${maskable ? "maskable" : "icon"}-${size}.png`;
