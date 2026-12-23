"use client";

import { useRef, useState } from "react";
import { esBestiary } from "@/i18n/bestiary";
import { formatNumber, parseNumber } from "@/lib/bestiary/words";
import { useBestiary } from "./store";
import { inputClass } from "./ui";

/** Un número que se guarda al salir del campo o con Enter; Escape lo deja como estaba. */
export function NumberInput({
  value,
  onSave,
  label,
  className = inputClass,
}: {
  value: number;
  onSave: (value: number) => void;
  label?: string;
  className?: string;
}) {
  const { notify } = useBestiary();
  const [text, setText] = useState<string | null>(null);
  const cancelled = useRef(false);
  const finish = () => {
    const typed = text;
    setText(null);
    if (typed === null || cancelled.current) {
      cancelled.current = false;
      return;
    }
    const next = parseNumber(typed);
    if (next === null) notify(esBestiary.notANumber);
    else if (next !== value) onSave(next);
  };
  return (
    <input
      inputMode="decimal"
      aria-label={label}
      className={`${className} tabular-nums`}
      value={text ?? formatNumber(value)}
      onFocus={(event) => event.target.select()}
      onChange={(event) => setText(event.target.value)}
      onBlur={finish}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          event.currentTarget.blur();
        } else if (event.key === "Escape" && text !== null) {
          event.stopPropagation();
          event.preventDefault();
          cancelled.current = true;
          event.currentTarget.blur();
        }
      }}
    />
  );
}
