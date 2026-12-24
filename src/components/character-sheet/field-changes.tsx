"use client";

import { type ReactNode, useCallback, useEffect, useState, useTransition } from "react";
import { settleAutosave } from "@/components/templates/settle";
import { ClockCounterClockwiseIcon } from "@/components/icons/clock-counter-clockwise";
import { XIcon } from "@/components/icons/x";
import { fieldChangesText } from "@/i18n/field-changes";
import type { ConvertibleKind } from "@/lib/sheets/arrangement";
import { type FieldChange, fieldChangeText } from "@/lib/sheets/field-changes";
import type { SheetField } from "@/lib/sheets/variables";
import {
  convertSheetField,
  type FieldChangeOutcome,
  loadFieldChanges,
  moveSheetField,
  sheetFieldToNotes,
  undoSheetFieldChange,
} from "@/server/actions/sheet-field-changes";
import { SheetDialog } from "./sheet-dialog";

// Reacomodar los campos de la ficha (A6): mover uno propio, cambiarle el tipo o pasarlo a Notas. Si algo se perdería
// se pregunta antes, y después de cada cambio queda «Deshacer» a mano.

const t = fieldChangesText;
const dateFormat = new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" });

/** Un cambio que se puede deshacer; `note`, si toca la pestaña Notas. */
type Undoable = { id: string; label: string; note: boolean };
type Notice = { ok: boolean; text: string; undo?: Undoable };
type Question =
  | { ask: "lossy"; field: SheetField; kind: ConvertibleKind; value: string }
  | { ask: "notes"; field: SheetField }
  | { ask: "changed"; undo: Undoable };

/** El valor, para mostrarlo en una pregunta. */
const short = (text: string) => (text.length > 120 ? `${text.slice(0, 120)}…` : text);

export function useFieldChanges({
  worldSlug,
  onNotes,
}: {
  worldSlug: string;
  /** La pestaña Notas cambió en la base: hay que volver a leerla. */
  onNotes: () => void;
}) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [busy, startTransition] = useTransition();

  const settle = useCallback(
    (outcome: FieldChangeOutcome, label: string, text: string, note = false) =>
      setNotice(
        outcome.ok
          ? { ok: true, text, undo: { id: outcome.changeId, label, note } }
          : { ok: false, text: outcome.error },
      ),
    [],
  );

  const move = useCallback(
    (field: SheetField, target: { id: string; label: string }) =>
      startTransition(async () => {
        const outcome = await moveSheetField({
          worldSlug,
          fieldId: field.id,
          moduleId: target.id,
        });
        settle(outcome, field.label, t.moved(field.label, target.label));
      }),
    [settle, worldSlug],
  );

  const convert = useCallback(
    (field: SheetField, kind: ConvertibleKind, value: string, force = false) =>
      startTransition(async () => {
        const outcome = await convertSheetField({ worldSlug, fieldId: field.id, kind, force });
        if (!outcome.ok && outcome.lossy) {
          setQuestion({ ask: "lossy", field, kind, value: short(value) });
          return;
        }
        settle(outcome, field.label, t.converted(field.label, kind));
      }),
    [settle, worldSlug],
  );

  const toNotes = useCallback((field: SheetField) => setQuestion({ ask: "notes", field }), []);

  const sendToNotes = (field: SheetField) =>
    startTransition(async () => {
      if (!(await settleAutosave())) {
        setNotice({ ok: false, text: t.errors.unsaved });
        return;
      }
      const outcome = await sheetFieldToNotes({ worldSlug, fieldId: field.id });
      if (outcome.ok) onNotes();
      settle(outcome, field.label, t.noted(field.label), true);
    });

  const undo = useCallback(
    (one: Undoable, confirm = false) =>
      startTransition(async () => {
        if (one.note && !(await settleAutosave())) {
          setNotice({ ok: false, text: t.errors.unsaved });
          return;
        }
        const outcome = await undoSheetFieldChange({ worldSlug, changeId: one.id, confirm });
        if (outcome.ok && outcome.result === "changed") {
          setQuestion({ ask: "changed", undo: one });
          return;
        }
        if (outcome.ok && one.note) onNotes();
        setNotice(
          outcome.ok
            ? {
                ok: true,
                text: outcome.result === "kept" ? t.kept(one.label) : t.undone(one.label),
              }
            : { ok: false, text: outcome.error },
        );
      }),
    [onNotes, worldSlug],
  );

  const close = () => setQuestion(null);
  let dialog: ReactNode = null;
  if (question?.ask === "lossy") {
    const { field, kind, value } = question;
    dialog = (
      <Ask
        title={t.lossy.title(kind)}
        go={t.lossy.go}
        onGo={() => convert(field, kind, value, true)}
        onClose={close}
      >
        <p>{t.lossy.text(field.label, value, kind)}</p>
        <p className="text-wiki-muted">{t.lossy.kept}</p>
      </Ask>
    );
  } else if (question?.ask === "notes") {
    const { field } = question;
    dialog = (
      <Ask
        title={t.notes.title(field.label)}
        go={t.notes.go}
        onGo={() => sendToNotes(field)}
        onClose={close}
      >
        <p>{t.notes.text}</p>
        {field.isHidden && <p className="text-wiki-muted">{t.notes.hidden}</p>}
      </Ask>
    );
  } else if (question?.ask === "changed") {
    const { undo: one } = question;
    dialog = (
      <Ask
        title={t.changed.title(one.label)}
        go={t.changed.go}
        onGo={() => undo(one, true)}
        onClose={close}
      >
        <p>{t.changed.text}</p>
      </Ask>
    );
  }

  const element = (
    <>
      {/* Pegado arriba: el campo que se cambió puede estar muy abajo en la ficha */}
      {notice && (
        <div className="wiki-float bg-wiki-canvas sticky top-2 z-30 flex max-w-full items-center gap-2 self-start py-1.5 pr-1.5 pl-3 text-sm">
          <p
            role={notice.ok ? "status" : "alert"}
            className={`min-w-0 break-words ${notice.ok ? "" : "text-wiki-danger"}`}
          >
            {notice.text}
          </p>
          {notice.undo && (
            <button
              type="button"
              disabled={busy}
              onClick={() => notice.undo && undo(notice.undo)}
              className="btn btn-sm shrink-0"
            >
              {t.undo}
            </button>
          )}
          <button
            type="button"
            aria-label={t.closeNotice}
            onClick={() => setNotice(null)}
            className="text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover rounded-wiki grid size-8 shrink-0 place-items-center pointer-coarse:size-11"
          >
            <XIcon size={16} aria-hidden />
          </button>
        </div>
      )}
      {dialog}
    </>
  );
  return { busy, move, convert, toNotes, undo, element };
}

