"use client";

import { LockSimpleIcon } from "@/components/icons/lock-simple";
import { UsersThreeIcon } from "@/components/icons/users-three";
import Link from "next/link";
import { usePathname, useRouter } from "@/components/panels/panel-context";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import {
  addJournalNote,
  createJournalSection,
  openJournal,
  renameJournalSection,
  shareJournalSection,
  trashJournalEntry,
} from "@/server/actions/journals";

// Formularios del diario de viaje (F6.1; cuaderno privado desde FP.5). Cada acción la comprueba
// la base de datos: solo el jugador del personaje escribe en su diario y lo comparte.

const field = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-2 py-1 text-sm";
const primary =
  "bg-wiki-accent text-wiki-bg rounded-wiki self-start px-3 py-1.5 font-bold disabled:opacity-50";

export type CompanionOption = { participationId: string; label: string };

function Problem({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="text-wiki-danger w-full text-xs">
      {error}
    </p>
  ) : null;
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

/**
 * Nota rápida: sin pensar en títulos ni secciones. Va a la sección de hoy (o de la sesión en
 * curso) y deja esa sección abierta para seguir escribiendo.
 */
export function QuickNote({
  worldSlug,
  participationId,
}: {
  worldSlug: string;
  participationId: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();
  const send = () =>
    startBusy(async () => {
      setError(null);
      const today = new Intl.DateTimeFormat("es", { day: "numeric", month: "long" }).format(
        new Date(),
      );
      const outcome = await addJournalNote({
        worldSlug,
        participationId,
        text,
        newTitle: es.journals.noteTitle(today),
      });
      if (!outcome.ok) {
        setError(outcome.error);
        return;
      }
      setText("");
      // `n` hace que la sección se vuelva a abrir con la nota nueva dentro
      router.replace(`${pathname}?s=${outcome.sectionId}&n=${Date.now()}#s-${outcome.sectionId}`);
    });
  return (
    <form
      aria-label={es.journals.quickNote}
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
      className="border-wiki-border bg-wiki-panel rounded-wiki flex flex-col gap-2 border p-3"
    >
      <label className="flex flex-col gap-1">
        <span className="font-bold">{es.journals.quickNote}</span>
        <span className="text-wiki-muted text-xs">{es.journals.quickNoteHint}</span>
        <textarea
          value={text}
          rows={3}
          maxLength={5000}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            // Ctrl+Enter (o Cmd+Enter) anota sin ir al botón
            if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && text.trim()) {
              event.preventDefault();
              send();
            }
          }}
          placeholder={es.journals.quickNotePlaceholder}
          className={`${field} resize-y`}
        />
      </label>
      <button type="submit" disabled={busy || !text.trim()} className={primary}>
        {busy ? es.journals.adding : es.journals.addNote}
      </button>
      <Problem error={error} />
    </form>
  );
}

/** Abrir una sección nueva al final del cuaderno, con su título. */
export function NewSectionForm({
  worldSlug,
  participationId,
  folderId,
}: {
  worldSlug: string;
  participationId: string;
  folderId: string;
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-wiki-link self-start text-sm hover:underline"
      >
        + {es.journals.newSection}
      </button>
    );
  }
  return (
    <form
      aria-label={es.journals.newSection}
      onSubmit={(event) => {
        event.preventDefault();
        startBusy(async () => {
          setError(null);
          const outcome = await createJournalSection({
            worldSlug,
            participationId,
            folderId,
            title,
          });
          if (!outcome.ok) setError(outcome.error);
        });
      }}
      className="flex flex-wrap items-end gap-2"
    >
      <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs">
        {es.journals.newSection}
        <input
          value={title}
          maxLength={200}
          required
          autoFocus
          onChange={(event) => setTitle(event.target.value)}
          placeholder={es.journals.sectionPlaceholder}
          className={field}
        />
      </label>
      <button type="submit" disabled={busy || !title.trim()} className={primary}>
        {busy ? es.journals.creating : es.journals.create}
      </button>
      <button type="button" onClick={() => setOpen(false)} className="text-sm hover:underline">
        {es.journals.cancel}
      </button>
      <Problem error={error} />
    </form>
  );
}

