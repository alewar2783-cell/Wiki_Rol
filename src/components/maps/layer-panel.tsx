import { StackIcon } from "@/components/icons/stack";
import { es } from "@/i18n/es";
import type { MapLayer } from "@/lib/maps/types";

type Props = {
  layers: MapLayer[];
  /** Qué capas están encendidas (id → sí/no). Una que no figura cuenta como apagada. */
  on: Record<string, boolean>;
  onToggle: (layerId: string) => void;
};

// Panel de capas del mapa: una casilla por capa. Solo dibuja; el estado vive en quien lo usa.
// Sin capas no hay panel.
export function LayerPanel({ layers, on, onToggle }: Props) {
  if (layers.length === 0) return null;
  return (
    <fieldset className="border-wiki-border bg-wiki-panel text-wiki-text rounded-wiki flex max-w-56 min-w-36 flex-col gap-1 border p-2 text-sm shadow-md">
      <legend className="sr-only">{es.maps.layers}</legend>
      <p
        aria-hidden="true"
        className="text-wiki-muted flex items-center gap-1 text-xs font-semibold uppercase"
      >
        <StackIcon size={14} /> {es.maps.layers}
      </p>
      {layers.map((layer) => (
        <label key={layer.id} className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={on[layer.id] === true}
            onChange={() => onToggle(layer.id)}
            className="accent-[var(--wiki-accent)]"
          />
          <span className="min-w-0 truncate">{layer.name}</span>
        </label>
      ))}
    </fieldset>
  );
}
