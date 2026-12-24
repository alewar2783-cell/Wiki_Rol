"use client";

import { SparkleIcon } from "@/components/icons/sparkle";
import Link from "next/link";
import { useState } from "react";
import { LinkedText } from "@/components/links/linked-text";
import { es } from "@/i18n/es";
import { useSheetLinks } from "../sheet-links";
import { equipmentRows, shortText } from "@/lib/sheets/equipment";
import { type SheetItem } from "@/lib/sheets/inventory";
import type { ModuleContext } from "../sheet-module";

// Cada objeto equipado con lo que hace: su descripción, corta y con «ver más». Para quien no ve los
// efectos (un compañero sin acceso) la lista no existe.

function Description({ text }: { text: string }) {
  const t = es.inventory;
  const [open, setOpen] = useState(false);
  if (!text) return <span className="text-wiki-muted">{t.noDescription}</span>;
  const short = shortText(text);
  return (
    <span className="text-wiki-soft min-w-0 flex-1">
      {open || !short.cut ? <LinkedText text={text} /> : short.text}
      {short.cut && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="text-wiki-link ml-1 hover:underline"
        >
          {open ? t.seeLess : t.seeMore}
        </button>
      )}
    </span>
  );
}

export function EquipmentEffects({
  items,
  context,
}: {
  items: SheetItem[];
  context: ModuleContext;
}) {
  const t = es.inventory;
  const { itemHref } = useSheetLinks();
  if (!context.effects) return null;
  const rows = equipmentRows(items, context.liveLines);
  if (rows.length === 0) return <p className="text-wiki-muted text-sm">{t.noEquipment}</p>;
  return (
    <ul className="divide-wiki-line divide-y text-xs">
      {rows.map((row) => (
        <li
          key={row.itemId}
          className="hover:bg-wiki-hover flex flex-col gap-0.5 py-1 pane-sm:flex-row pane-sm:gap-4"
        >
          <span className="flex min-w-0 items-center gap-1 pane-sm:w-2/5">
            <Link
              href={itemHref(row.itemId)}
              scroll={false}
              className="text-wiki-text min-w-0 font-bold hover:underline"
            >
              {row.name}
            </Link>
            {row.hasBonus && (
              <SparkleIcon size={13} role="img" aria-label={es.effects.editor.itemMark} />
            )}
          </span>
          <Description text={row.description} />
        </li>
      ))}
    </ul>
  );
}
