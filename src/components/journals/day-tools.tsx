"use client";

import { NotePencilIcon } from "@/components/icons/note-pencil";
import { usePathname, useRouter } from "@/components/panels/panel-context";
import { settleAutosave } from "@/components/templates/settle";
import { type ReactNode, useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { audienceChange, chapterTitle, SECTION_DAY_KEY } from "@/lib/journal-days";
import { createJournalChapter, createJournalDay, moveJournalDay } from "@/server/actions/journals";
import { useNotebook } from "./notebook-context";

// Escribir un día, moverlo de capítulo y crear días y capítulos (solo su autor; la base lo
// comprueba). Antes de cualquiera se espera al autoguardado del editor, y después la página se
// vuelve a abrir (`n`) para que el editor empiece con lo que quedó guardado.

const button =
  "text-wiki-link flex min-h-7 items-center gap-1 text-xs hover:underline disabled:opacity-50 pointer-coarse:min-h-11";
const field =
  "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-2 py-1 text-sm pointer-coarse:min-h-11";
const primary =
  "bg-wiki-accent text-wiki-bg rounded-wiki px-3 py-1.5 text-sm font-bold disabled:opacity-50 pointer-coarse:min-h-11";

function Problem({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="text-wiki-danger w-full text-xs">
      {error}
    </p>
  ) : null;
}

/** Guarda lo pendiente, hace la acción y devuelve su error (o nada). */
function useSaved() {
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();
  const run = (action: () => Promise<{ ok: true } | { ok: false; error: string }>) =>
    startBusy(async () => {
      setError(null);
      if (!(await settleAutosave())) {
        setError(es.journals.errors.unsaved);
        return;
      }
      const outcome = await action();
      if (!outcome.ok) setError(outcome.error);
    });
  return { error, busy, run };
}

/** Los botones de un día: escribir en él y llevarlo a otro capítulo. */
export function DayActions({
  sectionId,
  dayKey,
}: {
  sectionId: string;
  dayKey: string;
}): ReactNode {
  const { writer, write } = useNotebook();
  const router = useRouter();
  const pathname = usePathname();
  const { error, busy, run } = useSaved();
  const [moving, setMoving] = useState(false);
  const [target, setTarget] = useState("");
  const [asking, setAsking] = useState(false);
  const source = writer?.sections.find((section) => section.id === sectionId);
  if (!writer || !source) return null;

  const chapters = writer.sections.filter((one) => one.isChapter && one.id !== sectionId);
  const canTakeOut = source.isChapter && dayKey !== SECTION_DAY_KEY;
  const chosen = chapters.find((chapter) => chapter.id === target) ?? null;
  const takingOut = target === "out";
  const change = audienceChange(source.readers, takingOut ? [] : (chosen?.readers ?? []));
  const close = () => {
    setMoving(false);
    setAsking(false);
    setTarget("");
  };
  const move = () =>
    run(async () => {
      const outcome = await moveJournalDay({
        worldSlug: writer.worldSlug,
        folderId: writer.folderId,
        sourceId: sectionId,
        dayKey,
        targetId: takingOut ? null : target,
      });
      if (outcome.ok) {
        close();
        router.replace(`${pathname}?d=${outcome.sectionId}:${outcome.dayKey}&n=${Date.now()}`);
      }
      return outcome;
    });

  return (
    <div className="flex w-full flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={() => write(sectionId, dayKey === SECTION_DAY_KEY ? null : dayKey)}
        className={button}
      >
        <NotePencilIcon size={12} aria-hidden /> {es.journals.writeHere}
      </button>
      {!moving ? (
        <button type="button" onClick={() => setMoving(true)} className={button}>
          {es.journals.moveDay}
        </button>
      ) : (
        <div
          role="group"
          aria-label={es.journals.moveDay}
          className="border-wiki-border bg-wiki-bg rounded-wiki flex w-full flex-col gap-2 border p-2 text-sm"
        >
          {chapters.length === 0 && !canTakeOut ? (
            <p className="text-wiki-muted text-xs">{es.journals.moveNoTarget}</p>
          ) : (
            <label className="flex flex-col gap-1 text-xs">
              {es.journals.moveTarget}
              <select
                value={target}
                onChange={(event) => {
                  setTarget(event.target.value);
                  setAsking(false);
                }}
                className={field}
              >
                <option value="" disabled>
                  —
                </option>
                {chapters.map((chapter) => (
                  <option key={chapter.id} value={chapter.id}>
                    {chapter.title}
                  </option>
                ))}
                {canTakeOut && <option value="out">{es.journals.takeOut}</option>}
              </select>
            </label>
          )}
          {takingOut && <p className="text-wiki-muted text-xs">{es.journals.takeOutHint}</p>}
          {change.lose.length > 0 && target !== "" && (
            <p className="text-wiki-muted text-xs">
              {es.journals.willStopReading(change.lose.join(", "))}
            </p>
          )}
          {/* Antes de que alguien más pueda leerlo, se pregunta */}
          {asking && (
            <p role="alert" className="text-xs">
              {es.journals.willBeRead(change.readers.join(", "))}
            </p>
          )}
          <div className="flex gap-3">
            <button
              type="button"
              disabled={busy || target === ""}
              onClick={() => {
                if (change.gains && !asking) setAsking(true);
                else move();
              }}
              className={primary}
            >
              {busy ? es.journals.moving : asking ? es.journals.moveYes : es.journals.move}
            </button>
            <button type="button" onClick={close} className={button}>
              {es.journals.cancel}
            </button>
          </div>
        </div>
      )}
      <Problem error={error} />
    </div>
  );
}

/** "Nuevo día" dentro de un capítulo: propone el número que sigue. */
export function NewDayForm({ chapterId }: { chapterId: string }) {
  const { writer } = useNotebook();
  const router = useRouter();
  const pathname = usePathname();
  const { error, busy, run } = useSaved();
  const [title, setTitle] = useState<string | null>(null);
  if (!writer) return null;
  if (title === null) {
    return (
      <button
        type="button"
        onClick={() => setTitle(es.journals.dayName(writer.nextDay))}
        className={button}
      >
        + {es.journals.newDay}
      </button>
    );
  }
  return (
    <form
      aria-label={es.journals.newDay}
      onSubmit={(event) => {
        event.preventDefault();
        run(async () => {
          const outcome = await createJournalDay({
            worldSlug: writer.worldSlug,
            chapterId,
            title,
          });
          if (outcome.ok) {
            setTitle(null);
            const { sectionId, dayKey } = outcome;
            router.replace(
              `${pathname}?s=${sectionId}&d=${sectionId}:${dayKey}&n=${Date.now()}#s-${sectionId}`,
            );
          }
          return outcome;
        });
      }}
      className="flex w-full flex-wrap items-end gap-2"
    >
      <label className="flex min-w-40 flex-1 flex-col gap-1 text-xs">
        {es.journals.dayTitle}
        <input
          value={title}
          maxLength={200}
          required
          autoFocus
          onChange={(event) => setTitle(event.target.value)}
          className={field}
        />
      </label>
      <button type="submit" disabled={busy || !title.trim()} className={primary}>
        {busy ? es.journals.creating : es.journals.create}
      </button>
      <button type="button" onClick={() => setTitle(null)} className={button}>
        {es.journals.cancel}
      </button>
      <Problem error={error} />
    </form>
  );
}

/** "Nuevo capítulo": una sección más, que se reconoce como capítulo aunque esté vacía. */
export function NewChapterForm({
  worldSlug,
  participationId,
  nextNumber,
}: {
  worldSlug: string;
  participationId: string;
  nextNumber: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { error, busy, run } = useSaved();
  const [name, setName] = useState<string | null>(null);
  if (name === null) {
    return (
      <button type="button" onClick={() => setName("")} className={`${button} self-start`}>
        + {es.journals.newChapter}
      </button>
    );
  }
  return (
    <form
      aria-label={es.journals.newChapter}
      onSubmit={(event) => {
        event.preventDefault();
        run(async () => {
          const outcome = await createJournalChapter({
            worldSlug,
            participationId,
            title: chapterTitle(name, es.journals.chapterName(nextNumber)),
          });
          if (outcome.ok) {
            setName(null);
            router.replace(`${pathname}?d=${outcome.sectionId}:&n=${Date.now()}`);
          }
          return outcome;
        });
      }}
      className="flex flex-wrap items-end gap-2"
    >
      <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs">
        {es.journals.chapterNameLabel}
        <input
          value={name}
          maxLength={180}
          autoFocus
          onChange={(event) => setName(event.target.value)}
          placeholder={es.journals.chapterName(nextNumber)}
          className={field}
        />
      </label>
      <button type="submit" disabled={busy} className={primary}>
        {busy ? es.journals.creating : es.journals.create}
      </button>
      <button type="button" onClick={() => setName(null)} className={button}>
        {es.journals.cancel}
      </button>
      <Problem error={error} />
    </form>
  );
}
