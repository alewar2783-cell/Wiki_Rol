"use client";

import { Download, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { es } from "@/i18n/es";
import { parseCsv } from "@/lib/collections/csv/csv";
import { entriesToCsv } from "@/lib/collections/csv/export";
import { chunk, csvFileName, MAX_CSV_BYTES, MAX_CSV_ROWS } from "@/lib/collections/csv/files";
import { type ImportPlan, planImport } from "@/lib/collections/csv/plan";
import type { Column, Entry } from "@/lib/collections/table";
import { applyCsvBatch, getCsvImportContext } from "@/server/actions/collection-csv";

const t = es.csv;
const buttonClass =
  "border-wiki-border rounded-wiki flex items-center gap-1 border px-2 py-1 text-xs hover:text-wiki-accent";
const primaryClass =
  "border-wiki-border rounded-wiki bg-wiki-accent px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50";
const secondaryClass = "border-wiki-border rounded-wiki border px-3 py-1.5 text-sm";

type Result = { created: number; updated: number; failed: { line: number; reason: string }[] };
type View =
  | { kind: "idle" }
  | { kind: "reading" }
  | { kind: "preview"; plan: ImportPlan; problems: { line: number; text: string }[] }
  | { kind: "running"; done: number; total: number }
  | { kind: "done"; result: Result; cancelled: boolean };

export function downloadCsv(name: string, csv: string) {
  // El BOM hace que Excel lea bien los acentos.
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// Exportar e importar una colección como CSV (F12b). Solo el GM; la vista previa se calcula acá, en el navegador.
export function CsvImport({
  worldSlug,
  collectionId,
  collectionTitle,
  columns,
  entries,
}: {
  worldSlug: string;
  collectionId: string;
  collectionTitle: string;
  columns: Column[];
  entries: Entry[];
}) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>({ kind: "idle" });
  const [message, setMessage] = useState<string | null>(null);
  const cancelled = useRef(false);
  const mounted = useRef(true);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      cancelled.current = true;
    };
  }, []);

  const reset = () => {
    setView({ kind: "idle" });
    setMessage(null);
    if (input.current) input.current.value = "";
  };

  const exportCsv = () =>
    downloadCsv(csvFileName(collectionTitle, new Date()), entriesToCsv(columns, entries));

  async function choose(file: File | undefined) {
    setMessage(null);
    setView({ kind: "idle" });
    if (!file) return;
    if (file.size > MAX_CSV_BYTES) return setMessage(t.errors.tooBig);
    setView({ kind: "reading" });
    try {
      const { rows } = parseCsv(await file.text());
      if (rows.length === 0) {
        setView({ kind: "idle" });
        return setMessage(t.errors.empty);
      }
      if (rows.length - 1 > MAX_CSV_ROWS) {
        setView({ kind: "idle" });
        return setMessage(t.errors.tooManyRows(MAX_CSV_ROWS));
      }
      if (!(rows[0] ?? []).some((cell) => cell.trim().toLowerCase() === "nombre")) {
        setView({ kind: "idle" });
        return setMessage(t.errors.noName);
      }
      const context = await getCsvImportContext(worldSlug, collectionId);
      if (!context) {
        setView({ kind: "idle" });
        return setMessage(t.errors.generic);
      }
      const plan = planImport(context, rows);
      const problems = [
        ...plan.skipped.map((s) => ({ line: s.line, text: s.reason })),
        ...[...plan.create, ...plan.update].flatMap((row) =>
          row.problems.map((text) => ({ line: row.line, text })),
        ),
      ].sort((a, b) => a.line - b.line);
      setView({ kind: "preview", plan, problems });
    } catch (error) {
      console.error(error);
      setView({ kind: "idle" });
      setMessage(t.errors.generic);
    }
  }

  async function apply(plan: ImportPlan) {
    cancelled.current = false;
    const batches = chunk([...plan.create, ...plan.update].sort((a, b) => a.line - b.line));
    const total: Result = { created: 0, updated: 0, failed: [] };
    setMessage(null);
    setView({ kind: "running", done: 0, total: batches.length });
    let userCancelled = false;
    for (let i = 0; i < batches.length; i++) {
      if (cancelled.current) {
        userCancelled = true;
        break;
      }
      let result: Result | null = null;
      try {
        result = await applyCsvBatch(worldSlug, collectionId, batches[i]!);
      } catch (error) {
        console.error(error);
      }
      if (!mounted.current) return;
      if (!result) {
        setMessage(t.errors.generic);
        break;
      }
      total.created += result.created;
      total.updated += result.updated;
      total.failed.push(...result.failed);
      setView({ kind: "running", done: i + 1, total: batches.length });
    }
    setView({ kind: "done", result: total, cancelled: userCancelled });
  }

  const running = view.kind === "running";
  const percent =
    view.kind === "running" && view.total > 0 ? Math.round((view.done / view.total) * 100) : 0;

  return (
    <>
      <button type="button" onClick={exportCsv} className={buttonClass}>
        <Download size={12} /> {t.export}
      </button>
      <button
        type="button"
        onClick={() => {
          reset();
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        className={buttonClass}
      >
        <Upload size={12} /> {t.import}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={t.dialogTitle}
          className="border-wiki-border bg-wiki-panel rounded-wiki fixed top-24 left-1/2 z-40 flex max-h-[70vh] w-[min(36rem,92vw)] -translate-x-1/2 flex-col gap-3 overflow-y-auto border p-4 text-sm shadow-lg"
        >
          <h2 className="font-bold">{t.dialogTitle}</h2>
          <p className="text-wiki-muted text-xs">{t.help}</p>

          {!running && (
            <label className="flex flex-col gap-1">
              <span className="text-xs font-bold">{t.chooseFile}</span>
              <input
                ref={input}
                type="file"
                accept=".csv,text/csv"
                onChange={(event) => void choose(event.target.files?.[0])}
              />
            </label>
          )}
          {view.kind === "reading" && <p className="text-wiki-muted text-xs">{t.reading}</p>}

          {view.kind === "preview" && (
            <div className="flex flex-col gap-2">
              <p className="font-bold" role="status">
                {t.preview.summary(
                  view.plan.create.length,
                  view.plan.update.length,
                  view.plan.skipped.length,
                )}
              </p>
              {view.plan.ignoredColumns.length > 0 && (
                <p className="text-wiki-muted text-xs">
                  {t.preview.ignored(view.plan.ignoredColumns.join(", "))}
                </p>
              )}
              {view.problems.length > 0 && (
                <div>
                  <p className="text-xs font-bold">{t.preview.problemsTitle}</p>
                  <ul className="text-wiki-danger max-h-40 list-disc overflow-y-auto pl-5 text-xs">
                    {view.problems.map((p, i) => (
                      <li key={i}>{t.preview.line(p.line, p.text)}</li>
                    ))}
                  </ul>
                </div>
              )}
              {view.plan.create.length + view.plan.update.length === 0 && (
                <p className="text-wiki-muted text-xs">{t.preview.nothing}</p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={view.plan.create.length + view.plan.update.length === 0}
                  onClick={() => void apply(view.plan)}
                  className={primaryClass}
                >
                  {t.applyButton}
                </button>
                <button type="button" onClick={reset} className={secondaryClass}>
                  {t.cancel}
                </button>
              </div>
            </div>
          )}

          {view.kind === "running" && (
            <div className="flex flex-col gap-2">
              <div
                role="progressbar"
                aria-label={t.progressLabel}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                className="bg-wiki-border h-2 w-full overflow-hidden rounded"
              >
                <div className="bg-wiki-accent h-full" style={{ width: `${percent}%` }} />
              </div>
              <p className="text-wiki-muted text-xs">{t.batchProgress(view.done, view.total)}</p>
              <button
                type="button"
                onClick={() => (cancelled.current = true)}
                className={`${secondaryClass} self-start`}
              >
                {t.cancel}
              </button>
            </div>
          )}

          {view.kind === "done" && (
            <div className="flex flex-col gap-2" role="status" aria-live="polite">
              {view.cancelled && <p className="text-xs">{t.cancelled}</p>}
              <p className="font-bold">
                {t.summary(view.result.created, view.result.updated, view.result.failed.length)}
              </p>
              {view.result.failed.length > 0 && (
                <div>
                  <p className="text-xs font-bold">{t.failedTitle}</p>
                  <ul className="text-wiki-danger max-h-40 list-disc overflow-y-auto pl-5 text-xs">
                    {view.result.failed.map((f, i) => (
                      <li key={i}>{t.preview.line(f.line, f.reason)}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {message && (
            <p role="alert" className="text-wiki-danger text-xs">
              {message}
            </p>
          )}
          <button
            type="button"
            onClick={() => {
              cancelled.current = true;
              setOpen(false);
            }}
            className={`${secondaryClass} self-end`}
          >
            {t.close}
          </button>
        </div>
      )}
    </>
  );
}
