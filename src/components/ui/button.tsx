import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost";

// Botão em forma de tecla: aresta inferior grossa que "afunda" ao tocar.
// Alvo de toque de 48 px; o movimento some com prefers-reduced-motion.
const base =
  "inline-flex min-h-12 w-full select-none items-center justify-center gap-2 rounded-full px-6 text-base font-semibold transition-[transform,border-width,filter] duration-150 ease-out focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-leaf disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none";

const variants: Record<ButtonVariant, string> = {
  primary:
    "border-b-4 border-primary-edge bg-primary text-on-primary hover:brightness-105 active:translate-y-0.5 active:border-b-2",
  secondary:
    "border-2 border-b-4 border-line bg-surface text-ink active:translate-y-0.5 active:border-b-2",
  ghost: "text-primary underline-offset-4 hover:underline",
};

export function buttonClass(variant: ButtonVariant = "primary", extra = "") {
  return `${base} ${variants[variant]} ${extra}`.trim();
}

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  pending?: boolean;
};

export function Button({
  variant = "primary",
  pending = false,
  type = "button",
  className = "",
  disabled,
  children,
  ...rest
}: Props) {
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      className={buttonClass(variant, className)}
    >
      {pending ? (
        <span
          aria-hidden="true"
          className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none"
        />
      ) : null}
      {children}
    </button>
  );
}