function Ask({
  title,
  go,
  onGo,
  onClose,
  children,
}: {
  title: string;
  go: string;
  onGo: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <SheetDialog title={title} onClose={onClose}>
      <div className="flex flex-col gap-2 text-sm break-words">{children}</div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            onClose();
            onGo();
          }}
          className="btn btn-sm"
        >
          {go}
        </button>
        <button type="button" onClick={onClose} className="btn btn-sm btn-quiet">
          {t.cancel}
        </button>
      </div>
    </SheetDialog>
  );
}

/** «Campos cambiados»: el último cambio de cada campo, para deshacerlo también otro día. */
export function FieldChangesButton({
  sheetId,
  onUndo,
}: {
  sheetId: string;
  onUndo: (change: Undoable) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn btn-sm btn-quiet self-start"
      >
        <ClockCounterClockwiseIcon size={15} aria-hidden /> {t.list.open}
      </button>
      {open && (
        <ChangesDialog
          sheetId={sheetId}
          onClose={() => setOpen(false)}
          onUndo={(change) => {
            setOpen(false);
            onUndo(change);
          }}
        />
      )}
    </>
  );
}

function ChangesDialog({
  sheetId,
  onClose,
  onUndo,
}: {
  sheetId: string;
  onClose: () => void;
  onUndo: (change: Undoable) => void;
}) {
  const [outcome, setOutcome] = useState<Awaited<ReturnType<typeof loadFieldChanges>> | null>(null);
  useEffect(() => {
    let alive = true;
    loadFieldChanges({ sheetId })
      .catch(() => ({ ok: false as const, error: t.errors.list }))
      .then((result) => {
        if (alive) setOutcome(result);
      });
    return () => {
      alive = false;
    };
  }, [sheetId]);
  return (
    <SheetDialog title={t.list.open} onClose={onClose}>
      <p className="text-wiki-muted text-xs">{t.list.hint}</p>
      {!outcome ? (
        <p role="status" className="text-wiki-muted text-sm">
          {t.list.loading}
        </p>
      ) : outcome.ok ? (
        <ChangesList changes={outcome.changes} onUndo={onUndo} />
      ) : (
        <p role="alert" className="text-wiki-danger text-sm">
          {outcome.error}
        </p>
      )}
    </SheetDialog>
  );
}

export function ChangesList({
  changes,
  onUndo,
}: {
  changes: FieldChange[];
  onUndo: (change: Undoable) => void;
}) {
  if (changes.length === 0) return <p className="text-wiki-muted text-sm">{t.list.empty}</p>;
  return (
    <ul className="divide-wiki-line flex flex-col divide-y">
      {changes.map((change) => {
        const text = fieldChangeText(change);
        return (
          <li key={change.id} className="flex items-start gap-3 py-2 text-sm">
            <span className="min-w-0 flex-1 break-words">
              {text}
              {change.hidden && <span className="text-wiki-muted"> ({t.list.hidden})</span>}
              {change.action !== "move" && change.was && (
                <span className="text-wiki-soft block">{t.list.was(short(change.was))}</span>
              )}
              <span className="text-wiki-muted block text-xs">
                {change.who ?? t.list.someone},{" "}
                <time dateTime={change.at}>{dateFormat.format(new Date(change.at))}</time>
              </span>
            </span>
            <button
              type="button"
              aria-label={t.undoNamed(text)}
              onClick={() =>
                onUndo({ id: change.id, label: change.label, note: change.action === "note" })
              }
              className="btn btn-sm shrink-0"
            >
              {t.undo}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
