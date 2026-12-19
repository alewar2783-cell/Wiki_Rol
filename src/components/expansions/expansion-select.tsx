"use client";

import { PuzzlePieceIcon } from "@/components/icons/puzzle-piece";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { setContentExpansion } from "@/server/actions/expansions";
import type { ExpansionOption } from "@/server/queries/expansions";

// De qué expansión es una página o una columna (EXP-02). Lo usan Herramientas del GM y el menú
// de columna de una colección.
export function ExpansionSelect({
  target,
  targetId,
  value,
  expansions,
}: {
  target: "page" | "column";
  targetId: string;
  value: string | null;
  expansions: ExpansionOption[];
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  if (expansions.length === 0) return null;
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="flex items-center gap-1 font-bold">
        <PuzzlePieceIcon size={12} /> {es.expansions.contentLabel}
      </span>
      <select
        defaultValue={value ?? ""}
        disabled={pending}
        onChange={(event) => {
          const expansionId = event.target.value || null;
          startTransition(async () =>
            setError((await setContentExpansion(target, targetId, expansionId)).error),
          );
        }}
        className="border-wiki-border bg-wiki-bg rounded-wiki self-start border px-2 py-1"
      >
        <option value="">{es.expansions.none}</option>
        {expansions.map((expansion) => (
          <option key={expansion.id} value={expansion.id}>
            {expansion.icon ? `${expansion.icon} ` : ""}
            {expansion.name}
          </option>
        ))}
      </select>
      {error && <span className="text-wiki-danger text-xs">{error}</span>}
    </label>
  );
}

/** Insignia "De la expansión X" (EXP-08). */
export function ExpansionBadge({ name, icon }: { name: string; icon: string | null }) {
  return (
    <span
      title={es.expansions.badge(name)}
      className="border-wiki-accent text-wiki-accent flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs"
    >
      {icon ? <span aria-hidden>{icon}</span> : <PuzzlePieceIcon size={12} aria-hidden />}
      {name}
    </span>
  );
}
