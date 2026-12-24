"use client";

import { type ReactNode, useMemo, useState } from "react";
import { ArrowsOutIcon } from "@/components/icons/arrows-out";
import { MinusIcon } from "@/components/icons/minus";
import { PlusIcon } from "@/components/icons/plus";
import { XIcon } from "@/components/icons/x";
import { es } from "@/i18n/es";
import { searchMarks } from "@/lib/atlas/search";
import type { Atlas } from "@/lib/atlas/types";
import type { AtlasPick, AtlasView } from "@/lib/atlas/view";

// Lo que comparten la pantalla de ver y la de editar: buscar, dónde estás, y los botones de la cámara.

export function AtlasSearch({
  atlas,
  onPick,
}: {
  atlas: Atlas;
  onPick: (pick: AtlasPick) => void;
}) {
  const [query, setQuery] = useState("");
  const found = useMemo(() => searchMarks(atlas, query), [atlas, query]);
  return (
    <div className="wiki-float bg-wiki-bg! rounded-wiki pointer-events-auto w-60 max-w-full p-1.5">
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={es.maps.atlas.search}
        aria-label={es.maps.atlas.search}
        className="border-wiki-border bg-wiki-bg rounded-wiki placeholder:text-wiki-muted w-full border px-2 py-1 text-sm"
      />
      {query.trim() !== "" &&
        (found.length === 0 ? (
          <p role="status" className="text-wiki-muted px-2 py-1 text-sm">
            {es.maps.atlas.noResults}
          </p>
        ) : (
          <ul className="mt-1 max-h-64 overflow-y-auto">
            {found.map((one) => (
              <li key={one.mark.id}>
                <button
                  type="button"
                  onClick={() => {
                    onPick(one);
                    setQuery("");
                  }}
                  className="btn btn-quiet w-full justify-start text-left text-sm"
                >
                  {one.mark.name}
                </button>
              </li>
            ))}
          </ul>
        ))}
    </div>
  );
}

/** Los mapas en los que se está, del de arriba al más detallado. */
export function AtlasTrail({
  atlas,
  trail,
  onGo,
}: {
  atlas: Atlas;
  trail: string[];
  onGo: (mapId: string) => void;
}) {
  if (trail.length < 2) return null;
  return (
    <nav
      aria-label={es.maps.atlas.trail}
      className="wiki-float bg-wiki-bg! rounded-wiki pointer-events-auto flex max-w-full flex-wrap items-center p-1.5"
    >
      {trail.map((mapId, index) => (
        <span key={mapId} className="flex items-center">
          {index > 0 && (
            <span aria-hidden className="text-wiki-muted">
              ›
            </span>
          )}
          <button type="button" onClick={() => onGo(mapId)} className="btn btn-sm btn-quiet">
            {atlas.maps.find((map) => map.id === mapId)?.name}
          </button>
        </span>
      ))}
    </nav>
  );
}

const CONTROLS = [
  [es.maps.atlas.zoomIn, PlusIcon, (view: AtlasView) => view.zoom(1.6)],
  [es.maps.atlas.zoomOut, MinusIcon, (view: AtlasView) => view.zoom(1 / 1.6)],
  [es.maps.atlas.home, ArrowsOutIcon, (view: AtlasView) => view.home()],
] as const;

export function AtlasControls({ onView }: { onView: (use: (view: AtlasView) => void) => void }) {
  return (
    <div className="wiki-float bg-wiki-bg! rounded-wiki absolute top-1/2 right-2 flex -translate-y-1/2 flex-col p-1">
      {CONTROLS.map(([label, Icon, run]) => (
        <button
          key={label}
          type="button"
          aria-label={label}
          title={label}
          onClick={() => onView(run)}
          className="btn btn-quiet pointer-coarse:min-h-11 pointer-coarse:min-w-11"
        >
          <Icon size={18} aria-hidden />
        </button>
      ))}
    </div>
  );
}

/** «No se pudo cargar una parte»: se reintenta solo, y se puede cerrar. */
export function AtlasLoadFailed({ onClose }: { onClose: () => void }) {
  return (
    <div
      role="status"
      className="wiki-float bg-wiki-bg! rounded-wiki absolute top-2 right-2 flex max-w-xs items-start gap-2 p-2 text-sm"
    >
      <span>{es.maps.atlas.loadFailed}</span>
      <button
        type="button"
        aria-label={es.maps.atlas.close}
        onClick={onClose}
        className="btn btn-sm btn-quiet"
      >
        <XIcon size={14} aria-hidden />
      </button>
    </div>
  );
}

/** Un botón de la barra que es solo un ícono. */
export function ToolButton({
  label,
  children,
  ...props
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="btn btn-sm btn-quiet"
      {...props}
    >
      {children}
    </button>
  );
}
