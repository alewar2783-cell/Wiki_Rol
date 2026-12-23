"use client";

import { type ReactNode, useMemo } from "react";
import { CopyIcon } from "@/components/icons/copy";
import { DotsThreeIcon } from "@/components/icons/dots-three";
import { ListIcon } from "@/components/icons/list";
import { PawPrintIcon } from "@/components/icons/paw-print";
import { SquaresFourIcon } from "@/components/icons/squares-four";
import { SwordIcon } from "@/components/icons/sword";
import { TrashIcon } from "@/components/icons/trash";
import { UsersThreeIcon } from "@/components/icons/users-three";
import { IconButton, Menu, MenuOption } from "@/components/shell/ui";
import { esBestiary } from "@/i18n/bestiary";
import { byId, gearName, gearOf, modsOf } from "@/lib/bestiary/calc";
import { difficultyOf } from "@/lib/bestiary/difficulty";
import type { GroupItem, Library, Recipe } from "@/lib/bestiary/types";
import { cardButtonClass, cardClass, cardGrid, coverClass } from "./gallery-view";
import { Cover } from "./piece-icon";
import { useBestiary } from "./store";
import { DifficultyTag } from "./ui";

const t = esBestiary;

/** «Araña · Gigante · Arco de hierro»: de qué está hecha. */
export const partsOf = (lib: Library, recipe: Recipe): string =>
  [
    byId(lib.species, recipe.species)?.name ?? t.saved.missingSpecies,
    ...modsOf(lib, recipe).map((mod) => mod.name),
    ...gearOf(lib, recipe).map((one) => gearName(one.gear, one.material)),
    ...recipe.abilities.flatMap((id) => byId(lib.ability, id)?.name ?? []),
    ...(Object.keys(recipe.adjust).length > 0 ? [t.saved.byHand] : []),
  ].join(" · ");

type Entry = {
  id: string;
  kind: "combo" | "group";
  name: string;
  text: string;
  items: GroupItem[];
};

/** Mis combinaciones: los grupos y las criaturas guardadas, en tarjetas o en lista. */
export function SavedView() {
  const store = useBestiary();
  const { lib, saved, draft, setDraft, describeItems, nameOf } = store;
  const groups = saved.groups.map((one): Entry => ({
    id: one.id,
    kind: "group",
    name: one.name,
    text: describeItems(one.items),
    items: one.items,
  }));
  const combos = saved.combos.map(({ id, recipe }): Entry => ({
    id,
    kind: "combo",
    name: nameOf(recipe),
    text: partsOf(lib, recipe),
    items: [{ recipe, count: 1 }],
  }));
  const asList = draft.savedAsList;
  const section = (title: string, empty: string, entries: Entry[], action?: ReactNode) => (
    <section aria-label={title} className="flex flex-col gap-2">
      <div className="flex min-h-9 items-center justify-between">
        <h2 className="text-lg font-bold">{title}</h2>
        {action}
      </div>
      {entries.length === 0 ? (
        <p className="text-wiki-muted text-sm">{empty}</p>
      ) : (
        <ul className={asList ? "border-wiki-line border-t" : cardGrid}>
          {entries.map((entry) =>
            asList ? <Line key={entry.id} entry={entry} /> : <Card key={entry.id} entry={entry} />,
          )}
        </ul>
      )}
    </section>
  );
  return (
    <div className="flex flex-col gap-6">
      {section(
        t.saved.groups,
        t.saved.noGroups,
        groups,
        <IconButton
          icon={asList ? SquaresFourIcon : ListIcon}
          label={asList ? t.saved.asCards : t.saved.asList}
          onClick={() => setDraft(() => ({ savedAsList: !asList }))}
        />,
      )}
      {section(t.saved.combos, t.saved.noCombos, combos)}
    </div>
  );
}

