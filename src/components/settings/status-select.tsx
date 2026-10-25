"use client";

import { useRef } from "react";

type Props = {
  action: (formData: FormData) => Promise<void>;
  id: string;
  value: string;
  options: { value: string; label: string }[];
  label: string;
};

// Selector de estado que se guarda solo al cambiarlo (campañas y partidas).
export function StatusSelect({ action, id, value, options, label }: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <form ref={formRef} action={action}>
      <input type="hidden" name="id" value={id} />
      <select
        key={value}
        name="status"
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
