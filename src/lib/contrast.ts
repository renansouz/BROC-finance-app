function channel(value: number): number {
  const s = value / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) {
    throw new RangeError(`cor inválida: ${hex} (esperado #rrggbb)`);
  }
  const n = Number.parseInt(hex.slice(1), 16);
  const r = Math.floor(n / 65536);
  const g = Math.floor(n / 256) % 256;
  const b = n % 256;
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

// Razão de contraste do WCAG: de 1 (iguais) a 21 (preto sobre branco).
// Texto comum precisa de 4,5 ou mais.
export function contrastRatio(a: string, b: string): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
