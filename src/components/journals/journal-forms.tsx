"use client";

import { Globe, Lock } from "lucide-react";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import {
  createJournalEntry,
  openJournal,
  trashJournalEntry,
  updateJournalEntry,
} from "@/server/actions/journals";

// Formularios del diario de viaje (F6.1). Cada acción la comprueba la base de datos: solo el
// jugador del personaje escribe en su diario.

const field = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-2 py-1 text-sm";

function Problem({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="text-wiki-danger w-full text-xs">
      {error}
    </p>
  ) : null;
}

/** Pública (la lee todo el mundo, W-07) o privada (tú y el GM). */
function PublicChoice({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (isPublic: boolean) => void;
}) {
  return (
    <fieldset className="flex flex-wrap gap-3 text-sm">
      <legend className="sr-only">{es.journals.public}</legend>
      {[true, false].map((option) => (
        <label
          key={String(option)}
          className="flex items-center gap-1"
          title={option ? es.journals.publicHint : es.journals.privateHint}
        >
          <input type="radio" checked={value === option} onChange={() => onChange(option)} />
          {option ? <Globe size={14} aria-hidden /> : <Lock size={14} aria-hidden />}
          {option ? es.journals.public : es.journals.private}
        </label>
      ))}
    </fieldset>
  );
}

/** "Abrir mi diario": lo crea la primera vez y lleva a él. */
export function OpenJournalButton({
  worldSlug,
  participationId,
}: {
  worldSlug: string;
  participationId: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          startBusy(async () => {
            setError(null);
            const outcome = await openJournal({ worldSlug, participationId });
            if (!outcome.ok) setError(outcome.error);
          })
        }
        className="bg-wiki-accent text-wiki-bg rounded-wiki self-start px-3 py-2 font-bold disabled:opacity-50"
      >
        {busy ? es.journals.opening : es.journals.open}
      </button>
      <Problem error={error} />
    </div>
  );
}

/** En la carpeta de mi diario: escribir una entrada nueva. */
export function NewEntryForm({
  worldSlug,
  participationId,
  folderId,
}: {
  worldSlug: string;
  participationId: string;
  folderId: string;
}) {
  const [title, setTitle] = useState("");
  const [isPublic, setPublic] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();
  return (
    <form
      aria-label={es.journals.newEntry}
      onSubmit={(event) => {
        event.preventDefault();
        startBusy(async () => {
          setError(null);
          const outcome = await createJournalEntry({
            worldSlug,
            participationId,
            folderId,
            title,
            isPublic,
          });
          if (!outcome.ok) setError(outcome.error);
        });
      }}
      className="border-wiki-border bg-wiki-panel rounded-wiki flex flex-col gap-2 border p-3"
    >
      <h2 className="font-bold">{es.journals.newEntry}</h2>
      <label className="flex flex-col gap-1 text-xs">
        {es.journals.entryTitle}
        <input
          value={title}
          maxLength={200}
          required
          onChange={(event) => setTitle(event.target.value)}
          placeholder={es.journals.entryPlaceholder}
          className={field}
        />
      </label>
      <PublicChoice value={isPublic} onChange={setPublic} />
      <p className="text-wiki-muted text-xs">
        {isPublic ? es.journals.publicHint : es.journals.privateHint}
      </p>
      <button
        type="submit"
        disabled={busy || !title.trim()}
        className="bg-wiki-accent text-wiki-bg rounded-wiki self-start px-3 py-1.5 font-bold disabled:opacity-50"
      >
        {busy ? es.journals.creating : es.journals.write}
      </button>
      <Problem error={error} />
    </form>
  );
}

/** En una entrada de mi diario: título, pública/privada y borrarla. */
export function EntryControls({
  worldSlug,
  pageId,
  folderId,
  title,
  isPublic,
}: {
  worldSlug: string;
  pageId: string;
  folderId: string;
  title: string;
  isPublic: boolean;
}) {
  const [name, setName] = useState(title);
  const [open, setOpen] = useState(isPublic);
  const [asking, setAsking] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();
  const changed = name.trim() !== title || open !== isPublic;
  return (
    <div className="border-wiki-border bg-wiki-panel rounded-wiki flex flex-col gap-2 border p-3">
      <p className="text-wiki-muted text-xs">{es.journals.yourEntry}</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          startBusy(async () => {
            setError(null);
            const outcome = await updateJournalEntry({
              worldSlug,
              pageId,
              title: name,
              isPublic: open,
            });
            if (!outcome.ok) setError(outcome.error);
            else setSaved(true);
          });
        }}
        className="flex flex-wrap items-end gap-3"
      >
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs">
          {es.journals.entryTitle}
          <input
            value={name}
            maxLength={200}
            onChange={(event) => {
              setName(event.target.value);
              setSaved(false);
            }}
            className={field}
          />
        </label>
        <PublicChoice
          value={open}
          onChange={(value) => {
            setOpen(value);
            setSaved(false);
          }}
        />
        <button
          type="submit"
          disabled={busy || !changed || !name.trim()}
          className="border-wiki-border hover:border-wiki-accent rounded-wiki border px-2 py-1 text-sm disabled:opacity-50"
        >
          {saved && !changed ? es.journals.saved : es.journals.save}
        </button>
      </form>
      {asking ? (
        <div
          role="group"
          aria-label={es.journals.trash}
          className="flex flex-wrap items-center gap-2 text-xs"
        >
          <span>{es.journals.trashConfirm}</span>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              startBusy(async () => {
                const outcome = await trashJournalEntry({ worldSlug, pageId, folderId });
                if (!outcome.ok) setError(outcome.error);
              })
            }
            className="text-wiki-danger font-bold hover:underline"
          >
            {es.journals.trashYes}
          </button>
          <button type="button" onClick={() => setAsking(false)} className="hover:underline">
            {es.journals.cancel}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAsking(true)}
          className="text-wiki-danger self-start text-xs hover:underline"
        >
          {es.journals.trash}
        </button>
      )}
      <Problem error={error} />
    </div>
  );
}
