"use client";

import { XIcon } from "@/components/icons/x";
import { PushPinIcon } from "@/components/icons/push-pin";
import { useEffect, useState } from "react";
import { es } from "@/i18n/es";
import { loadReminders, saveReminders } from "@/server/actions/sheet-prefs";
import { FoldCard } from "./fold-card";

// Recordatorios del jugador («1 punto de inspiración»). Se guardan en la base, por ficha; los ven
// solo el dueño y el GM. Un compañero no recibe nada, así que para él la tarjeta no aparece.

export function Reminders({
  worldSlug,
  sheetId,
  canEdit,
  folded,
  onToggle,
}: {
  worldSlug: string;
  sheetId: string;
  canEdit: boolean;
  folded: boolean;
  onToggle: () => void;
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

  return (
    <FoldCard
      title={t.title}
      icon={<PushPinIcon size={14} aria-hidden />}
      folded={folded}
      onToggle={onToggle}
    >
      {list.length === 0 && <p className="text-wiki-muted text-sm">{t.empty}</p>}
      <ul className="flex flex-col gap-1">
        {list.map((item, index) => (
          <li key={`${index}-${item}`} className="flex items-start gap-2 text-sm">
            <span className="min-w-0 flex-1 break-words">{item}</span>
            {canEdit && (
              <button
                type="button"
                aria-label={t.remove(item)}
                onClick={() => void save(list.filter((_, i) => i !== index))}
                className="text-wiki-muted hover:text-wiki-text p-0.5"
              >
                <XIcon size={12} aria-hidden />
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
            className="border-wiki-border bg-wiki-bg rounded-wiki min-w-0 flex-1 border px-2 py-1 text-sm"
          />
          <button
            type="submit"
            className="border-wiki-border hover:bg-wiki-hover rounded-wiki border px-2 py-1 text-sm"
          >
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
