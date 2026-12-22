"use client";

import { useState } from "react";
import { inputClass } from "./ui";

/** Un texto que se guarda al salir del campo o con Enter. */
export function TextInput({
  value,
  onSave,
  label,
  maxLength,
  placeholder,
  className = inputClass,
  multiline = false,
}: {
  value: string;
  onSave: (value: string) => void;
  label?: string;
  maxLength: number;
  placeholder?: string;
  className?: string;
  /** Crece con el texto, pero sigue siendo una sola línea: Enter guarda. */
  multiline?: boolean;
}) {
  const [text, setText] = useState<string | null>(null);
  const shared = {
    "aria-label": label,
    className,
    maxLength,
    placeholder,
    value: text ?? value,
    onChange: (event: { target: { value: string } }) => setText(event.target.value),
    onBlur: () => {
      if (text !== null && text.trim() !== value) onSave(text.replace(/\s+/g, " ").trim());
      setText(null);
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      event.currentTarget.blur();
    },
  };
  return multiline ? <textarea rows={1} spellCheck={false} {...shared} /> : <input {...shared} />;
}
