import { es } from "@/i18n/es";
import type { Breakdown } from "@/lib/sheets/effects";

/**
 * La marca junto a un número que un efecto cambia: ▲ si lo sube, ▼ si lo baja, • si los efectos lo
 * dejan igual. Es un botón: abre el desglose. Sin renglones no hay nada que mostrar.
 */
export function EffectMark({
  breakdown,
  onOpen,
}: {
  breakdown: Breakdown;
  onOpen: (breakdown: Breakdown) => void;
}) {
  if (breakdown.steps.length === 0 && breakdown.ignored.length === 0) return null;
  const t = es.effects.breakdown;
  const up = breakdown.result > breakdown.base;
  const down = breakdown.result < breakdown.base;
  return (
    <button
      type="button"
      aria-label={t.open(breakdown.label)}
      title={up ? t.raises : down ? t.lowers : t.neutral}
      onClick={() => onOpen(breakdown)}
      className={`rounded-wiki hover:bg-wiki-hover px-0.5 text-xs leading-none ${
        up ? "text-wiki-success" : down ? "text-wiki-danger" : "text-wiki-muted"
      }`}
    >
      {up ? "▲" : down ? "▼" : "•"}
    </button>
  );
}
