"use client";

import { XIcon } from "@/components/icons/x";
import { PushPinIcon } from "@/components/icons/push-pin";
import { StarIcon } from "@/components/icons/star";
import { StarFillIcon } from "@/components/icons/star-fill";
import { useEffect, useState } from "react";
import { es } from "@/i18n/es";
import { loadReminders, saveReminders } from "@/server/actions/sheet-prefs";
import { FoldCard } from "./fold-card";

// Recordatorios del jugador («1 punto de inspiración»). Se guardan en la base, por ficha; los ven
// solo el dueño y el GM. Un compañero no recibe nada, así que para él la tarjeta no aparece.

const NONE: readonly string[] = [];

export function Reminders({
  worldSlug,
  sheetId,
  canEdit,
  folded,
  onToggle,
  starred = NONE,
  onStarred,
}: {
  worldSlug: string;
  sheetId: string;
  canEdit: boolean;
  folded: boolean;
  onToggle: () => void;
  /** Los destacados, por su texto: van primero. */
  starred?: readonly string[];
  /** Nulo si no se puede destacar (o todavía no se leyó lo guardado). */
  onStarred: ((starred: string[]) => void) | null;
}) {
  const t = es.sheets.reminders;
  const [list, setList] = useState<string[] | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void loadReminders({ worldSlug, sheetId }).then((outcome) => {
      if (alive && outcome.ok) setList(outcome.reminders);
    });
    return () => {
      alive = false;
    };
  }, [worldSlug, sheetId]);

  if (list === null || (!canEdit && list.length === 0)) return null;

  const save = async (next: string[]) => {
    const before = list;
    setList(next);
    setError(null);
    const outcome = await saveReminders({ worldSlug, sheetId, reminders: next });
    if (!outcome.ok) {
      setList(before);
      setError(outcome.error);
    }
  };

  const rows = list.map((item, index) => ({ item, index, star: starred.includes(item) }));
  const ordered = [...rows.filter((row) => row.star), ...rows.filter((row) => !row.star)];
  const toggleStar = (item: string) =>
    onStarred?.(
      starred.includes(item)
        ? starred.filter((one) => one !== item)
        : // De paso se olvidan los que ya no están en la lista
          [...starred.filter((one) => list.includes(one)), item],
    );

  return (
    <FoldCard
      title={t.title}
      icon={<PushPinIcon size={16} aria-hidden />}
      folded={folded}
      onToggle={onToggle}
    >
      {list.length === 0 && <p className="text-wiki-muted text-[13.5px]">{t.empty}</p>}
      <ul className="flex flex-col gap-px empty:hidden">
        {ordered.map(({ item, index, star }) => (
          <li
            key={`${index}-${item}`}
            className={`flex items-center gap-1 rounded-lg py-0.5 pl-1 text-[13.5px] ${
              star ? "bg-wiki-accent-tint font-semibold" : "hover:bg-wiki-hover"
            }`}
          >
            {onStarred && (
              <button
                type="button"
                aria-pressed={star}
                aria-label={star ? t.unstar(item) : t.star(item)}
                onClick={() => toggleStar(item)}
                className={`grid size-[26px] shrink-0 place-items-center pointer-coarse:size-11 ${
                  star ? "text-wiki-accent" : "text-wiki-muted hover:text-wiki-accent"
                }`}
              >
                {star ? <StarFillIcon size={14} aria-hidden /> : <StarIcon size={14} aria-hidden />}
              </button>
            )}
            <span className="min-w-0 flex-1 break-words">{item}</span>
            {canEdit && (
              <button
                type="button"
                aria-label={t.remove(item)}
                onClick={() => void save(list.filter((_, i) => i !== index))}
                className="text-wiki-muted hover:text-wiki-text grid size-[26px] shrink-0 place-items-center pointer-coarse:size-11"
              >
                <XIcon size={13} aria-hidden />
              </button>
            )}
          </li>
        ))}
      </ul>
      {canEdit && (
        <form
          className="flex gap-1"
          onSubmit={(event) => {
            event.preventDefault();
            const value = text.trim();
            if (!value || list.length >= 30) return;
            setText("");
            void save([...list, value]);
          }}
        >
          <input
            value={text}
            maxLength={200}
            onChange={(event) => setText(event.target.value)}
            aria-label={t.placeholder}
            placeholder={t.placeholder}
            className="border-wiki-glass-line bg-wiki-bg/45 focus:border-wiki-focus rounded-wiki h-8 min-w-0 flex-1 border px-2.5 text-[13.5px] pointer-coarse:h-11"
          />
          <button type="submit" className="btn btn-sm h-8">
            {t.add}
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
    </FoldCard>
  );
}
