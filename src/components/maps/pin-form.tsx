"use client";

import { TrashIcon } from "@/components/icons/trash";
import { es } from "@/i18n/es";
import { destinationMaps, type PinFormValue, sortedLayers } from "@/lib/maps/editor";
import { PIN_COLOR_KEYS, PIN_COLORS, PIN_ICONS } from "@/lib/maps/pins";
import type { MapLayer } from "@/lib/maps/types";
import { PageSearch, type PickedPage } from "./page-search";
import { pinIconComponent } from "./pin-icons";

type Props = {
  worldSlug: string;
  /** El mapa que se edita: no se ofrece como destino de sus propios pines. */
  currentMapId: string;
  /** Todos los mapas del mundo que el GM puede elegir como destino. */
  maps: { id: string; name: string }[];
  layers: MapLayer[];
  value: PinFormValue;
  /** El título de la página destino (si el pin lleva a una). */
  targetPageTitle: string | null;
  disabled?: boolean;
  /** Cambios que se guardan al momento (ícono, color, capa, destino) y la etiqueta al salir del campo. */
  onChange: (patch: Partial<PinFormValue>) => void;
  onPickPage: (page: PickedPage) => void;
  onDelete: () => void;
};

const text = es.maps.editor.pin;

// El formulario de un pin (solo dibuja: guardar es cosa de quien lo usa). La etiqueta es un campo que
// se confirma al salir de él o con Enter; lo demás se aplica al elegirlo.
export function PinForm({
  worldSlug,
  currentMapId,
  maps,
  layers,
  value,
  targetPageTitle,
  disabled = false,
  onChange,
  onPickPage,
  onDelete,
}: Props) {
  const destinations = destinationMaps(maps, currentMapId);
  const targetMapName = value.targetMapId
    ? (maps.find((map) => map.id === value.targetMapId)?.name ?? "…")
    : null;
  const hasTarget = value.targetPageId !== null || value.targetMapId !== null;

  return (
    <div className="flex flex-col gap-4 text-sm">
      <label className="flex flex-col gap-1">
        <span className="text-wiki-muted text-xs tracking-wide uppercase">{text.label}</span>
        <input
          defaultValue={value.label}
          maxLength={80}
          disabled={disabled}
          placeholder={text.labelPlaceholder}
          onBlur={(event) => {
            const label = event.target.value.trim();
            if (label !== value.label) onChange({ label });
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          className="border-wiki-border bg-wiki-bg rounded-wiki placeholder:text-wiki-muted border px-2 py-1 disabled:opacity-60"
        />
      </label>

      <fieldset className="flex flex-col gap-1">
        <legend className="text-wiki-muted mb-1 text-xs tracking-wide uppercase">
          {text.icon}
        </legend>
        <div className="grid grid-cols-6 gap-1">
          {PIN_ICONS.map((key) => {
            const Icon = pinIconComponent(key);
            const name = text.iconNames[key];
            const unavailable = key === "page" && value.targetPageId === null;
            return (
              <button
                key={key}
                type="button"
                data-icon={key}
                aria-pressed={value.icon === key}
                aria-label={name}
                title={unavailable ? text.pageIconNeedsPage : name}
                disabled={disabled || unavailable}
                onClick={() => onChange({ icon: key })}
                className={`rounded-wiki flex h-8 items-center justify-center border disabled:opacity-40 ${
                  value.icon === key
                    ? "border-wiki-accent bg-wiki-canvas text-wiki-accent"
                    : "border-wiki-border hover:bg-wiki-canvas"
                }`}
              >
                <Icon size={16} aria-hidden />
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-1">
        <legend className="text-wiki-muted mb-1 text-xs tracking-wide uppercase">
          {text.color}
        </legend>
        <div className="flex flex-wrap gap-2">
          {PIN_COLOR_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              data-color={key}
              aria-pressed={value.color === key}
              aria-label={text.colorNames[key]}
              title={text.colorNames[key]}
              disabled={disabled}
              onClick={() => onChange({ color: key })}
              style={{ backgroundColor: PIN_COLORS[key] }}
              className={`h-6 w-6 rounded-full border-2 disabled:opacity-40 ${
                value.color === key
                  ? "border-wiki-accent ring-wiki-text ring-1"
                  : "border-wiki-border"
              }`}
            />
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-wiki-muted mb-1 text-xs tracking-wide uppercase">
          {text.target}
        </legend>
        <p className="text-xs" aria-live="polite">
          {value.targetPageId
            ? text.targetPage(targetPageTitle ?? "…")
            : targetMapName
              ? text.targetMap(targetMapName)
              : text.noTarget}
        </p>
        <PageSearch worldSlug={worldSlug} onPick={onPickPage} disabled={disabled} />
        <label className="flex flex-col gap-1">
          <span className="text-wiki-muted text-xs">{text.mapTarget}</span>
          <select
            value={value.targetMapId ?? ""}
            disabled={disabled}
            onChange={(event) => {
              const mapId = event.target.value;
              if (mapId) onChange({ targetMapId: mapId });
              else if (value.targetMapId !== null) onChange({ targetMapId: null });
            }}
            className="border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1"
          >
            <option value="">{text.noMap}</option>
            {destinations.map((map) => (
              <option key={map.id} value={map.id}>
                {map.name}
              </option>
            ))}
          </select>
        </label>
        {hasTarget && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange({ targetPageId: null, targetMapId: null })}
            className="text-wiki-link self-start text-xs hover:underline disabled:opacity-60"
          >
            {text.clearTarget}
          </button>
        )}
      </fieldset>

      <label className="flex flex-col gap-1">
        <span className="text-wiki-muted text-xs tracking-wide uppercase">{text.layer}</span>
        <select
          value={value.layerId ?? ""}
          disabled={disabled}
          onChange={(event) => onChange({ layerId: event.target.value || null })}
          className="border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1"
        >
          <option value="">{text.noLayer}</option>
          {sortedLayers(layers).map((layer) => (
            <option key={layer.id} value={layer.id}>
              {layer.name}
            </option>
          ))}
        </select>
      </label>

      <button
        type="button"
        disabled={disabled}
        onClick={onDelete}
        className="border-wiki-danger text-wiki-danger rounded-wiki inline-flex items-center gap-1 self-start border px-3 py-1 text-sm disabled:opacity-60"
      >
        <TrashIcon size={14} aria-hidden /> {text.delete}
      </button>
    </div>
  );
}
