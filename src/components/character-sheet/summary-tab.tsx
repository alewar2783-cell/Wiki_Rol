"use client";

import { BackpackIcon } from "@/components/icons/backpack";
import { BookOpenTextIcon } from "@/components/icons/book-open-text";
import { ChartBarIcon } from "@/components/icons/chart-bar";
import { IdentificationCardIcon } from "@/components/icons/identification-card";
import { ListBulletsIcon } from "@/components/icons/list-bullets";
import { NotePencilIcon } from "@/components/icons/note-pencil";
import { ShieldCheckIcon } from "@/components/icons/shield-check";
import { SparkleIcon } from "@/components/icons/sparkle";
import { UsersThreeIcon } from "@/components/icons/users-three";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { es } from "@/i18n/es";
import type { IconComponent } from "@/components/icons/icon";
import { equipmentRows, shortText } from "@/lib/sheets/equipment";
import { openItemHref, type SheetItem } from "@/lib/sheets/inventory";
import type { NoteAbility } from "@/lib/sheets/note-abilities";
import type { SheetTabKey } from "@/lib/sheets/tabs";
import { FoldSection, Segmented } from "./fold-section";
import type { GalleryImage } from "./info-tab";
import type { ModuleContext } from "./sheet-module";
import { showSheetTab } from "./sheet-tabs";
import { useSheetLayout } from "./use-sheet-layout";

/** Cuántas filas de lo equipado se ven antes de «Ver los N». */
const QUICK_GEAR = 4;

// El Resumen, como en el diseño aprobado: las secciones como tarjetas con la primera imagen de su
// página (sin imagen, un degradado del tema con el ícono grande), lo equipado con lo que hace y notas rápidas de las
// habilidades. Es la primera pestaña.

const SECTION_ICONS: Partial<Record<SheetTabKey, IconComponent>> = {
  trasfondo: IdentificationCardIcon,
  stats: ChartBarIcon,
  habilidades: SparkleIcon,
  inventario: BackpackIcon,
  minifichas: UsersThreeIcon,
  diario: BookOpenTextIcon,
  notas: NotePencilIcon,
};

// Cada sección con su tinte, siempre de los colores del tema
const SECTION_TINT: Partial<Record<SheetTabKey, string>> = {
  trasfondo: "var(--wiki-link)",
  stats: "var(--wiki-accent)",
  habilidades: "var(--vis-private)",
  inventario: "var(--wiki-success)",
  diario: "var(--wiki-warning)",
  notas: "var(--wiki-danger)",
};

export type SummarySection = { tab: SheetTabKey; label: string; note: string };

function SectionCard({
  icon: Icon,
  label,
  note,
  tint,
  compact,
  image,
}: {
  icon: IconComponent;
  label: string;
  note: string;
  tint: string;
  compact: boolean;
  /** La primera imagen de la página de la sección; sin ella, un degradado con el ícono. */
  image: GalleryImage | undefined;
}) {
  return (
    <>
      {!compact && image && (
        <span aria-hidden className="bg-wiki-selected relative block aspect-video overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element -- imágenes del almacenamiento, con tamaño libre */}
          <img
            src={image.thumbUrl || image.url}
            alt=""
            loading="lazy"
            className="absolute inset-0 size-full object-cover object-[center_20%]"
          />
        </span>
      )}
      {!compact && !image && (
        <span
          aria-hidden
          className="grid aspect-video place-items-center"
          style={{
            background: `radial-gradient(circle at 50% 55%, color-mix(in srgb, ${tint} 30%, transparent), transparent 65%), linear-gradient(135deg, var(--wiki-selected), var(--wiki-canvas))`,
          }}
        >
          <Icon size={52} style={{ color: tint }} className="opacity-70" />
        </span>
      )}
      <span className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 px-3 py-2.5 leading-tight font-semibold">
        <Icon size={18} aria-hidden className="text-wiki-muted" />
        <span className="truncate text-sm pane-md:text-[15px]">{label}</span>
        <small className="text-wiki-muted col-start-2 mt-0.5 hidden text-xs font-normal pane-md:block">
          {note}
        </small>
      </span>
    </>
  );
}

