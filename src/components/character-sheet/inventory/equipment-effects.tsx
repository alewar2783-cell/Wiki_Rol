"use client";

import { LockSimpleIcon } from "@/components/icons/lock-simple";
import Link from "next/link";
import { es } from "@/i18n/es";
import { equipmentRows } from "@/lib/sheets/equipment";
import { openItemHref, type SheetItem } from "@/lib/sheets/inventory";
import type { ModuleContext } from "../sheet-module";

// Cada objeto equipado con lo que hace, en una línea corta. Para quien no ve los efectos (un
// compañero sin acceso) la lista no existe. Los renglones ocultos solo llegan al GM: se marcan con
// candado, porque él sabe que existen.

export function EquipmentEffects({
  items,
  context,
}: {
  items: SheetItem[];
  context: ModuleContext;
}) {
  const t = es.inventory;
  const { effects } = context;
  if (!effects) return null;
  const rows = equipmentRows(items, context.liveLines, context.targets, effects.recipe);
  if (rows.length === 0) return <p className="text-wiki-muted text-sm">{t.noEquipment}</p>;
  return (
    <ul className="divide-wiki-border divide-y text-sm">
      {rows.map((row) => (
        <li
          key={row.itemId}
          className="flex flex-col gap-0.5 py-1.5 pane-sm:flex-row pane-sm:gap-3"
        >
          <Link
            href={openItemHref(row.itemId)}
            scroll={false}
            className="text-wiki-link min-w-0 font-medium hover:underline pane-sm:w-2/5"
          >
            {row.name}
          </Link>
          <span className="text-wiki-muted min-w-0 flex-1">
            {row.effects.length === 0
              ? t.noEffects
              : row.effects.map((effect, index) => (
                  <span key={index} className="mr-2 inline-flex items-center gap-1">
                    {effect.hidden && <LockSimpleIcon size={11} aria-label={t.hiddenEffect} />}
                    {effect.text}
                  </span>
                ))}
          </span>
        </li>
      ))}
    </ul>
  );
}
