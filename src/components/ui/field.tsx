import type { InputHTMLAttributes, ReactNode } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "name"> & {
  name: string;
  label: string;
  hint?: string;
  error?: string;
  trailing?: ReactNode;
};

// Campo com rótulo sempre visível, dica e erro ligados ao input para o leitor de
// tela. Fonte de 16 px: abaixo disso o iPhone dá zoom ao focar.
export function Field({
  name,
  label,
  hint,
  error,
  trailing,
  className = "",
  ...rest
}: Props) {
  const describedBy = error
    ? `${name}-erro`
    : hint
      ? `${name}-dica`
      : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={name} className="text-sm font-semibold text-ink">
        {label}
      </label>
      <div className="relative">
        <input
          {...rest}
          id={name}
          name={name}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`min-h-12 w-full rounded-xl border-2 border-line bg-surface px-4 text-base text-ink placeholder:text-muted/70 focus-visible:border-primary focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-brand-leaf/40 aria-invalid:border-danger ${trailing ? "pr-24" : ""} ${className}`}
        />
        {trailing ? (
          <div className="absolute inset-y-0 right-2 flex items-center">
            {trailing}
          </div>
        ) : null}
      </div>
      {error ? (
        <p
          id={`${name}-erro`}
          className="flex items-start gap-1.5 text-sm text-danger"
        >
          <span aria-hidden="true" className="font-bold">
            !
          </span>
          {error}
        </p>
      ) : hint ? (
        <p id={`${name}-dica`} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
