"use client";

import { StarIcon } from "@/components/icons/star";
import { StarFillIcon } from "@/components/icons/star-fill";
import Link from "next/link";
import { es } from "@/i18n/es";
import type { AbilitySummary, SheetAbility } from "@/lib/sheets/abilities";
import { UseButton } from "./use-button";

// La zona «Habilidades favoritas» del HUD: las que la persona marcó con la estrella, con sus usos y el botón
// Usar. Un compañero solo recibe el resumen de las habilidades: para él no hay favoritas.

/** La estrella de una fila o de un panel: marca o quita la habilidad de las favoritas. */
export function StarToggle({
  name,
  starred,
  disabled,
  onToggle,
}: {
  name: string;
  starred: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  const t = es.abilities.favorites;
  return (
    <button
      type="button"
      aria-pressed={starred}
      aria-label={starred ? t.unstar(name) : t.star(name)}
      disabled={disabled}
      onClick={onToggle}
      className="text-wiki-muted hover:text-wiki-accent rounded-wiki shrink-0 p-0.5 disabled:opacity-50"
    >
      {starred ? <StarFillIcon size={14} aria-hidden /> : <StarIcon size={14} aria-hidden />}
    </button>
  );
}

function isFavorite(ability: AbilitySummary | SheetAbility): ability is SheetAbility {
  return "starred" in ability && ability.starred;
}

export function FavoriteAbilities({
  abilities,
  canEdit,
  pending,
  onUse,
  onUndo,
  lastUse,
  hrefOf,
}: {
  abilities: readonly (AbilitySummary | SheetAbility)[];
  /** Solo quien juega la ficha (o el GM) usa y deshace; los demás las leen. */
  canEdit: boolean;
  /** Hay un uso en camino: nada se puede usar hasta que termine. */
  pending: boolean;
  onUse: (id: string) => void;
  onUndo: () => void;
  /** El último uso que se puede deshacer, si hay. */
  lastUse: { id: string } | null;
  /** A dónde lleva tocar el nombre (el panel de la habilidad). */
  hrefOf?: (id: string) => string;
}) {
  const favorites = abilities.filter(isFavorite);
  if (favorites.length === 0) return null;
  const t = es.abilities;
  return (
    <section aria-label={t.favorites.title} className="flex min-w-0 flex-col gap-1">
      <h3 className="text-wiki-muted border-wiki-border border-b pb-0.5 text-xs font-semibold tracking-wide uppercase">
        {t.favorites.title}
      </h3>
      <ul className="flex flex-col gap-0.5">
        {favorites.map((ability) => (
          <li key={ability.id} className="flex items-center gap-2 text-sm">
            {hrefOf ? (
              <Link
                href={hrefOf(ability.id)}
                scroll={false}
                className="min-w-0 truncate font-medium hover:underline"
              >
                {ability.name}
              </Link>
            ) : (
              <span className="min-w-0 truncate font-medium">{ability.name}</span>
            )}
            {ability.usesMax !== null && ability.usesCurrent !== null && (
              <span className="text-wiki-muted text-xs tabular-nums">
                {t.uses(ability.usesCurrent, ability.usesMax)}
              </span>
            )}
            {canEdit && (
              <UseButton ability={ability} pending={pending} onUse={() => onUse(ability.id)} />
            )}
          </li>
        ))}
      </ul>
      {canEdit && lastUse && (
        <button
          type="button"
          disabled={pending}
          onClick={onUndo}
          className="text-wiki-link self-start text-xs hover:underline disabled:opacity-50"
        >
          {t.undo}
        </button>
      )}
    </section>
  );
}
