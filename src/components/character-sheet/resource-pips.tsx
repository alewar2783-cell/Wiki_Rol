import { es } from "@/i18n/es";

/** Con más puestos que estos no se dibujan (se avisa y queda el número). */
export const MAX_PIPS = 40;

/** Tocar el puesto `index` (desde 0): deja `index + 1`; tocar el último lleno lo baja. */
export function pipValue(current: number | null, index: number): number {
  return index + 1 === current ? index : index + 1;
}

/**
 * Los puestos de un recurso: redondos (puntitos) o cuadrados (casillas). El área que se toca es más
 * grande que el dibujo y con el dedo llega a 44 px sin pisar a la de al lado.
 */
export function ResourcePips({
  label,
  shape,
  current,
  limit,
  color,
  disabled,
  onChange,
}: {
  label: string;
  shape: "pips" | "boxes";
  current: number | null;
  limit: number;
  /** Un color del tema (`barColorVar`). */
  color: string;
  disabled: boolean;
  onChange: (current: number) => void;
}) {
  if (limit > MAX_PIPS) {
    return <p className="text-wiki-muted text-xs">{es.sheets.arrange.tooMany(MAX_PIPS)}</p>;
  }
  return (
    <div className="flex flex-wrap gap-0.5">
      {Array.from({ length: Math.floor(limit) }, (_, index) => {
        const on = index < (current ?? 0);
        return (
          <button
            key={index}
            type="button"
            role="checkbox"
            aria-checked={on}
            aria-label={es.sheets.pip(label, index + 1)}
            disabled={disabled}
            onClick={() => onChange(pipValue(current, index))}
            className="hover:bg-wiki-hover rounded-wiki grid size-7 shrink-0 place-items-center disabled:cursor-default pointer-coarse:size-11"
          >
            <span
              aria-hidden
              className={`border-wiki-soft/60 bg-wiki-bg size-5 border-2 pointer-coarse:size-6 ${
                shape === "boxes" ? "rounded-[5px]" : "rounded-full"
              }`}
              style={on ? { background: color, borderColor: color } : undefined}
            />
          </button>
        );
      })}
    </div>
  );
}
