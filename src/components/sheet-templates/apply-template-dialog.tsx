"use client";

import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import {
  applyTemplate,
  previewTemplateApply,
  type TemplateApplyPreview,
} from "@/server/actions/sheet-templates";
import type { WorldSheetItem } from "@/server/queries/sheets";

/** Aplicar un molde: se eligen las fichas, se mira qué le pasaría a cada una, y se confirma. */
export function ApplyTemplateDialog({
  worldSlug,
  templateId,
  templateName,
  sheets,
  onClose,
}: {
  worldSlug: string;
  templateId: string;
  templateName: string;
  sheets: WorldSheetItem[];
  onClose: () => void;
}) {
  const t = es.sheets.templates;
  const [selected, setSelected] = useState(
    () => new Set(sheets.filter((sheet) => sheet.outdated).map((sheet) => sheet.sheetId)),
  );
  const [preview, setPreview] = useState<TemplateApplyPreview[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();
  const nameOf = (sheetId: string) =>
    sheets.find((sheet) => sheet.sheetId === sheetId)?.characterName ?? "";

  const toggle = (sheetId: string, on: boolean) => {
    const next = new Set(selected);
    if (on) next.add(sheetId);
    else next.delete(sheetId);
    setSelected(next);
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
      } else setError(outcome.error);
    });

  return (
    <div
      role="group"
      aria-label={t.applyTitle(templateName)}
      className="border-wiki-border rounded-wiki flex flex-col gap-2 border p-3 text-sm"
    >
      <h3 className="font-semibold">{t.applyTitle(templateName)}</h3>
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

      {error && (
        <p role="alert" className="text-wiki-danger">
          {error}
        </p>
      )}
      {done && <p role="status">{t.applied}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={pending || selected.size === 0}
          onClick={showPreview}
          className="text-wiki-link hover:underline disabled:opacity-40"
        >
          {t.seePreview}
        </button>
        {preview && (
          <button
            type="button"
            disabled={pending || selected.size === 0}
            onClick={apply}
            className="bg-wiki-accent text-wiki-bg rounded-wiki px-3 py-1 font-semibold disabled:opacity-60"
          >
            {t.applyTo(selected.size)}
          </button>
        )}
        <button type="button" onClick={onClose} className="text-wiki-muted hover:underline">
          {t.closeEditor}
        </button>
      </div>
    </div>
  );
}
