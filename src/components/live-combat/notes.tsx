"use client";

import { inputClass } from "@/components/bestiary/ui";
import { EyeIcon } from "@/components/icons/eye";
import { EyeSlashIcon } from "@/components/icons/eye-slash";
import { TrashIcon } from "@/components/icons/trash";
import { IconButton } from "@/components/shell/ui";
import { esLiveCombat } from "@/i18n/live-combat";
import { addNote, get, MAX_NOTE, nameOf, removeNote, showNote } from "@/lib/live-combat/fight";
import type { Fight, PublicNote, SummaryNote, TurnNote } from "@/lib/live-combat/types";
import { SectionTitle } from "./parts";
import type { Commit } from "./use-live-combat";

const { notes: t, did } = esLiveCombat;

/**
 * Las notas del GM, por turno: lo que la app no pudo reflejar. Lo que quedó a medio escribir (`draft`) se guarda al pasar
 * el turno.
 */
export function TurnNotes({
  fight,
  commit,
  draft,
  onDraft,
}: {
  fight: Fight;
  commit: Commit;
  draft: string;
  onDraft: (text: string) => void;
}) {
  const all = fight.notes ?? [];
  const isNow = (one: TurnNote) => one.round === fight.round && one.who === fight.turn;
  const now = all.filter(isNow);
  const before = all.filter((one) => !isNow(one)).reverse();
  const row = (one: TurnNote, where: boolean) => {
    const c = get(fight, one.who);
    return (
      <li key={one.id} className="flex items-start gap-1 py-1.5">
        <p className="min-w-0 flex-1 text-sm whitespace-pre-wrap wrap-anywhere">
          {where && (
            <span className="text-wiki-muted block text-xs">
              {t.where(one.round, c ? nameOf(fight, c) : "")}
            </span>
          )}
          {one.text}
        </p>
        <IconButton
          icon={one.shown ? EyeIcon : EyeSlashIcon}
          label={one.shown ? t.hide : t.show}
          className={one.shown ? "text-wiki-link" : "text-wiki-gm"}
          iconSize={18}
          onClick={() => commit(did.showNote, (f) => showNote(f, one.id, !one.shown))}
        />
        <IconButton
          icon={TrashIcon}
          label={t.remove}
          iconSize={16}
          onClick={() => commit(did.removeNote, (f) => removeNote(f, one.id))}
        />
      </li>
    );
  };
  return (
    <section aria-label={t.title} className="border-wiki-line border-t pt-3">
      <SectionTitle className="mb-1.5">{t.title}</SectionTitle>
      {now.length > 0 && <ul className="mb-1.5">{now.map((one) => row(one, false))}</ul>}
      <textarea
        value={draft}
        rows={2}
        maxLength={MAX_NOTE}
        aria-label={t.write}
        placeholder={t.placeholder}
        onChange={(event) => onDraft(event.target.value)}
        className={`${inputClass} h-auto! w-full py-2`}
      />
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!draft.trim()}
          onClick={() => {
            commit(did.note, (f) => addNote(f, draft));
            onDraft("");
          }}
          className="btn btn-sm"
        >
          {t.save}
        </button>
        <span className="text-wiki-muted min-w-0 flex-1 text-xs">{t.hint}</span>
      </div>
      {before.length > 0 && (
        <details className="mt-1">
          <summary className="text-wiki-link flex min-h-9 cursor-pointer items-center text-sm">
            {t.before(before.length)}
          </summary>
          <ul className="divide-wiki-line divide-y">{before.map((one) => row(one, true))}</ul>
        </details>
      )}
    </section>
  );
}

/** Las notas de una pelea terminada, para el GM. */
export const PastNotes = ({ notes }: { notes: SummaryNote[] }) => (
  <ul className="flex flex-col gap-1.5 text-sm">
    {notes.map((one, index) => (
      <li key={index} className="whitespace-pre-wrap wrap-anywhere">
        <span className="text-wiki-muted block text-xs">{t.where(one.round, one.who)}</span>
        {one.text}
      </li>
    ))}
  </ul>
);

/** Las que el GM mostró, en la pantalla de los jugadores. */
export function PublicNotes({
  notes,
  className = "",
}: {
  notes: PublicNote[] | undefined;
  className?: string;
}) {
  if (!notes?.length) return null;
  return (
    <section className={`wiki-glass px-4 py-3 ${className}`}>
      <SectionTitle className="mb-1">{t.publicTitle}</SectionTitle>
      <ul className="flex flex-col gap-1.5">
        {notes.map((one, index) => (
          <li key={index} className="whitespace-pre-wrap wrap-anywhere">
            {one.who && <b>{one.who}: </b>}
            {one.text}
          </li>
        ))}
      </ul>
    </section>
  );
}
