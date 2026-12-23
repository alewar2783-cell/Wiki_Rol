"use client";

import { useState } from "react";
import { BookBookmarkIcon } from "@/components/icons/book-bookmark";
import { esCombat } from "@/i18n/combat";
import type { SavedFight } from "@/lib/combat/saved-fights";
import { buttonClass, panelClass } from "./sim-ui";

type SavedViewProps = {
  saved: SavedFight[];
  onOpen: (fight: SavedFight) => void;
  onReplay: (fight: SavedFight) => void;
  onRemove: (id: string) => void;
};

const dateFormat = new Intl.DateTimeFormat("es", { dateStyle: "medium" });

/** Las peleas guardadas en este navegador: abrirlas, volver a correrlas o borrarlas. */
export function SavedView({ saved, onOpen, onReplay, onRemove }: SavedViewProps) {
  const t = esCombat.saved;
  // Borrar pide un segundo clic
  const [confirming, setConfirming] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-wiki-muted text-sm">
        {t.local} {saved.length > 0 && t.openHint}
      </p>
      {saved.length === 0 ? (
        <p className="text-wiki-muted text-sm">{t.empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {saved.map((fight) => (
            <li key={fight.id} className={`${panelClass} pane-md:flex-row pane-md:items-center`}>
              <BookBookmarkIcon size={18} aria-hidden className="text-wiki-muted shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{fight.name}</p>
                <p className="text-wiki-muted text-xs">
                  {fight.result ?? t.setupOnly} · {dateFormat.format(fight.savedAt)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={buttonClass}
                  aria-label={t.openLabel(fight.name)}
                  onClick={() => onOpen(fight)}
                >
                  {t.open}
                </button>
                {fight.seed !== null && (
                  <button
                    type="button"
                    className={buttonClass}
                    aria-label={t.replayLabel(fight.name)}
                    onClick={() => onReplay(fight)}
                  >
                    {t.replay}
                  </button>
                )}
                <button
                  type="button"
                  className={`${buttonClass} text-wiki-danger`}
                  aria-label={(confirming === fight.id ? t.confirmRemoveLabel : t.removeLabel)(
                    fight.name,
                  )}
                  onBlur={() => setConfirming(null)}
                  onClick={(event) => {
                    if (confirming === fight.id) return onRemove(fight.id);
                    // (Safari no enfoca los botones al tocarlos)
                    event.currentTarget.focus();
                    setConfirming(fight.id);
                  }}
                >
                  {confirming === fight.id ? t.confirmRemove : t.remove}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
