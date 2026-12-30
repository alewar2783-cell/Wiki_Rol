"use client";

import { useState } from "react";

/** Un número de suerte: puede ser negativo, salvo que tenga `min`. Vacío es 0. */
export function LuckBox({
  value,
  min,
  onChange,
  className,
}: {
  value: number;
  min?: number;
  onChange: (luck: number) => void;
  className: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      type="number"
      step={1}
      min={min}
      value={draft ?? value}
      onChange={(event) => {
        setDraft(event.target.value);
        const luck = Math.trunc(Number(event.target.value));
        if (Number.isFinite(luck)) onChange(Math.max(luck, min ?? luck));
      }}
      onBlur={() => setDraft(null)}
      className={className}
    />
  );
}
