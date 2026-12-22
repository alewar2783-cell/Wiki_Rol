"use client";

import { useEffect, useRef, useState } from "react";
import { DownloadSimpleIcon } from "@/components/icons/download-simple";
import { InfoIcon } from "@/components/icons/info";
import { es } from "@/i18n/es";
import { buildWorldZip, type ExportProgress } from "@/lib/export/build-zip";
import { formatBytes } from "@/lib/export/format";
import { exportWorldPlan } from "@/server/actions/export-world";
import { settingsRow } from "./parts";

const BIG_BYTES = 1.5 * 1024 ** 3;

type View =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "ready"; bytes: number }
  | { kind: "running"; progress: ExportProgress | null }
  | { kind: "done"; fileName: string; size: number; missing: number };

const buttonClass = "btn btn-sm btn-primary";
const secondaryClass = "btn btn-sm";

// Respaldo (F12a): el GM baja un ZIP del mundo, armado en su navegador.
export function ExportWorldSection({ worldSlug }: { worldSlug: string }) {
  const [view, setView] = useState<View>({ kind: "idle" });
  const [message, setMessage] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);

  // Si el componente se desmonta a mitad de la exportación, se corta.
  useEffect(() => () => controller.current?.abort(), []);

  async function prepare() {
    setMessage(null);
    setView({ kind: "loading" });
    try {
      const plan = await exportWorldPlan(worldSlug);
      if (!plan) {
        setMessage(es.export.errors.plan);
        setView({ kind: "idle" });
        return;
      }
      setView({ kind: "ready", bytes: plan.totalFileBytes });
    } catch {
      setMessage(es.export.errors.plan);
      setView({ kind: "idle" });
    }
  }

  async function start() {
    const abort = new AbortController();
    controller.current = abort;
    setMessage(null);
    setView({ kind: "running", progress: null });
    try {
      const result = await buildWorldZip({
        worldSlug,
        signal: abort.signal,
        onProgress: (progress) => setView({ kind: "running", progress }),
      });
      const url = URL.createObjectURL(result.blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = result.fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setView({
        kind: "done",
        fileName: result.fileName,
        size: result.blob.size,
        missing: result.missing.length,
      });
    } catch (error) {
      if (abort.signal.aborted || (error as { name?: string })?.name === "AbortError") {
        setMessage(es.export.cancelled);
      } else {
        console.error(error);
        setMessage(es.export.errors.generic);
      }
      setView({ kind: "idle" });
    } finally {
      controller.current = null;
    }
  }

  const progress = view.kind === "running" ? view.progress : null;
  const percent =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.done / progress.total) * 100))
      : 0;

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className={`${settingsRow} flex items-center gap-3 px-3.5 py-3`}>
        <InfoIcon size={18} className="text-wiki-muted shrink-0" />
        <span className="min-w-0">{es.export.hint}</span>
      </p>

      {(view.kind === "idle" || view.kind === "loading" || view.kind === "done") && (
        <button
          type="button"
          onClick={prepare}
          disabled={view.kind === "loading"}
          className={`${buttonClass} self-start`}
        >
          <DownloadSimpleIcon size={15} />
          {view.kind === "loading" ? es.export.preparing : es.export.button}
        </button>
      )}

      {view.kind === "ready" && (
        <div className="flex flex-col gap-2">
          <p>{es.export.estimate(formatBytes(view.bytes))}</p>
          {view.bytes > BIG_BYTES && (
            <p role="alert" className="text-wiki-danger text-xs">
              {es.export.bigWarning}
            </p>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={start} className={buttonClass}>
              {es.export.start}
            </button>
            <button
              type="button"
              onClick={() => setView({ kind: "idle" })}
              className={secondaryClass}
            >
              {es.export.cancel}
            </button>
          </div>
        </div>
      )}

      {view.kind === "running" && (
        <div className="flex flex-col gap-2">
          <div
            role="progressbar"
            aria-label={es.export.progressLabel}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="bg-wiki-border h-2 w-full overflow-hidden rounded"
          >
            <div className="bg-wiki-accent h-full" style={{ width: `${percent}%` }} />
          </div>
          <p className="text-wiki-muted text-xs" aria-live="polite">
            {progress
              ? es.export.stageProgress(
                  es.export.stage[progress.stage],
                  progress.done,
                  progress.total,
                )
              : es.export.preparing}
          </p>
          <button
            type="button"
            onClick={() => controller.current?.abort()}
            className={`${secondaryClass} self-start`}
          >
            {es.export.cancel}
          </button>
        </div>
      )}

      {view.kind === "done" && (
        <div className="flex flex-col gap-1" role="status">
          <p>{es.export.done(view.fileName, formatBytes(view.size))}</p>
          {view.missing > 0 && (
            <p className="text-wiki-danger text-xs">
              {es.export.missingFiles(view.missing)}. {es.export.missingNote}
            </p>
          )}
        </div>
      )}

      {message && (
        <p role="alert" className="text-wiki-danger text-xs">
          {message}
        </p>
      )}
    </div>
  );
}
