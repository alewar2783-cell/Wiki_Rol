import Link from "next/link";
import type { ReactNode } from "react";
import { UploadSimpleIcon } from "@/components/icons/upload-simple";
import { es } from "@/i18n/es";
import { esRestore as t } from "@/i18n/restore";
import { formatBytes } from "@/lib/export/format";
import type { Backup } from "@/lib/restore/read-backup";
import type { RestoreProgress } from "@/lib/restore/run-restore";
import type { PendingRestore, RestoreReport } from "@/lib/restore/types";

// La pantalla de restaurar, sin lógica: elegir, resumen, progreso y resultado. La prueban con renderToStaticMarkup.

export type RestoreStage =
  | { kind: "choose" }
  | { kind: "reading" }
  | { kind: "summary"; backup: Backup }
  | { kind: "running"; progress: RestoreProgress | null }
  | { kind: "done"; name: string; slug: string; report: RestoreReport; backup: Backup };

export type RestoreViewProps = {
  stage: RestoreStage;
  pending: PendingRestore | null;
  usedBytes: number;
  totalBytes: number;
  /** El lugar es solo suyo (un DM invitado): si no entra, no se puede empezar. */
  own: boolean;
  message: string | null;
  discarding: boolean;
  onFile: (file: File) => void;
  onStart: () => void;
  onCancel: () => void;
  onReset: () => void;
  onDiscard: () => void;
};

const day = new Intl.DateTimeFormat("es", { dateStyle: "long" });
const count = (backup: Backup, table: string) =>
  backup.tables.find(({ name }) => name === table)?.rows.length ?? 0;

export function RestoreView(props: RestoreViewProps) {
  const { stage, pending, message } = props;
  return (
    <div className="flex flex-col gap-4 text-sm">
      {pending && stage.kind !== "running" && stage.kind !== "done" && (
        <section className="wiki-glass flex flex-col gap-2 p-4">
          <h2 className="font-bold">{t.pending.title}</h2>
          <p>{t.pending.line(pending.name, day.format(new Date(pending.createdAt)))}</p>
          <p className="text-wiki-muted text-xs">{t.pending.how}</p>
          <button
            type="button"
            disabled={props.discarding}
            onClick={() => {
              if (window.confirm(t.pending.confirmDiscard)) props.onDiscard();
            }}
            className="btn btn-sm text-wiki-danger self-start"
          >
            {t.pending.discard}
          </button>
        </section>
      )}

      {stage.kind === "choose" && (
        <label className="btn btn-primary focus-within:outline-wiki-accent cursor-pointer self-start focus-within:outline-2 focus-within:outline-offset-2">
          <UploadSimpleIcon size={16} />
          {pending ? t.chooseSame : t.choose}
          <input
            type="file"
            accept=".zip,application/zip"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) props.onFile(file);
            }}
          />
        </label>
      )}

      {stage.kind === "reading" && <p role="status">{t.reading}</p>}
      {stage.kind === "summary" && <Summary {...props} backup={stage.backup} />}
      {stage.kind === "running" && <Progress progress={stage.progress} onCancel={props.onCancel} />}
      {stage.kind === "done" && <Done {...stage} />}

      {message && (
        <p role="alert" className="text-wiki-danger">
          {message}
        </p>
      )}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap gap-x-3">
      <dt className="text-wiki-muted min-w-40">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

function Summary({
  backup,
  pending,
  usedBytes,
  totalBytes,
  own,
  onStart,
  onReset,
}: RestoreViewProps & { backup: Backup }) {
  const left = Math.max(0, totalBytes - usedBytes);
  const fits = backup.fileBytes <= left;
  const contents = [
    t.summary.pages(count(backup, "pages")),
    t.summary.sheets(count(backup, "character_sheets")),
    t.summary.files(backup.files.length, formatBytes(backup.fileBytes)),
  ];
  const notes = [
    backup.missingFiles > 0 && t.summary.missing(backup.missingFiles),
    backup.skipped.length > 0 && t.summary.skipped(backup.skipped.join(", ")),
    backup.emptiedBlocks > 0 && t.summary.emptied(backup.emptiedBlocks),
  ].filter((note) => note !== false);
  return (
    <section className="wiki-glass flex flex-col gap-3 p-4">
      <h2 className="font-bold">{t.summary.title(backup.name)}</h2>
      <dl className="flex flex-col gap-1">
        <Fact label={t.summary.date}>{day.format(new Date(backup.exportedAt))}</Fact>
        <Fact label={t.summary.contents}>{contents.join(", ")}</Fact>
        <Fact label={t.summary.space}>
          {(own ? t.summary.ownSpaceLeft : t.summary.spaceLeft)(
            formatBytes(left),
            formatBytes(totalBytes),
          )}
        </Fact>
        {!pending && <Fact label={t.summary.result}>{t.newName(backup.name)}</Fact>}
      </dl>
      {notes.length > 0 && (
        <ul className="text-wiki-muted list-disc pl-5 text-xs">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
      {!fits && (
        <p role="alert" className="text-wiki-danger text-xs">
          {own ? t.summary.noOwnSpace : t.summary.noSpace}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onStart} disabled={own && !fits} className="btn btn-primary">
          {pending ? t.resume : t.start}
        </button>
        <button type="button" onClick={onReset} className="btn">
          {t.other}
        </button>
      </div>
    </section>
  );
}

function Progress({
  progress,
  onCancel,
}: {
  progress: RestoreProgress | null;
  onCancel: () => void;
}) {
  const percent =
    progress && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;
  return (
    <section className="wiki-glass flex flex-col gap-3 p-4">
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
      <p aria-live="polite">
        {progress ? t.progress(t.stage[progress.stage], progress.done, progress.total) : t.reading}
      </p>
      <p className="text-wiki-muted text-xs">{t.keepOpen}</p>
      <button type="button" onClick={onCancel} className="btn btn-sm self-start">
        {t.cancel}
      </button>
    </section>
  );
}

const tableName = (table: string) =>
  (es.audit.tables as Record<string, string | undefined>)[table] ?? table;

function Done({ name, slug, report, backup }: Extract<RestoreStage, { kind: "done" }>) {
  const emptied = Object.values(report.emptied).reduce((sum, n) => sum + n, 0);
  const problems = [
    report.missingFiles > 0 && t.done.missingFiles(report.missingFiles),
    ...Object.entries(report.removed).map(([table, n]) => t.done.removed(n, tableName(table))),
    emptied > 0 && t.done.emptied(emptied),
    report.hidden > 0 && t.done.hidden(report.hidden),
    backup.emptiedBlocks > 0 && t.summary.emptied(backup.emptiedBlocks),
    backup.skipped.length > 0 && t.summary.skipped(backup.skipped.join(", ")),
  ].filter((problem) => problem !== false);
  return (
    <section className="wiki-glass flex flex-col gap-3 p-4">
      <div role="status">
        <h2 className="font-bold">{t.done.title(name)}</h2>
      </div>
      {problems.length === 0 ? (
        <p>{t.done.perfect}</p>
      ) : (
        <div>
          <h3 className="t-label">{t.done.problems}</h3>
          <ul className="list-disc pl-5">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </div>
      )}
      {backup.waiting.length > 0 && (
        <div>
          <h3 className="t-label">{t.done.waiting}</h3>
          <p>{backup.waiting.join(", ")}</p>
          <p className="text-wiki-muted text-xs">{t.done.waitingHint}</p>
        </div>
      )}
      <Link href={`/w/${slug}`} className="btn btn-primary self-start">
        {t.done.open}
      </Link>
    </section>
  );
}