function useEntry(entry: Entry) {
  const store = useBestiary();
  const { lib, draft } = store;
  const level = useMemo(
    () => difficultyOf(lib, entry.items, draft.party),
    [lib, entry.items, draft.party],
  );
  const complete = entry.items.some((one) => byId(lib.species, one.recipe.species));
  const open = () =>
    entry.kind === "combo" ? store.openCombo(entry.id) : store.openGroup(entry.id);
  return { level, complete, open };
}

function EntryMenu({ entry, complete, up }: { entry: Entry; complete: boolean; up?: boolean }) {
  const store = useBestiary();
  return (
    <Menu
      label={t.moreFor(entry.name)}
      trigger={<DotsThreeIcon size={20} />}
      align="right"
      up={up ?? false}
    >
      {store.canSimulate && complete && (
        <MenuOption icon={SwordIcon} onClick={() => store.askSimulate(entry.items)}>
          {t.result.simulate}
        </MenuOption>
      )}
      {entry.kind === "combo" && complete && (
        <>
          <MenuOption icon={UsersThreeIcon} onClick={() => store.addComboToGroup(entry.id)}>
            {t.result.addToGroup}
          </MenuOption>
          <MenuOption
            icon={PawPrintIcon}
            onClick={() => store.convertToSpecies(entry.items[0]!.recipe)}
          >
            {t.result.toSpecies}
          </MenuOption>
        </>
      )}
      <MenuOption icon={CopyIcon} onClick={() => store.duplicateSaved(entry.kind, entry.id)}>
        {t.saved.duplicate}
      </MenuOption>
      <MenuOption icon={TrashIcon} onClick={() => store.removeSaved(entry.id)}>
        {t.saved.delete}
      </MenuOption>
    </Menu>
  );
}

function Card({ entry }: { entry: Entry }) {
  const { lib, worldSlug } = useBestiary();
  const { level, complete, open } = useEntry(entry);
  const covers = entry.items.slice(0, 3);
  return (
    <li className={cardClass}>
      <button type="button" onClick={open} className={cardButtonClass}>
        <span className={`flex gap-px overflow-hidden ${coverClass}`}>
          {covers.map((item, index) => (
            <Cover
              key={index}
              lib={lib}
              worldSlug={worldSlug}
              species={byId(lib.species, item.recipe.species)}
              iconSize={covers.length > 1 ? 38 : 60}
              className="h-full min-w-0 flex-1"
            >
              {entry.kind === "group" && (
                <b className="bg-wiki-canvas text-wiki-text absolute right-1.5 bottom-1.5 rounded px-1.5 text-xs">
                  ×{item.count}
                </b>
              )}
            </Cover>
          ))}
        </span>
        <span className="flex w-full flex-col gap-0.5 px-3 pt-2 pb-2.5">
          <span className="font-display line-clamp-3 text-lg leading-tight font-bold break-words">
            {entry.name}
          </span>
          <span className="text-wiki-muted line-clamp-2 min-h-9 pr-9 text-[13px] leading-snug">
            {entry.text}
          </span>
        </span>
      </button>
      {complete && (
        <DifficultyTag level={level} className="pointer-events-none absolute top-2 left-2" />
      )}
      <div className="absolute right-1 bottom-1">
        <EntryMenu entry={entry} complete={complete} up />
      </div>
    </li>
  );
}

function Line({ entry }: { entry: Entry }) {
  const { level, complete, open } = useEntry(entry);
  return (
    <li className="border-wiki-line flex items-center gap-2 border-b py-1">
      <button
        type="button"
        onClick={open}
        aria-label={t.saved.useNamed(entry.name)}
        className="hover:bg-wiki-hover rounded-wiki min-h-11 min-w-0 flex-1 px-2 text-left"
      >
        <b className="block truncate">{entry.name}</b>
        <span className="text-wiki-muted block truncate text-[13px]">{entry.text}</span>
      </button>
      {complete && <DifficultyTag level={level} />}
      <EntryMenu entry={entry} complete={complete} />
    </li>
  );
}
