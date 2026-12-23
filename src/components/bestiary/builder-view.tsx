"use client";

import { type ReactNode, useState } from "react";
import { CaretDownIcon } from "@/components/icons/caret-down";
import { CaretRightIcon } from "@/components/icons/caret-right";
import { EraserIcon } from "@/components/icons/eraser";
import { PlusIcon } from "@/components/icons/plus";
import { PuzzlePieceIcon } from "@/components/icons/puzzle-piece";
import { es } from "@/i18n/es";
import { esBestiary } from "@/i18n/bestiary";
import { byId, gearChanges, gearName } from "@/lib/bestiary/calc";
import { hasGear, isTouched, toggleAbility, toggleGear, toggleMod } from "@/lib/bestiary/recipe";
import type { Change, Library, Piece } from "@/lib/bestiary/types";
import { formatNumber, lowerFirst, signed } from "@/lib/bestiary/words";
import { PieceIcon } from "./piece-icon";
import { ResultPanel } from "./result-panel";
import { SearchBox } from "./search-box";
import { useBestiary } from "./store";
import { Chip, PlusChip, quietChipClass } from "./ui";

const t = esBestiary;
const MANY_MODS = 8;
const MANY_ABILITIES = 6;

export const changeText = ({ stat, op, value }: Change) =>
  `${lowerFirst(t.stats[stat])} ${
    op === "mul"
      ? `×${formatNumber(value)}`
      : op === "set"
        ? `= ${formatNumber(value)}`
        : signed(value)
  }`;
export const changesText = (changes: readonly Change[]) => changes.map(changeText).join(", ");

/** Los grupos con sus piezas, más las que quedaron sueltas. */
export const grouped = <T, G extends { id: string }>(
  groups: readonly G[],
  list: readonly T[],
  groupOf: (one: T) => string | null,
): { group: G | null; list: T[] }[] => [
  ...groups.map((group) => ({ group, list: list.filter((one) => groupOf(one) === group.id) })),
  { group: null, list: list.filter((one) => !byId(groups, groupOf(one))) },
];

/** El armador: elegir criatura, sumarle piezas y ver el resultado en vivo. */
export function BuilderView() {
  const { ready, species } = useBestiary();
  return (
    <div className="flex flex-col gap-3">
      <SearchBox gallery={null} />
      {ready ? (
        // Ancho: criaturas, opciones y resultado. Medio: sin la lista (se cambia desde «Cambiar»). Angosto: una columna y el
        // resultado pegado abajo
        <div className="pane-duo:grid-cols-[minmax(0,1fr)_18rem] pane-duo:grid-rows-[auto_1fr] pane-lg:grid-cols-[minmax(0,1fr)_20rem] pane-xl:grid-cols-[12.5rem_minmax(0,1fr)_22rem] pane-xl:grid-rows-none grid grid-cols-1 items-start gap-3">
          <Creatures />
          <div className="wiki-glass pane-lg:p-4 min-w-0 p-3">
            {species ? <Options species={species} /> : <PickFirst />}
          </div>
          <ResultPanel />
        </div>
      ) : (
        <p className="text-wiki-muted">{es.panel.loading}</p>
      )}
    </div>
  );
}

