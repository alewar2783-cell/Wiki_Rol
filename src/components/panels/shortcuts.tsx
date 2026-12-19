"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowDownIcon } from "@/components/icons/arrow-down";
import { ArrowUpIcon } from "@/components/icons/arrow-up";
import { PlusIcon } from "@/components/icons/plus";
import { XIcon } from "@/components/icons/x";
import { IconButton } from "@/components/shell/ui";
import { es } from "@/i18n/es";
import { cardFromDrag, dragsCard } from "@/lib/panels/drag";
import { moveItem } from "@/lib/panels/workspace";
import { CardThumb } from "./card-icon";
import { CardPicker } from "./card-picker";
import { CardRow } from "./card-row";
import { useWorkspace } from "./workspace";

/** Los accesos: lo que cada uno quiere tener a mano. Se suman desde el menú de un panel, con el botón o arrastrando. */
export function Shortcuts() {
  const { state, update, card, addShortcut } = useWorkspace();
  const [editing, setEditing] = useState(false);
  const [picking, setPicking] = useState(false);
  // Lo que dejó de verse (o se borró) no aparece, pero conserva su lugar por si vuelve
  const items = state.shortcuts.flatMap((href, index) => {
    const found = card(href);
    return found ? [{ href, index, card: found }] : [];
  });
  const move = (from: number, to: number | undefined) => {
    if (to === undefined) return;
    update((before) => ({ ...before, shortcuts: moveItem(before.shortcuts, from, to) }));
  };

  return (
    <div
      className="flex flex-1 flex-col gap-1"
      onDragOver={(event) => {
        if (dragsCard(event)) event.preventDefault();
      }}
      onDrop={(event) => {
        const href = cardFromDrag(event);
        if (!href) return;
        event.preventDefault();
        addShortcut(href);
      }}
    >
      <div className="flex min-h-9 items-center justify-between">
        <p className="text-wiki-muted text-sm">
          {editing ? es.panels.shortcutsEditing : es.panels.shortcutsHint}
        </p>
        {items.length > 0 && (
          <button
            type="button"
            onClick={() => setEditing((current) => !current)}
            className="bg-wiki-hover rounded-wiki min-h-10 px-3 text-sm font-semibold md:min-h-8"
          >
            {editing ? es.panels.done : es.panels.edit}
          </button>
        )}
      </div>
      {items.length === 0 && (
        <p className="text-wiki-muted py-2 text-sm">{es.panels.shortcutsEmpty}</p>
      )}
      {items.map(({ href, index, card: one }, position) => (
        <CardRow
          key={href}
          card={one}
          plain
          end={
            editing && (
              <span className="flex">
                <IconButton
                  icon={ArrowUpIcon}
                  label={es.panels.moveUp(one.title)}
                  small
                  iconSize={16}
                  disabled={position === 0}
                  onClick={() => move(index, items[position - 1]?.index)}
                />
                <IconButton
                  icon={ArrowDownIcon}
                  label={es.panels.moveDown(one.title)}
                  small
                  iconSize={16}
                  disabled={position === items.length - 1}
                  onClick={() => move(index, items[position + 1]?.index)}
                />
                <IconButton
                  icon={XIcon}
                  label={es.panels.removeShortcut(one.title)}
                  small
                  iconSize={16}
                  onClick={() =>
                    update((before) => ({
                      ...before,
                      shortcuts: before.shortcuts.filter((other) => other !== href),
                    }))
                  }
                />
              </span>
            )
          }
        />
      ))}
      <button
        type="button"
        onClick={() => setPicking(true)}
        className="bg-wiki-hover rounded-wiki mt-2 flex min-h-11 items-center gap-2 self-start px-3 font-semibold md:min-h-9"
      >
        <PlusIcon size={16} /> {es.panels.addOne}
      </button>
      {picking && (
        <CardPicker
          title={es.panels.addOne}
          onPick={(href) => {
            addShortcut(href);
            setPicking(false);
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  );
}

/** Los accesos con la columna achicada: solo sus imágenes. */
export function ShortcutStrip() {
  const { state, card, worldSlug } = useWorkspace();
  return state.shortcuts.map((href) => {
    const found = card(href);
    return (
      found && (
        <Link
          key={href}
          href={found.href}
          aria-label={found.title}
          title={found.title}
          className="hover:bg-wiki-hover rounded-wiki p-1"
        >
          <CardThumb card={found} worldSlug={worldSlug} size={32} />
        </Link>
      )
    );
  });
}
