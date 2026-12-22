"use client";

import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import {
  applyTemplate,
  previewTemplateApply,
  type TemplateApplyPreview,
} from "@/server/actions/sheet-templates";
import type { WorldSheetItem } from "@/server/queries/sheets";
import { liveNames } from "./template-use";

/** Aplicar un molde: se eligen las fichas, se mira qué le pasaría a cada una, y se confirma. */
export function ApplyTemplateDialog({
  worldSlug,
  templateId,
  templateName,
  sheets,
  livePlaythroughs,
  bare = false,
  onApplied,
  onClose,
}: {
  worldSlug: string;
  templateId: string;
  templateName: string;
  sheets: WorldSheetItem[];
  /** Las partidas con una sesión abierta: ahí el cambio se ve en el momento. */
  livePlaythroughs: string[];
  /** Adentro del cartel de guardar: sin marco ni título, y con todas marcadas (la plantilla recién cambió). */
  bare?: boolean;
  onApplied?: () => void;
  onClose: () => void;
}) {
  const t = es.sheets.templates;
  // Solo lo que la persona tocó: lo demás sale de la lista, que recién guardada la plantilla puede refrescarse después
  const [touched, setTouched] = useState<ReadonlyMap<string, boolean>>(new Map());
  const selected = new Set(
    sheets
      .filter((sheet) => touched.get(sheet.sheetId) ?? (bare || sheet.outdated))
      .map((sheet) => sheet.sheetId),
  );
  const [lastPreview, setPreview] = useState<TemplateApplyPreview[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();
  // Nunca se aplica a una ficha que no se miró: si la selección cambió (también por un refresco), hay que volver a mirar
  const preview =
    lastPreview?.length === selected.size && lastPreview.every((row) => selected.has(row.sheetId))
      ? lastPreview
      : null;
  const nameOf = (sheetId: string) =>
    sheets.find((sheet) => sheet.sheetId === sheetId)?.characterName ?? "";

  const live = liveNames(
    sheets.filter((sheet) => selected.has(sheet.sheetId)),
    livePlaythroughs,
  );

  const toggle = (sheetId: string, on: boolean) => {
    setTouched(new Map(touched).set(sheetId, on));
    setPreview(null);
    setDone(false);
  };

  const showPreview = () =>
    startTransition(async () => {
      setError(null);
      const outcome = await previewTemplateApply({
        worldSlug,
        templateId,
        sheetIds: [...selected],
      });
      if (outcome.ok) setPreview(outcome.preview);
      else setError(outcome.error);
    });

  const apply = () =>
    startTransition(async () => {
      setError(null);
      const outcome = await applyTemplate({ worldSlug, templateId, sheetIds: [...selected] });
      if (outcome.ok) {
        setPreview(null);
        setDone(true);
        onApplied?.();
      } else setError(outcome.error);
    });

  return (
    <div
      role="group"
      aria-label={t.applyTitle(templateName)}
      className={`flex flex-col gap-2 text-sm ${bare ? "" : "border-wiki-border rounded-wiki border p-3"}`}
    >
      {!bare && <h3 className="font-semibold">{t.applyTitle(templateName)}</h3>}
      {sheets.length === 0 && <p className="text-wiki-muted">{t.noSheets}</p>}
      <ul className="flex flex-col gap-1">
        {sheets.map((sheet) => (
          <li key={sheet.sheetId}>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={selected.has(sheet.sheetId)}
                onChange={(event) => toggle(sheet.sheetId, event.target.checked)}
              />
              {sheet.characterName} · {sheet.playthroughName}
              {sheet.outdated && <span className="text-wiki-warning text-xs">{t.outdated}</span>}
            </label>
          </li>
        ))}
      </ul>

      {preview && (
        <ul aria-label={t.previewTitle} className="flex flex-col gap-2">
          {preview.map((row) => {
            const groups = [
              [t.added, row.added],
              [t.updated, row.updated],
              [t.archived, row.archived],
              [t.restored, row.restored],
              [t.conflicts, row.conflicts],
            ] as const;
            const anything = groups.some(([, items]) => items.length > 0);
            return (
              <li key={row.sheetId} className="border-wiki-border border-t pt-1">
                <p className="font-semibold">{nameOf(row.sheetId)}</p>
                {!anything && <p className="text-wiki-muted">{t.noChanges}</p>}
                {groups.map(([label, items]) =>
                  items.length > 0 ? (
                    <p key={label}>
                      {label}: {items.join(", ")}
                    </p>
                  ) : null,
                )}
              </li>
            );
          })}
        </ul>
      )}

      {live.length > 0 && !done && (
        <p className="text-wiki-warning text-[12.5px]">{t.liveSession(live.join(", "))}</p>
      )}
      {error && (
        <p role="alert" className="text-wiki-danger">
          {error}
        </p>
      )}
      {done && <p role="status">{t.applied}</p>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          disabled={pending || selected.size === 0}
          onClick={showPreview}
          className="btn"
        >
          {t.seePreview}
        </button>
        {preview && (
          <button
            type="button"
            disabled={pending || selected.size === 0}
            onClick={apply}
            className="btn btn-primary"
          >
            {t.applyTo(selected.size)}
          </button>
        )}
        <button type="button" onClick={onClose} className="btn btn-quiet order-first">
          {t.closeEditor}
        </button>
      </div>
    </div>
  );
}
