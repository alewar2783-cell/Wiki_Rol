"use client";

import { useRef } from "react";

type Props = {
  action: (formData: FormData) => Promise<void>;
  id: string;
  value: string;
  options: { value: string; label: string }[];
  label: string;
  /** El campo que se envía (por defecto "status"). */
  name?: string;
};

// Selector que se guarda solo al cambiarlo (estado de campañas y partidas, plantilla de ficha).
export function StatusSelect({ action, id, value, options, label, name = "status" }: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <form ref={formRef} action={action}>
      <input type="hidden" name="id" value={id} />
      <select
        key={value}
        name={name}
        defaultValue={value}
        aria-label={label}
        onChange={() => formRef.current?.requestSubmit()}
        className="border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-xs"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </form>
  );
}
