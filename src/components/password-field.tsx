"use client";

import { useState } from "react";
import { Field } from "@/components/ui/field";

type Props = {
  name: string;
  label: string;
  autoComplete: "current-password" | "new-password";
  showLabel: string;
  hideLabel: string;
  hint?: string;
  error?: string;
};

// Senha com botão de mostrar: no celular, digitar às cegas causa erro à toa.
export function PasswordField({
  name,
  label,
  autoComplete,
  showLabel,
  hideLabel,
  hint,
  error,
}: Props) {
  const [visible, setVisible] = useState(false);
  return (
    <Field
      name={name}
      label={label}
      type={visible ? "text" : "password"}
      autoComplete={autoComplete}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      required
      hint={hint}
      error={error}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-pressed={visible}
          aria-controls={name}
          className="min-h-10 rounded-full px-3 text-sm font-semibold text-primary focus-visible:outline-3 focus-visible:outline-brand-leaf"
        >
          {visible ? hideLabel : showLabel}
        </button>
      }
    />
  );
}
