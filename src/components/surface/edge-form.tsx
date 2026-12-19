"use client";

import { useState } from "react";
import { ArrowsLeftRightIcon } from "@/components/icons/arrows-left-right";
import { TrashIcon } from "@/components/icons/trash";
import { es } from "@/i18n/es";
import { directionOf, relationOf, relationsOf, type TemplateId } from "@/lib/surface/templates";
import {
  DIRECTIONS,
  SURFACE_COLORS,
  type Direction,
  type EdgeChanges,
  type SurfaceColor,
  type SurfaceEdge,
} from "@/lib/surface/types";
import { FIELD_CLASS, SurfaceButton } from "./controls";

/** Nombre, tipo o color, dirección y borrado de una conexión. */
export function EdgeForm({
  edge,
  template,
  onChange,
  onDelete,
}: {
  edge: SurfaceEdge;
  template: TemplateId | null;
  onChange?: (changes: EdgeChanges) => void;
  onDelete?: () => void;
}) {
  const t = es.surface;
  const label = edge.label ?? "";
  // Borrador del nombre; si cambia por fuera (deshacer, otra persona) manda lo nuevo
  const [draft, setDraft] = useState(label);
  const [seen, setSeen] = useState(label);
  if (seen !== label) {
    setSeen(label);
    setDraft(label);
  }
  const save = () => {
    if (draft.trim() !== label) onChange?.({ label: draft.trim() });
  };
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      {onChange ? (
        <>
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={60}
            aria-label={t.edgeName}
            placeholder={t.edgeNamePlaceholder}
            className={`${FIELD_CLASS} w-40`}
            onBlur={save}
            onKeyDown={(e) => {
              if (e.key === "Enter") save();
            }}
          />
          {template ? (
            <select
              aria-label={t.edgeType}
              className={FIELD_CLASS}
              value={edge.type ?? ""}
              onChange={(e) => {
                const relation = relationOf(template, e.target.value);
                if (relation) onChange({ type: relation.id, direction: directionOf(relation) });
              }}
            >
              {relationOf(template, edge.type) ? null : <option value={edge.type ?? ""} />}
              {relationsOf(template).map((r) => (
                <option key={r.id} value={r.id}>
                  {t.relations[r.id]}
                </option>
              ))}
            </select>
          ) : (
            <select
              aria-label={t.edgeColor}
              className={FIELD_CLASS}
              value={edge.color ?? "muted"}
              onChange={(e) =>
                // Las opciones salen de SURFACE_COLORS
                onChange({ color: e.target.value as SurfaceColor })
              }
            >
              {SURFACE_COLORS.map((c) => (
                <option key={c} value={c}>
                  {t.colors[c]}
                </option>
              ))}
            </select>
          )}
          <select
            aria-label={t.edgeDirection}
            className={FIELD_CLASS}
            value={edge.direction ?? "none"}
            onChange={(e) =>
              // Las opciones salen de DIRECTIONS
              onChange({ direction: e.target.value as Direction })
            }
          >
            {DIRECTIONS.map((d) => (
              <option key={d} value={d}>
                {t.directions[d]}
              </option>
            ))}
          </select>
          <SurfaceButton
            icon={ArrowsLeftRightIcon}
            label={t.flip}
            onClick={() => onChange({ from: edge.to, to: edge.from })}
          />
        </>
      ) : null}
      {onDelete ? <SurfaceButton icon={TrashIcon} label={t.deleteEdge} onClick={onDelete} /> : null}
    </div>
  );
}
