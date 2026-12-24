"use client";

import { useEffect, useState } from "react";
import { ClockCounterClockwiseIcon } from "@/components/icons/clock-counter-clockwise";
import { sheetExtras } from "@/i18n/sheet-extras";
import type { ResourceChange } from "@/lib/sheets/resource-history";
import { loadResourceHistory } from "@/server/actions/sheet-extras";
import { SheetDialog } from "./sheet-dialog";

// «Historial de vida y maná»: quién sumó o restó cuánto. Lo ven el dueño de la ficha y el GM.

const t = sheetExtras.history;
const dateFormat = new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" });
const number = (value: number | null) => (value === null ? t.none : value.toLocaleString("es"));

export function changeText(change: ResourceChange): string {
  const who = change.who ?? t.someone;
  if (change.from === null || change.to === null || change.from === change.to) {
    return t.set(who, change.label);
  }
  const amount = number(Math.abs(change.to - change.from));
  return change.to < change.from
    ? t.lost(who, amount, change.label)
    : t.gained(who, amount, change.label);
}

export function HistoryList({ changes }: { changes: ResourceChange[] }) {
  if (changes.length === 0) return <p className="text-wiki-muted text-sm">{t.empty}</p>;
  return (
    <ul className="divide-wiki-line flex flex-col divide-y">
      {changes.map((change) => (
        <li key={`${change.fieldId}:${change.at}`} className="flex items-start gap-3 py-2 text-sm">
          <span className="min-w-0 flex-1 break-words">
            {changeText(change)}
            <time dateTime={change.at} className="text-wiki-muted block text-xs">
              {dateFormat.format(new Date(change.at))}
            </time>
          </span>
          <span className="text-right font-semibold tabular-nums">
            {change.from !== change.to && `${number(change.from)} → ${number(change.to)}`}
            {change.maxFrom !== change.maxTo && (
              <span className="text-wiki-muted block text-xs font-normal">
                {t.max(number(change.maxFrom), number(change.maxTo))}
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

function HistoryDialog({
  worldSlug,
  sheetId,
  onClose,
}: {
  worldSlug: string;
  sheetId: string;
  onClose: () => void;
}) {
  const [outcome, setOutcome] = useState<Awaited<ReturnType<typeof loadResourceHistory>> | null>(
    null,
  );
  useEffect(() => {
    let alive = true;
    loadResourceHistory({ worldSlug, sheetId })
      .catch(() => ({ ok: false as const, error: t.failed }))
      .then((result) => {
        if (alive) setOutcome(result);
      });
    return () => {
      alive = false;
    };
  }, [worldSlug, sheetId]);
  return (
    <SheetDialog title={t.open} onClose={onClose}>
      <p className="text-wiki-muted text-xs">{t.who}</p>
      {!outcome ? (
        <p role="status" className="text-wiki-muted text-sm">
          {t.loading}
        </p>
      ) : outcome.ok ? (
        <HistoryList changes={outcome.changes} />
      ) : (
        <p role="alert" className="text-wiki-danger text-sm">
          {outcome.error}
        </p>
      )}
    </SheetDialog>
  );
}

export function ResourceHistoryButton({
  worldSlug,
  sheetId,
}: {
  worldSlug: string;
  sheetId: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover rounded-wiki flex min-h-8 items-center gap-1.5 self-start px-2 text-xs font-semibold pointer-coarse:min-h-11"
      >
        <ClockCounterClockwiseIcon size={15} aria-hidden />
        {t.open}
      </button>
      {open && (
        <HistoryDialog worldSlug={worldSlug} sheetId={sheetId} onClose={() => setOpen(false)} />
      )}
    </>
  );
}
