"use client";

import { type ReactNode, useState } from "react";
import { ListBulletsIcon } from "@/components/icons/list-bullets";
import { SparkleIcon } from "@/components/icons/sparkle";
import { StarFillIcon } from "@/components/icons/star-fill";
import { es } from "@/i18n/es";
import type { AbilitySummary, SheetAbility } from "@/lib/sheets/abilities";
import { shortText } from "@/lib/sheets/equipment";
import type { NoteAbility } from "@/lib/sheets/note-abilities";
import { FoldCard } from "./fold-card";
import { useSheetLayout } from "./use-sheet-layout";

export type QuickNote = { id: string; name: string; text: string; starred: boolean };

const FIRST = 12;

const firstLine = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line !== "") ?? "";

/** Un renglón por habilidad: las favoritas primero, y las que no dicen nada no van. */
export function quickNotes(
  abilities: readonly (AbilitySummary | SheetAbility)[],
  notes: readonly NoteAbility[],
): QuickNote[] {
  const own = abilities.map((one) => ({
    id: one.id,
    name: one.name,
    text: firstLine(one.description),
    starred: "starred" in one && one.starred,
  }));
  const loose = notes.map((one) => ({
    id: one.id,
    name: one.name,
    text: firstLine(one.lines.join("\n")),
    starred: false,
  }));
  const all = [...own, ...loose].filter((one) => one.text !== "");
  return [...all.filter((one) => one.starred), ...all.filter((one) => !one.starred)];
}

/** «Notas rápidas de habilidades»: para leer de un vistazo qué hace cada una (Resumen y Habilidades). */
export function QuickNotesCard({
  sheetId,
  foldKey,
  notes,
  startShut = false,
  actions,
}: {
  sheetId: string;
  foldKey: string;
  notes: QuickNote[];
  /** Arranca plegada (en Habilidades, donde abajo está el detalle). */
  startShut?: boolean;
  actions?: ReactNode;
}) {
  const t = es.sheets.summary;
  const layout = useSheetLayout(sheetId);
  const [all, setAll] = useState(false);
  if (notes.length === 0) return null;
  return (
    <FoldCard
      title={t.quickNotes}
      icon={<ListBulletsIcon size={16} aria-hidden />}
      count={notes.length}
      // Se guarda lo que el jugador cambió, que es lo contrario de cómo arranca
      folded={layout.folded(foldKey) !== startShut}
      onToggle={() => layout.toggleFold(foldKey)}
      actions={actions}
    >
      <ul className="grid gap-x-5 gap-y-1 pane-md:grid-cols-2">
        {(all ? notes : notes.slice(0, FIRST)).map((note) => {
          const Icon = note.starred ? StarFillIcon : SparkleIcon;
          return (
            <li key={note.id} className="text-wiki-soft flex gap-2 text-[13.5px]">
              <Icon
                size={15}
                aria-hidden
                className={`mt-0.5 shrink-0 ${note.starred ? "text-wiki-accent" : "text-wiki-muted"}`}
              />
              <span className="min-w-0 break-words">
                <b className="text-wiki-text font-bold">{note.name}:</b>{" "}
                {shortText(note.text, 90).text}
              </span>
            </li>
          );
        })}
      </ul>
      {notes.length > FIRST && (
        <button
          type="button"
          onClick={() => setAll(!all)}
          className="text-wiki-soft hover:text-wiki-text self-start text-xs font-semibold hover:underline pointer-coarse:min-h-11"
        >
          {all ? t.fewerGear : t.allGear(notes.length)}
        </button>
      )}
    </FoldCard>
  );
}