function Creatures() {
  const { lib, species, pickSpecies, createPiece } = useBestiary();
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const [open, setOpen] = useState(false);
  const shown = lib.species.filter((one) => !one.hidden);
  const toggle = (id: string) =>
    setClosed((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  return (
    <section
      aria-label={t.builder.creatures}
      className="wiki-glass pane-xl:sticky pane-xl:top-0  pane-xl:max-h-[calc(100dvh-13.25rem)] pane-xl:overflow-y-auto  min-w-0 p-2"
    >
      {species && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="pane-xl:hidden flex min-h-11 w-full items-center justify-between gap-3 px-2 text-left"
        >
          <b className="truncate text-lg">{species.name}</b>
          <span className="text-wiki-link text-sm font-semibold">
            {open ? t.close : t.builder.change}
          </span>
        </button>
      )}
      <div className={`pane-xl:block ${species && !open ? "hidden" : ""}`}>
        {grouped(lib.type, shown, (one) => one.typeId).map(({ group: type, list }) => {
          if (list.length === 0) return null;
          const id = type?.id ?? "none";
          const isClosed = closed.has(id);
          return (
            <div key={id}>
              <button
                type="button"
                aria-expanded={!isClosed}
                onClick={() => toggle(id)}
                className="text-wiki-muted hover:text-wiki-text flex min-h-11 w-full items-center gap-2 px-2 text-left text-[13px] font-semibold md:min-h-8"
              >
                <PieceIcon name={type?.icon} kind="type" size={16} />
                <span className="flex-1">{type?.name ?? t.noType}</span>
                {isClosed ? <CaretRightIcon size={12} /> : <CaretDownIcon size={12} />}
              </button>
              {!isClosed && (
                <div className="pane-xl:block grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-1 pb-1.5">
                  {list.map((one) => (
                    <button
                      key={one.id}
                      type="button"
                      aria-pressed={species?.id === one.id}
                      onClick={() => {
                        setOpen(false);
                        pickSpecies(one.id);
                      }}
                      className="aria-pressed:bg-wiki-selected aria-pressed:text-wiki-text bg-wiki-control pane-xl:bg-transparent pane-xl:text-left pane-xl:pl-8 text-wiki-soft hover:bg-wiki-hover hover:text-wiki-text rounded-wiki min-h-11 w-full truncate px-2 text-center text-[15px] aria-pressed:font-bold md:min-h-8"
                    >
                      {one.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        <button
          type="button"
          className="btn btn-quiet btn-sm"
          onClick={() => createPiece("species", {}, { use: true })}
        >
          <PlusIcon size={14} />
          {t.builder.newSpecies}
        </button>
      </div>
    </section>
  );
}

function PickFirst() {
  const { draft, nameOf, buildRecipe, lib } = useBestiary();
  const recents = draft.recents.filter((one) => byId(lib.species, one.species));
  return (
    <>
      <div className="flex flex-col items-center gap-1.5 px-4 py-10 text-center">
        <PuzzlePieceIcon size={30} className="text-wiki-muted" />
        <h2 className="text-lg font-bold">
          {draft.recipe.species || isTouched(draft.recipe) ? t.builder.missing : t.builder.empty}
        </h2>
        <p className="text-wiki-muted text-sm">{t.builder.emptyHint}</p>
      </div>
      {recents.length > 0 && (
        <Row title={t.builder.recents}>
          {recents.map((recipe, index) => (
            <Chip key={index} onClick={() => buildRecipe(recipe)}>
              {nameOf(recipe)}
            </Chip>
          ))}
        </Row>
      )}
    </>
  );
}

function Row({
  title,
  note,
  action,
  children,
}: {
  title: string;
  note?: string | undefined;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      role="group"
      aria-label={title}
      className="border-wiki-line pane-lg:grid-cols-[6rem_minmax(0,1fr)] grid grid-cols-1 gap-x-3 gap-y-1.5 border-t py-3 first:border-t-0 first:pt-0"
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-wiki-soft pane-lg:pt-1.5 text-sm font-bold">
          {title}
          {note && (
            <small className="text-wiki-muted pane-lg:ml-0 pane-lg:block ml-1.5 font-normal">
              {note}
            </small>
          )}
        </h2>
        {action}
      </div>
      <div className="flex flex-wrap content-start items-center gap-1.5">{children}</div>
    </div>
  );
}

function Options({ species }: { species: Piece<"species"> }) {
  const store = useBestiary();
  const { lib, draft, setRecipe, createPiece } = store;
  const { recipe } = draft;
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const toggleRow = (id: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const abilities = lib.ability.filter(
    (one) =>
      !species.abilities.includes(one.id) && (!one.hidden || recipe.abilities.includes(one.id)),
  );
  const allAbilities = expanded.has("abilities") || abilities.length <= MANY_ABILITIES;

  return (
    <>
      {isTouched(recipe) && (
        <div className="mb-1 flex justify-end">
          <button
            type="button"
            title={t.builder.cleanHint}
            className="btn btn-quiet btn-sm"
            onClick={store.cleanRecipe}
          >
            <EraserIcon size={16} />
            {t.builder.clean}
          </button>
        </div>
      )}
      {grouped(lib.group, lib.modifier, (mod) => mod.groupId).map(({ group, list }) => {
        const mods = list.filter((mod) => !mod.hidden || recipe.mods.includes(mod.id));
        if (!group && mods.length === 0) return null;
        const id = group?.id ?? "none";
        const all = expanded.has(id) || mods.length <= MANY_MODS;
        const visible = all
          ? mods
          : mods.filter((mod, i) => i < MANY_MODS - 1 || recipe.mods.includes(mod.id));
        return (
          <Row
            key={id}
            title={group?.name ?? t.noGroup}
            note={group?.single ? undefined : t.builder.asMany}
          >
            {visible.map((mod) => (
              <Chip
                key={mod.id}
                pressed={recipe.mods.includes(mod.id)}
                title={[changesText(mod.changes), mod.rule].filter(Boolean).join(". ")}
                onClick={() => setRecipe((current) => toggleMod(lib, current, mod.id))}
              >
                {mod.name}
              </Chip>
            ))}
            {!all && (
              <button type="button" className={quietChipClass} onClick={() => toggleRow(id)}>
                {t.builder.seeAll}
              </button>
            )}
            {group && (
              <PlusChip
                label={t.builder.newModifier(lowerFirst(group.name))}
                onClick={() => createPiece("modifier", { groupId: group.id })}
              />
            )}
          </Row>
        );
      })}

      <GearRow open={expanded.has("gear")} onToggle={() => toggleRow("gear")} />

      <Row title={t.builder.abilities}>
        {abilities
          .filter((one, i) => allAbilities || i < 4 || recipe.abilities.includes(one.id))
          .map((one) => (
            <Chip
              key={one.id}
              pressed={recipe.abilities.includes(one.id)}
              title={one.text}
              onClick={() => setRecipe((current) => toggleAbility(current, one.id))}
            >
              {one.name}
            </Chip>
          ))}
        {abilities.length > MANY_ABILITIES && (
          <button type="button" className={quietChipClass} onClick={() => toggleRow("abilities")}>
            {allAbilities ? t.builder.seeLess : t.builder.seeAbilities(abilities.length)}
          </button>
        )}
        <PlusChip label={t.builder.newAbility} onClick={() => createPiece("ability")} />
      </Row>
    </>
  );
}

/** Los combos a la vista (los que marca cada pieza) y los que estén puestos. */
const gearInSight = (lib: Library, worn: [string, string][]): [string, string][] => {
  const pairs = lib.gear
    .filter((gear) => !gear.hidden)
    .flatMap((gear) =>
      gear.common
        .filter((id) => byId(lib.material, id)?.hidden === false)
        .map((id): [string, string] => [gear.id, id]),
    );
  const extra = worn.filter(
    ([gear, material]) =>
      byId(lib.gear, gear) &&
      byId(lib.material, material) &&
      !pairs.some((pair) => pair[0] === gear && pair[1] === material),
  );
  return [...pairs, ...extra];
};

function GearRow({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const { lib, draft, setRecipe, createPiece } = useBestiary();
  const { recipe } = draft;
  const chip = (gear: Piece<"gear">, material: Piece<"material">, short = false) => (
    <Chip
      key={`${gear.id} ${material.id}`}
      pressed={hasGear(recipe, gear.id, material.id)}
      title={changesText(gearChanges(gear, material))}
      label={gearName(gear, material)}
      onClick={() => setRecipe((current) => toggleGear(current, gear.id, material.id))}
    >
      {short ? lowerFirst(material.name) : gearName(gear, material)}
    </Chip>
  );
  return (
    <Row title={t.builder.gear}>
      {!open &&
        gearInSight(lib, recipe.gear).map(([gearId, materialId]) =>
          chip(byId(lib.gear, gearId)!, byId(lib.material, materialId)!),
        )}
      {open && (
        <div className="flex w-full flex-col gap-1.5">
          {lib.gear
            .filter((gear) => !gear.hidden)
            .map((gear) => (
              <div
                key={gear.id}
                className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-2 text-sm"
              >
                <span className="text-wiki-soft">{t.builder.of(gear.name)}</span>
                <div className="flex flex-wrap gap-1.5">
                  {lib.material
                    .filter((one) => !one.hidden)
                    .map((material) => chip(gear, material, true))}
                </div>
              </div>
            ))}
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              className="btn btn-quiet btn-sm"
              onClick={() => createPiece("gear")}
            >
              <PlusIcon size={14} />
              {t.builder.newGear}
            </button>
            <button
              type="button"
              className="btn btn-quiet btn-sm"
              onClick={() => createPiece("material")}
            >
              <PlusIcon size={14} />
              {t.builder.newMaterial}
            </button>
          </div>
        </div>
      )}
      <button type="button" aria-expanded={open} className={quietChipClass} onClick={onToggle}>
        {open ? t.builder.seeLess : t.builder.allGear}
      </button>
    </Row>
  );
}
