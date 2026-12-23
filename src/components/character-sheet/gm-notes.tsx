"use client";

import { useState, useTransition } from "react";
import { EyeSlashIcon } from "@/components/icons/eye-slash";
import { PencilSimpleIcon } from "@/components/icons/pencil-simple";
import { PlusIcon } from "@/components/icons/plus";
import { TrashIcon } from "@/components/icons/trash";
import { LinkedText } from "@/components/links/linked-text";
import { sheetExtras } from "@/i18n/sheet-extras";
import { type GmNote, MAX_NOTE_TEXT, MAX_NOTE_TITLE } from "@/lib/sheets/gm-notes";
import { deleteGmNote, type ExtrasOutcome, saveGmNote } from "@/server/actions/sheet-extras";
import { FoldSection } from "./fold-section";

// «Notas secretas» del GM sobre un personaje. La página solo la dibuja para el GM fuera de «Ver como…»: a un jugador no le
// llega ni la sección vacía.

const t = sheetExtras.gmNotes;
const input =
  "border-wiki-border bg-wiki-bg rounded-wiki w-full min-w-0 border px-2 py-1.5 text-sm";
const iconButton =
  "text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover rounded-wiki grid size-8 shrink-0 place-items-center pointer-coarse:size-11";
const card =
  "border-wiki-gm-line bg-wiki-gm-tint rounded-[var(--wiki-radius-panel)] border border-dashed px-3.5 py-2.5";

function NoteForm({
  note,
  busy,
  onSave,
  onCancel,
}: {
  note?: GmNote;
  busy: boolean;
  onSave: (title: string, text: string) => void;
  onCancel: () => void;
}) {
  return (
    <form
      aria-label={note ? t.edit(note.title || t.untitled) : t.add}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const title = String(data.get("title") ?? "").trim();
        const text = String(data.get("text") ?? "").trim();
        if (title || text) onSave(title, text);
      }}
      className={`${card} flex flex-col gap-2`}
    >
      <input
        name="title"
        aria-label={t.noteTitle}
        placeholder={t.noteTitle}
        defaultValue={note?.title}
        maxLength={MAX_NOTE_TITLE}
        autoFocus
        className={`${input} font-semibold`}
      />
      <textarea
        name="text"
        aria-label={t.text}
        placeholder={t.text}
        defaultValue={note?.text}
        maxLength={MAX_NOTE_TEXT}
        rows={5}
        className={input}
      />
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={busy}
          className="btn btn-primary btn-sm pointer-coarse:min-h-11"
        >
          {t.save}
        </button>
        <button type="button" onClick={onCancel} className="btn btn-sm pointer-coarse:min-h-11">
          {t.cancel}
        </button>
      </div>
    </form>
  );
}

export function GmNotes({
  worldSlug,
  sheetId,
  notes,
}: {
  worldSlug: string;
  sheetId: string;
  notes: GmNote[];
}) {
  // «new» = el formulario de una nueva; si no, el id de la que se está cambiando
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const run = (task: () => Promise<ExtrasOutcome>) =>
    start(async () => {
      const outcome = await task();
      setError(outcome.ok ? null : outcome.error);
      if (outcome.ok) setOpen(null);
    });
  return (
    <FoldSection
      sheetId={sheetId}
      foldKey="gm-notes"
      title={t.title}
      icon={<EyeSlashIcon size={20} aria-hidden className="text-wiki-gm" />}
      className="mt-4"
      actions={
        <>
          <span className="border-wiki-gm-line bg-wiki-gm-tint text-wiki-gm inline-flex h-6 items-center rounded-full border border-dashed px-2 text-xs font-bold">
            {t.onlyGm}
          </span>
          <button
            type="button"
            aria-expanded={open === "new"}
            onClick={() => setOpen(open === "new" ? null : "new")}
            className="btn btn-sm pointer-coarse:min-h-11"
          >
            <PlusIcon size={14} aria-hidden />
            {t.add}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-2.5">
        <p className="text-wiki-muted text-xs">{t.hint}</p>
        {error && (
          <p role="alert" className="text-wiki-danger text-sm">
            {error}
          </p>
        )}
        {open === "new" && (
          <NoteForm
            busy={busy}
            onSave={(title, text) =>
              run(() => saveGmNote({ worldSlug, sheetId, noteId: null, title, text }))
            }
            onCancel={() => setOpen(null)}
          />
        )}
        {notes.map((note) =>
          open === note.id ? (
            <NoteForm
              key={note.id}
              note={note}
              busy={busy}
              onSave={(title, text) =>
                run(() => saveGmNote({ worldSlug, sheetId, noteId: note.id, title, text }))
              }
              onCancel={() => setOpen(null)}
            />
          ) : (
            <article key={note.id} className={card}>
              <header className="flex items-center gap-1">
                <h3 className="min-w-0 flex-1 text-[15px] font-bold break-words">
                  {note.title || t.untitled}
                </h3>
                <button
                  type="button"
                  aria-label={t.edit(note.title || t.untitled)}
                  onClick={() => setOpen(note.id)}
                  className={iconButton}
                >
                  <PencilSimpleIcon size={15} aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={t.remove(note.title || t.untitled)}
                  disabled={busy}
                  onClick={() => {
                    if (!window.confirm(t.removeConfirm(note.title || t.untitled))) return;
                    run(() => deleteGmNote({ worldSlug, noteId: note.id }));
                  }}
                  className={iconButton}
                >
                  <TrashIcon size={15} aria-hidden />
                </button>
              </header>
              {note.text && (
                <p className="text-[15px] leading-relaxed break-words whitespace-pre-wrap">
                  <LinkedText text={note.text} />
                </p>
              )}
            </article>
          ),
        )}
      </div>
    </FoldSection>
  );
}
