"use client";

// Escolha única em forma de botões (categoria, meio, de quem é). Por dentro são
// rádios de verdade: o formulário envia o valor e o teclado e o leitor de tela
// funcionam como em qualquer grupo de opções.
type Option = { value: string; label: string };
type Props = {
  name: string;
  legend: string;
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  error?: string;
};

export function ChipGroup({
  name,
  legend,
  options,
  value,
  onChange,
  error,
}: Props) {
  return (
    <fieldset
      className="flex flex-col gap-2"
      aria-invalid={error ? true : undefined}
    >
      <legend className="pb-2 text-sm font-semibold text-ink">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={o.value}
            className="relative flex min-h-11 cursor-pointer items-center rounded-full border-2 border-line bg-surface px-4 text-sm font-semibold text-ink transition-colors has-checked:border-primary has-checked:bg-primary has-checked:text-on-primary has-focus-visible:outline-3 has-focus-visible:outline-brand-leaf motion-reduce:transition-none"
          >
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              className="sr-only"
            />
            {o.label}
          </label>
        ))}
      </div>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
    </fieldset>
  );
}
