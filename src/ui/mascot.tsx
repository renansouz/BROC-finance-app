import Image from "next/image";

// Sizes must match the real crops, or the page jumps on load.
export const POSES = {
  waving: [434, 512],
  relieved: [439, 512],
  "pointing-right": [432, 512],
  celebrating: [433, 512],
  "with-phone": [426, 512],
  content: [435, 512],
  "thumbs-up": [433, 512],
  happy: [447, 512],
  scared: [437, 512],
  "looking-back": [404, 512],
  default: [451, 512],
  thinking: [447, 512],
  surprised: [435, 512],
} as const satisfies Record<string, readonly [number, number]>;

export type MascotPose = keyof typeof POSES;

type Props = {
  pose: MascotPose;
  size: number;
  priority?: boolean;
  className?: string;
  fluid?: string;
};

export function Mascot({
  pose,
  size,
  priority = false,
  className = "",
  fluid,
}: Props) {
  const [w, h] = POSES[pose];
  const height = Math.round((size * h) / w);
  return (
    <Image
      src={`/broc/${pose}.webp`}
      alt=""
      width={size}
      height={height}
      priority={priority}
      style={fluid ? undefined : { width: size, height }}
      className={`shrink-0 select-none object-contain ${fluid ? `${fluid} w-auto` : ""} ${className}`}
      draggable={false}
    />
  );
}
