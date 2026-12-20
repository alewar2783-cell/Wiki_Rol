"use client";

import { BookOpenTextIcon } from "@/components/icons/book-open-text";
import { ChartBarHorizontalIcon } from "@/components/icons/chart-bar-horizontal";
import { IdentificationCardIcon } from "@/components/icons/identification-card";
import { NoteIcon } from "@/components/icons/note";
import { PackageIcon } from "@/components/icons/package";
import { SwordIcon } from "@/components/icons/sword";
import { SparkleIcon } from "@/components/icons/sparkle";
import Link from "next/link";
import { es } from "@/i18n/es";
import type { IconComponent } from "@/components/icons/icon";
import type { SheetItem } from "@/lib/sheets/inventory";
import type { SheetTabKey } from "@/lib/sheets/tabs";
import { EquipmentEffects } from "./inventory/equipment-effects";
import type { ModuleContext } from "./sheet-module";
import { showSheetTab } from "./sheet-tabs";

// El Resumen: por dónde seguir (una tarjeta por sección, con lo que tiene adentro) y lo equipado con
// su descripción. Es la primera pestaña, como en el diseño aprobado.

const SECTION_ICONS: Partial<Record<SheetTabKey, IconComponent>> = {
  trasfondo: IdentificationCardIcon,
  stats: ChartBarHorizontalIcon,
  habilidades: SparkleIcon,
  inventario: PackageIcon,
  notas: NoteIcon,
};

export type SummarySection = { tab: SheetTabKey; label: string; note: string };

export function SheetSummary({
  sheetId,
  sections,
  journalHref,
  equipped,
  context,
}: {
  sheetId: string;
  sections: SummarySection[];
  journalHref: string | null;
  equipped: SheetItem[];
  context: ModuleContext;
}) {
  const card =
    "border-wiki-border bg-wiki-canvas hover:border-wiki-accent rounded-wiki flex flex-col gap-1 border p-4 text-left shadow-sm transition-colors";
  const title = (icon: IconComponent, text: string) => {
    const Icon = icon;
    return (
      <span className="flex items-center gap-2">
        <Icon size={20} aria-hidden className="text-wiki-accent shrink-0" />
        <span className="font-display text-wiki-title min-w-0 text-sm font-semibold break-words">
          {text}
        </span>
      </span>
    );
  };
  return (
    <div className="flex flex-col gap-6">
      <section aria-label={es.sheets.summary.sections} className="flex flex-col gap-3">
        <h2 className="font-display text-wiki-title text-2xl font-semibold">
          {es.sheets.summary.sections}
        </h2>
        <div className="grid grid-cols-1 gap-3 pane-sm:grid-cols-2 pane-lg:grid-cols-3">
          {sections.map(({ tab, label, note }) => (
            <button
              key={tab}
              type="button"
              onClick={() => showSheetTab(sheetId, tab)}
              className={card}
            >
              {title(SECTION_ICONS[tab] ?? NoteIcon, label)}
              <span className="text-wiki-muted text-sm">{note}</span>
            </button>
          ))}
          {journalHref && (
            <Link href={journalHref} className={card}>
              {title(BookOpenTextIcon, es.sheets.tabs.journal)}
              <span className="text-wiki-muted text-sm">{es.sheets.summary.journalNote}</span>
            </Link>
          )}
        </div>
      </section>
      {context.effects && (
        <section aria-label={es.inventory.equipmentEffects} className="flex flex-col gap-3">
          <h2 className="font-display text-wiki-title flex items-center gap-2 text-2xl font-semibold">
            <SwordIcon size={22} aria-hidden className="text-wiki-accent" />
            {es.inventory.equipmentEffects}
          </h2>
          <div className="border-wiki-border bg-wiki-canvas rounded-wiki border px-4 py-2">
            <EquipmentEffects items={equipped} context={context} />
          </div>
        </section>
      )}
    </div>
  );
}
