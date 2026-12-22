"use client";

import { BackpackIcon } from "@/components/icons/backpack";
import { BookOpenTextIcon } from "@/components/icons/book-open-text";
import { ChartBarIcon } from "@/components/icons/chart-bar";
import { IdentificationCardIcon } from "@/components/icons/identification-card";
import { LightningIcon } from "@/components/icons/lightning";
import { ListBulletsIcon } from "@/components/icons/list-bullets";
import { NotePencilIcon } from "@/components/icons/note-pencil";
import { SquaresFourIcon } from "@/components/icons/squares-four";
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
import { FoldCard } from "./fold-card";
import { sheetCard } from "./look";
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

const cardLink =
  "text-wiki-link hover:bg-wiki-hover rounded-wiki h-7 px-2 text-xs font-bold pointer-coarse:h-11";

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
        <span
          aria-hidden
          className="bg-wiki-selected relative block aspect-video w-full overflow-hidden"
        >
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
          className="grid aspect-video w-full place-items-center"
          style={{
            background: `radial-gradient(circle at 50% 55%, color-mix(in srgb, ${tint} 30%, transparent), transparent 65%), var(--wiki-control)`,
          }}
        >
          <Icon size={52} style={{ color: tint }} className="opacity-70" />
        </span>
      )}
      <span
        className={`flex min-w-0 gap-2 px-3 ${compact ? "items-center py-2.5" : "items-start pt-2.5 pb-3"}`}
      >
        <Icon
          size={18}
          aria-hidden
          className={`text-wiki-muted shrink-0 ${compact ? "" : "mt-0.5"}`}
        />
        <span className="@container min-w-0 flex-1">
          <span
            // El tamaño lo da el ancho de la tarjeta: el nombre entra entero también con la ficha angosta
            className={`block leading-tight font-bold break-words ${compact ? "text-[clamp(11px,10cqi,15px)]" : "font-display text-[clamp(11px,9.5cqi,17px)]"}`}
          >
            {label}
          </span>
          <small className="text-wiki-muted mt-0.5 line-clamp-2 text-xs leading-snug font-normal">
            {note}
          </small>
        </span>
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
  const card = `${sheetCard} hover:border-wiki-glass-line-strong flex min-w-0 flex-col overflow-hidden text-left`;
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
    <div className="flex flex-col gap-[22px]">
      <FoldSection
        sheetId={sheetId}
        foldKey="summary:sections"
        title={t.sections}
        icon={<SquaresFourIcon size={20} aria-hidden />}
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
          className={`grid grid-cols-2 pane-lg:grid-cols-3 ${compact ? "gap-2" : "gap-2.5 pane-md:gap-3"}`}
        >
          {cards}
        </div>
      </FoldSection>
      {(context.effects || quick.length > 0) && (
        <div className="flex flex-col gap-2.5">
          {context.effects && (
            <FoldCard
              title={t.quickGear}
              icon={<LightningIcon size={16} aria-hidden />}
              count={allRows.length > 0 ? t.equippedCount(allRows.length) : undefined}
              folded={layout.folded("section:summary:equipment")}
              onToggle={() => layout.toggleFold("section:summary:equipment")}
              actions={
                <button
                  type="button"
                  aria-label={t.openInInventory}
                  onClick={() => showSheetTab(sheetId, "inventario")}
                  className={cardLink}
                >
                  {es.inventory.gearLink}
                </button>
              }
            >
              {rows.length === 0 ? (
                <p className="text-wiki-muted text-[13.5px]">{es.inventory.noEquipment}</p>
              ) : (
                <table className="w-full table-fixed border-collapse text-xs">
                  <thead className="sr-only">
                    <tr>
                      <th scope="col">{t.columns.item}</th>
                      <th scope="col">{t.columns.effect}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => {
                      const slot = equipped.find((one) => one.id === row.itemId)?.slotKey;
                      return (
                        <tr
                          key={row.itemId}
                          className="border-wiki-line hover:bg-wiki-hover border-t first:border-t-0"
                        >
                          <th
                            scope="row"
                            title={slot ? slotLabels[slot] : undefined}
                            className="w-[38%] truncate py-1 pr-2 text-left font-bold pointer-coarse:py-3"
                          >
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
                          </th>
                          <td className="text-wiki-soft truncate py-1 pl-2">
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
                  className="text-wiki-link self-start text-xs font-semibold hover:underline pointer-coarse:min-h-11"
                >
                  {allGear ? t.fewerGear : t.allGear(allRows.length)}
                </button>
              )}
            </FoldCard>
          )}
          {quick.length > 0 && (
            <FoldCard
              title={t.quickNotes}
              icon={<ListBulletsIcon size={16} aria-hidden />}
              count={quick.length}
              folded={layout.folded("section:summary:notes")}
              onToggle={() => layout.toggleFold("section:summary:notes")}
              actions={
                <button
                  type="button"
                  aria-label={t.openInAbilities}
                  onClick={() => showSheetTab(sheetId, "habilidades")}
                  className={cardLink}
                >
                  {es.sheets.tabs.names.habilidades}
                </button>
              }
            >
              <ul className="grid gap-x-5 gap-y-1 pane-md:grid-cols-2">
                {quick.map((ability) => (
                  <li key={ability.id} className="text-wiki-soft flex gap-2 text-[13.5px]">
                    <SparkleIcon
                      size={15}
                      aria-hidden
                      className="text-wiki-muted mt-0.5 shrink-0"
                    />
                    <span>
                      <b className="text-wiki-text font-bold">{ability.name}:</b>{" "}
                      {shortText(ability.lines[0] ?? "", 70).text}
                    </span>
                  </li>
                ))}
              </ul>
            </FoldCard>
          )}
        </div>
      )}
    </div>
  );
}
