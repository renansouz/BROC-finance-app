type Props = { name: string; image: string | null; size?: number };

// Foto da pessoa, ou a inicial do nome quando não há foto.
export function Avatar({ name, image, size = 40 }: Props) {
  const initial = name.trim().charAt(0).toUpperCase() || "?";
  const box = { width: size, height: size };
  return image ? (
    // biome-ignore lint/performance/noImgElement: data URL pequena, next/image não otimiza
    <img
      src={image}
      alt=""
      style={box}
      className="shrink-0 rounded-full object-cover"
    />
  ) : (
    <span
      aria-hidden="true"
      style={{ ...box, fontSize: size * 0.45 }}
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-primary font-display font-bold text-on-primary"
    >
      {initial}
    </span>
  );
}
