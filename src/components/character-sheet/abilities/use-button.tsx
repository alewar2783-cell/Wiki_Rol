"use client";

import { es } from "@/i18n/es";
import type { SheetAbility } from "@/lib/sheets/abilities";

/** Una competencia no cuesta, no gasta usos y no crea efectos: no hay nada que «usar». */
export function isCompetency(ability: SheetAbility): boolean {
  return ability.costs.length === 0 && ability.usesMax === null && ability.useKind === null;
}

/** El botón Usar. Se desactiva mientras se guarda, para que un doble toque no use dos veces. */
export function UseButton({
  ability,
  pending,
  onUse,
  large = false,
}: {
  ability: SheetAbility;
  pending: boolean;
  onUse: () => void;
  /** El del panel, que es la acción principal. */
  large?: boolean;
}) {
  if (isCompetency(ability)) return null;
  return (
    <button
      type="button"
      disabled={pending}
      aria-label={es.abilities.useAbility(ability.name)}
      onClick={onUse}
      className={
        large
          ? "btn btn-sm btn-primary px-4"
          : "bg-wiki-accent text-wiki-bg rounded-wiki shrink-0 px-2 py-0.5 text-xs font-semibold disabled:opacity-50"
      }
    >
      {es.abilities.use}
    </button>
  );
}
