"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MagnifyingGlassIcon } from "@/components/icons/magnifying-glass";
import { XIcon } from "@/components/icons/x";
import { IconButton } from "@/components/shell/ui";
import { es } from "@/i18n/es";
import { fold } from "@/lib/panels/sort";
import { CardThumb } from "./card-icon";
import { useWorkspace } from "./workspace";

const MAX_SHOWN = 60;

/** Elegir una tarjeta del mundo (para una pestaña o un acceso). */
export function CardPicker({
  title,
  onPick,
  onClose,
}: {
  title: string;
  onPick: (href: string) => void;
  onClose: () => void;
}) {
  const { cards, worldSlug } = useWorkspace();
  const [query, setQuery] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const needle = fold(query.trim());
  const found = cards.filter((card) => !needle || fold(card.title).includes(needle));

  return createPortal(
    <dialog
      ref={dialog}
      aria-label={title}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="bg-wiki-panel text-wiki-text border-wiki-border m-auto max-h-none w-[min(30rem,calc(100vw-1rem))] max-w-none rounded-lg border p-0 backdrop:bg-black/60"
    >
      <div className="flex max-h-[75dvh] flex-col p-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold">{title}</h2>
          <IconButton icon={XIcon} label={es.panels.close} onClick={onClose} />
        </div>
        <label className="bg-wiki-bg border-wiki-border/70 rounded-wiki text-wiki-muted my-2 flex h-11 shrink-0 items-center gap-2 border px-3">
          <MagnifyingGlassIcon size={16} />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={es.panels.filter}
            aria-label={es.panels.filterLabel}
            className="text-wiki-text placeholder:text-wiki-muted min-w-0 flex-1 bg-transparent outline-none"
          />
        </label>
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {found.slice(0, MAX_SHOWN).map((card) => (
            <li key={card.href}>
              <button
                type="button"
                onClick={() => onPick(card.href)}
                className="hover:bg-wiki-hover rounded-wiki flex min-h-12 w-full items-center gap-2.5 px-1 text-left"
              >
                <CardThumb card={card} worldSlug={worldSlug} size={36} />
                <span className="min-w-0 flex-1 truncate">{card.title}</span>
                <span className="text-wiki-muted shrink-0 pr-2 text-[12.5px]">
                  {es.panels.kinds[card.kind]}
                </span>
              </button>
            </li>
          ))}
          {found.length === 0 && (
            <li className="text-wiki-muted py-3 text-sm">{es.panels.noMatch(query.trim())}</li>
          )}
        </ul>
      </div>
    </dialog>,
    document.body,
  );
}
