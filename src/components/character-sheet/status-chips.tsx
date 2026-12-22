"use client";

import { PlusIcon } from "@/components/icons/plus";
import { type ReactNode, useState } from "react";
import { es } from "@/i18n/es";
import type { SheetField } from "@/lib/sheets/variables";

// Los efectos de estado, como en el diseño aprobado: a la vista solo los que están puestos; el resto
// se elige desde «Agregar». Al acomodar la ficha se ven todos, porque cada uno tiene sus ajustes.

export function StatusChips({
  statuses,
  renderStatus,
  canEdit,
  showAll,
}: {
  statuses: SheetField[];
  renderStatus: (field: SheetField) => ReactNode;
  canEdit: boolean;
  showAll: boolean;
}) {
  const t = es.sheets.statuses;
  const [picking, setPicking] = useState(false);
  const row = "flex flex-wrap items-center gap-1.5";
  if (showAll) return <div className={row}>{statuses.map(renderStatus)}</div>;
  const on = statuses.filter((field) => field.value.on === true);
  const off = statuses.filter((field) => field.value.on !== true);
  return (
    <div className="flex flex-col gap-2">
      <div className={row}>
        {on.map(renderStatus)}
        {on.length === 0 && <span className="text-wiki-muted text-[13.5px]">{t.none}</span>}
        {canEdit && off.length > 0 && (
          <button
            type="button"
            aria-expanded={picking}
            onClick={() => setPicking(!picking)}
            className="border-wiki-glass-line-strong text-wiki-muted hover:text-wiki-text hover:border-wiki-focus inline-flex h-7 items-center gap-1.5 rounded-full border border-dashed px-2.5 text-xs font-bold pointer-coarse:h-11 pointer-coarse:px-3.5"
          >
            <PlusIcon size={13} aria-hidden />
            {t.add}
          </button>
        )}
      </div>
      {canEdit && picking && off.length > 0 && (
        <div role="group" aria-label={t.pick} className={row}>
          {off.map(renderStatus)}
        </div>
      )}
    </div>
  );
}