export function SheetSummary({
  sheetId,
  sections,
  images,
  equipped,
  context,
  slotLabels,
  noteAbilities,
}: {
  sheetId: string;
  sections: SummarySection[];
  /** La imagen de cada sección, si su página tiene alguna. */
  images: Partial<Record<SheetTabKey, GalleryImage>>;
  equipped: SheetItem[];
  context: ModuleContext;
  /** El nombre de cada espacio, por clave. */
  slotLabels: Record<string, string>;
  /** Las habilidades que llegaron como notas: su primer renglón va en las notas rápidas. */
  noteAbilities: NoteAbility[];
}) {
  const t = es.sheets.summary;
  const layout = useSheetLayout(sheetId);
  const compact = layout.compact("summary");
  const [allGear, setAllGear] = useState(false);
  const card = `bg-wiki-canvas wiki-shadow flex flex-col overflow-hidden rounded-[var(--wiki-radius-panel)] text-left transition-transform hover:-translate-y-0.5`;
  const cards: ReactNode[] = sections.map(({ tab, label, note }) => (
    <button key={tab} type="button" onClick={() => showSheetTab(sheetId, tab)} className={card}>
      <SectionCard
        icon={SECTION_ICONS[tab] ?? NotePencilIcon}
        label={label}
        note={note}
        tint={SECTION_TINT[tab] ?? "var(--wiki-link)"}
        compact={compact}
        image={images[tab]}
      />
    </button>
  ));
  const allRows = context.effects ? equipmentRows(equipped, context.liveLines) : [];
  const rows = allGear ? allRows : allRows.slice(0, QUICK_GEAR);
  const quick = noteAbilities.filter((ability) => ability.lines.length > 0).slice(0, 12);
  return (
    <div className="flex flex-col gap-[26px]">
      <FoldSection
        sheetId={sheetId}
        foldKey="summary:sections"
        title={t.sections}
        actions={
          <Segmented
            small
            label={t.view}
            value={compact ? "compact" : "image"}
            options={[
              { value: "image", label: t.withImage },
              { value: "compact", label: t.compact },
            ]}
            onChange={(value) => {
              if ((value === "compact") !== compact) layout.toggleCompact("summary");
            }}
          />
        }
      >
        <div
          className={`grid grid-cols-2 pane-lg:grid-cols-3 ${compact ? "gap-2" : "gap-2.5 pane-md:gap-3.5"}`}
        >
          {cards}
        </div>
      </FoldSection>
      {context.effects && (
        <FoldSection
          sheetId={sheetId}
          foldKey="summary:equipment"
          title={t.quickGear}
          icon={<ShieldCheckIcon size={20} aria-hidden />}
          count={allRows.length > 0 ? t.equippedCount(allRows.length) : undefined}
          actions={
            <button
              type="button"
              onClick={() => showSheetTab(sheetId, "inventario")}
              className="bg-wiki-panel hover:bg-wiki-hover rounded-wiki h-7 px-2.5 text-xs font-semibold"
            >
              {t.openInInventory}
            </button>
          }
        >
          <div className="bg-wiki-canvas wiki-shadow overflow-auto rounded-[var(--wiki-radius-panel)]">
            {rows.length === 0 ? (
              <p className="text-wiki-muted px-3 py-2.5 text-sm">{es.inventory.noEquipment}</p>
            ) : (
              <table className="w-full border-collapse text-[12.5px]">
                <thead>
                  <tr className="text-wiki-muted border-wiki-hover border-b text-left text-[10.5px] tracking-[.08em] uppercase">
                    <th className="px-2.5 py-1 font-bold">{t.columns.item}</th>
                    <th className="px-2.5 py-1 font-bold">{t.columns.slot}</th>
                    <th className="px-2.5 py-1 font-bold">{t.columns.effect}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const item = equipped.find((one) => one.id === row.itemId);
                    return (
                      <tr
                        key={row.itemId}
                        className="border-wiki-hover hover:bg-wiki-hover border-b last:border-b-0"
                      >
                        <td className="px-2.5 py-[5px] font-semibold">
                          <Link
                            href={openItemHref(row.itemId)}
                            scroll={false}
                            className="hover:underline"
                          >
                            {row.name}
                          </Link>
                          {row.hasBonus && (
                            <SparkleIcon
                              size={13}
                              role="img"
                              aria-label={es.effects.editor.itemMark}
                              className="ml-1 inline align-[-2px]"
                            />
                          )}
                        </td>
                        <td className="text-wiki-muted px-2.5 py-[5px]">
                          {(item?.slotKey && slotLabels[item.slotKey]) || "—"}
                        </td>
                        <td className="text-wiki-success px-2.5 py-[5px]">
                          {row.description ? shortText(row.description, 90).text : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            {allRows.length > QUICK_GEAR && (
              <button
                type="button"
                onClick={() => setAllGear(!allGear)}
                className="text-wiki-link px-2.5 py-1.5 text-xs font-semibold hover:underline"
              >
                {allGear ? t.fewerGear : t.allGear(allRows.length)}
              </button>
            )}
          </div>
        </FoldSection>
      )}
      {quick.length > 0 && (
        <FoldSection
          sheetId={sheetId}
          foldKey="summary:notes"
          title={t.quickNotes}
          icon={<ListBulletsIcon size={20} aria-hidden />}
        >
          <ul className="bg-wiki-canvas grid gap-x-5 gap-y-1.5 rounded-[var(--wiki-radius-panel)] px-4 py-3.5 pane-md:grid-cols-2">
            {quick.map((ability) => (
              <li key={ability.id} className="text-wiki-text flex gap-2 text-[13.5px] opacity-90">
                <SparkleIcon size={15} aria-hidden className="text-wiki-muted mt-0.5 shrink-0" />
                <span>
                  <b className="font-semibold">{ability.name}:</b>{" "}
                  {shortText(ability.lines[0] ?? "", 70).text}
                </span>
              </li>
            ))}
          </ul>
        </FoldSection>
      )}
    </div>
  );
}