/** "Privada" o "Compartida con…": lo que el autor (o el GM) ve de cada sección. */
export function SharingBadge({ names }: { names: string[] }) {
  return names.length === 0 ? (
    <span
      className="flex items-center gap-1 text-xs text-[var(--vis-private)]"
      title={es.journals.privateHint}
    >
      <LockSimpleIcon size={12} aria-hidden /> {es.journals.private}
    </span>
  ) : (
    <span className="flex items-center gap-1 text-xs text-[var(--vis-custom)]">
      <UsersThreeIcon size={12} aria-hidden /> {es.journals.sharedWith(names.join(", "))}
    </span>
  );
}

/** Elegir con qué compañeros de la partida se comparte una sección. */
export function ShareSection({
  worldSlug,
  pageId,
  companions,
  sharedWith,
}: {
  worldSlug: string;
  pageId: string;
  companions: CompanionOption[];
  sharedWith: string[];
}) {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<string[]>(sharedWith);
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-wiki-link flex items-center gap-1 text-xs hover:underline"
      >
        <UsersThreeIcon size={12} aria-hidden /> {es.journals.share}
      </button>
    );
  }
  const changed =
    chosen.length !== sharedWith.length || chosen.some((id) => !sharedWith.includes(id));
  return (
    <form
      aria-label={es.journals.shareTitle}
      onSubmit={(event) => {
        event.preventDefault();
        startBusy(async () => {
          setError(null);
          const outcome = await shareJournalSection({ worldSlug, pageId, with: chosen });
          if (!outcome.ok) setError(outcome.error);
          else setOpen(false);
        });
      }}
      className="border-wiki-border bg-wiki-bg rounded-wiki flex w-full flex-col gap-2 border p-2 text-sm"
    >
      <p className="font-bold">{es.journals.shareTitle}</p>
      <p className="text-wiki-muted text-xs">{es.journals.shareHint}</p>
      {companions.length === 0 ? (
        <p className="text-wiki-muted text-xs">{es.journals.noCompanions}</p>
      ) : (
        <div className="flex flex-wrap gap-3">
          {companions.map((companion) => (
            <label key={companion.participationId} className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={chosen.includes(companion.participationId)}
                onChange={(event) =>
                  setChosen((current) =>
                    event.target.checked
                      ? [...current, companion.participationId]
                      : current.filter((id) => id !== companion.participationId),
                  )
                }
              />
              {companion.label}
            </label>
          ))}
        </div>
      )}
      <div className="flex gap-3">
        <button type="submit" disabled={busy || !changed} className={primary}>
          {es.journals.save}
        </button>
        <button
          type="button"
          onClick={() => {
            setChosen(sharedWith);
            setOpen(false);
          }}
          className="hover:underline"
        >
          {es.journals.cancel}
        </button>
      </div>
      <Problem error={error} />
    </form>
  );
}

/** En una sección abierta sola: su título, con quién se comparte, volver al cuaderno y borrarla. */
export function SectionControls({
  worldSlug,
  pageId,
  folderHref,
  folderId,
  title,
  companions,
  sharedWith,
  sharedNames,
}: {
  worldSlug: string;
  pageId: string;
  folderHref: string;
  folderId: string;
  title: string;
  companions: CompanionOption[];
  sharedWith: string[];
  sharedNames: string[];
}) {
  const [name, setName] = useState(title);
  const [asking, setAsking] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();
  const changed = name.trim() !== title;
  return (
    <div className="border-wiki-border bg-wiki-panel rounded-wiki flex flex-col gap-2 border p-3">
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <Link href={folderHref} className="text-wiki-link hover:underline">
          ← {es.journals.backToNotebook}
        </Link>
        <SharingBadge names={sharedNames} />
      </div>
      <p className="text-wiki-muted text-xs">{es.journals.yourEntry}</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          startBusy(async () => {
            setError(null);
            const outcome = await renameJournalSection({ worldSlug, pageId, title: name });
            if (!outcome.ok) setError(outcome.error);
            else setSaved(true);
          });
        }}
        className="flex flex-wrap items-end gap-3"
      >
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs">
          {es.journals.sectionTitle}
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
        <button
          type="submit"
          disabled={busy || !changed || !name.trim()}
          className="border-wiki-border hover:border-wiki-accent rounded-wiki border px-2 py-1 text-sm disabled:opacity-50"
        >
          {saved && !changed ? es.journals.saved : es.journals.save}
        </button>
      </form>
      <ShareSection
        worldSlug={worldSlug}
        pageId={pageId}
        companions={companions}
        sharedWith={sharedWith}
      />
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
