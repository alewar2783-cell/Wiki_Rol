"use client";

import { useMemo } from "react";
import { PlusIcon } from "@/components/icons/plus";
import { StarIcon } from "@/components/icons/star";
import { StarFillIcon } from "@/components/icons/star-fill";
import { XIcon } from "@/components/icons/x";
import { esBestiary } from "@/i18n/bestiary";
import { byId } from "@/lib/bestiary/calc";
import { type Difficulty, DIFFICULTIES } from "@/lib/bestiary/difficulty";
import {
  aloneDifficulty,
  type GalleryFilters,
  galleryOf,
  hasFilters,
  NO_FILTERS,
} from "@/lib/bestiary/gallery";
import { isTouched } from "@/lib/bestiary/recipe";
import type { Piece } from "@/lib/bestiary/types";
import { formatNumber } from "@/lib/bestiary/words";
import { Cover, PieceIcon } from "./piece-icon";
import { PieceMenu } from "./piece-menu";
import { SearchBox } from "./search-box";
import { useBestiary } from "./store";
import { Chip, DifficultyTag } from "./ui";

const t = esBestiary;

export const cardClass =
  "border-wiki-glass-line bg-wiki-control focus-within:border-(--wiki-focus) hover:border-(--wiki-focus) relative flex min-w-0 flex-col rounded-wiki-panel border";
export const cardButtonClass =
  "flex w-full flex-1 flex-col rounded-[inherit] text-left focus-visible:-outline-offset-2";
export const coverClass = "aspect-[16/11] w-full rounded-t-[calc(var(--wiki-radius-panel)-1px)]";
export const cardGrid = "grid grid-cols-[repeat(auto-fill,minmax(min(10rem,100%),1fr))] gap-3";

/** La portada: las especies en tarjetas, con filtros. */
export function GalleryView() {
  const store = useBestiary();
  const { lib, filters, draft } = store;
  const result = useMemo(
    () => galleryOf(lib, filters, draft.party, draft.usedAt),
    [lib, filters, draft.party, draft.usedAt],
  );
  if (lib.species.length === 0 && !hasFilters(filters)) return <EmptyBestiary />;

  const filtered = hasFilters(filters);
  const total = DIFFICULTIES.reduce((sum, level) => sum + result.counts[level], 0);
  const nothing =
    filters.difficulty && total > 0
      ? t.filters.noDifficulty(t.characters(1))
      : filters.starred
        ? t.filters.noStarred
        : t.filters.none;

  return (
    <div className="flex flex-col gap-3">
      <SearchBox
        gallery={{ first: result.species[0]?.id ?? null, matches: result.species.length }}
      />
      <Filters counts={result.counts} />
      <Resume />
      {filtered && (
        <div className="text-wiki-soft flex flex-wrap items-center gap-2 text-sm">
          <span role="status">
            {result.species.length ? t.species(result.species.length) : nothing}
          </span>
          <button
            type="button"
            className="btn btn-quiet btn-sm"
            onClick={() => store.setFilters({ ...NO_FILTERS, sort: filters.sort })}
          >
            <XIcon size={14} />
            {t.filters.clear}
          </button>
        </div>
      )}
      <ul className={cardGrid}>
        {result.species.map((one) => (
          <SpeciesCard key={one.id} species={one} />
        ))}
        <li className="flex">
          <button
            type="button"
            onClick={() => store.createPiece("species", {}, { use: false })}
            className="border-wiki-glass-line-strong text-wiki-muted hover:text-wiki-text rounded-wiki-panel flex min-h-40 w-full flex-col items-center justify-center gap-2 border border-dashed font-semibold hover:border-(--wiki-focus)"
          >
            <PlusIcon size={28} />
            {t.card.newSpecies}
          </button>
        </li>
      </ul>
    </div>
  );
}

export const speciesCardId = (id: string) => `bestiary-species-${id}`;

function SpeciesCard({ species }: { species: Piece<"species"> }) {
  const { lib, worldSlug, draft, pickSpecies, flagPiece } = useBestiary();
  const { stats, starred, name } = species;
  const Star = starred ? StarFillIcon : StarIcon;
  return (
    <li className={cardClass}>
      <button
        type="button"
        id={speciesCardId(species.id)}
        onClick={() => pickSpecies(species.id)}
        className={cardButtonClass}
      >
        <Cover lib={lib} worldSlug={worldSlug} species={species} className={coverClass} />
        <span className="flex w-full flex-col gap-0.5 px-3 pt-2 pb-2.5">
          <span className="font-display line-clamp-3 text-lg leading-tight font-bold break-words">
            {name}
          </span>
          <span className="text-wiki-muted text-[13px]">
            {byId(lib.type, species.typeId)?.name ?? t.noType}
          </span>
          {species.description && (
            <span className="text-wiki-soft line-clamp-2 text-[13px] leading-snug">
              {species.description}
            </span>
          )}
          <span className="text-wiki-soft pane-lg:text-[13px] text-xs whitespace-nowrap tabular-nums">
            {t.card.numbers(
              formatNumber(stats.hp),
              formatNumber(Math.max(stats.dmg, stats.dmgD, stats.dmgM)),
            )}
          </span>
        </span>
      </button>
      <DifficultyTag
        level={aloneDifficulty(lib, species.id, draft.party)}
        title={t.card.difficultyHint}
        className="pointer-events-none absolute top-2 left-2"
      />
      <button
        type="button"
        aria-pressed={starred}
        aria-label={t.card.star(name)}
        title={starred ? t.card.starOff : t.card.starOn}
        onClick={() => flagPiece(species, { starred: !starred })}
        className="aria-pressed:text-wiki-accent text-wiki-soft hover:text-wiki-text rounded-wiki absolute top-1 right-1 grid size-11 place-items-center bg-[color-mix(in_srgb,var(--wiki-canvas)_70%,transparent)] md:size-9"
      >
        <Star size={18} />
      </button>
      <div className="absolute right-1 bottom-1">
        <PieceMenu piece={species} up />
      </div>
    </li>
  );
}

const pillSelect =
  "border-wiki-glass-line-strong bg-wiki-panel text-wiki-soft hover:border-(--wiki-focus) data-on:border-wiki-accent data-on:text-wiki-accent h-11 shrink-0 cursor-pointer rounded-full border px-3 text-base font-semibold md:h-[34px] md:text-sm";

function Filters({ counts }: { counts: Record<Difficulty, number> }) {
  const { lib, filters, setFilters } = useBestiary();
  const set = (change: Partial<GalleryFilters>) =>
    setFilters((current) => ({ ...current, ...change }));
  const orphans = lib.species.some((one) => !byId(lib.type, one.typeId));
  return (
    <div
      role="group"
      aria-label={t.filters.label}
      // En angosto se desliza de costado, sin cortar el borde del panel
      className="pane-lg:mx-0 pane-lg:flex-wrap pane-lg:overflow-visible pane-lg:p-0 -mx-4 flex items-center gap-1.5 overflow-x-auto px-4 py-0.5"
    >
      <Chip pressed={!filters.typeId} onClick={() => set({ typeId: null })}>
        {t.filters.all}
      </Chip>
      {lib.type.map((type) => (
        <Chip
          key={type.id}
          pressed={filters.typeId === type.id}
          onClick={() => set({ typeId: type.id })}
        >
          <PieceIcon name={type.icon} kind="type" size={16} />
          {type.name}
        </Chip>
      ))}
      {orphans && (
        <Chip pressed={filters.typeId === "none"} onClick={() => set({ typeId: "none" })}>
          {t.noType}
        </Chip>
      )}
      <span aria-hidden className="bg-wiki-glass-line-strong mx-1 h-5 w-px shrink-0" />
      <Chip pressed={filters.starred} onClick={() => set({ starred: !filters.starred })}>
        <StarIcon size={16} />
        {t.filters.starred}
      </Chip>
      <select
        aria-label={t.filters.difficulty}
        data-on={filters.difficulty ? "" : undefined}
        className={pillSelect}
        value={filters.difficulty ?? ""}
        onChange={(event) => set({ difficulty: (event.target.value || null) as Difficulty | null })}
      >
        <option value="">{t.filters.difficultyAll}</option>
        {DIFFICULTIES.map((level) => (
          <option key={level} value={level}>
            {`${t.difficulty[level]} (${counts[level]})`}
          </option>
        ))}
      </select>
      <select
        aria-label={t.filters.origin}
        data-on={filters.origin ? "" : undefined}
        className={pillSelect}
        value={filters.origin ?? ""}
        onChange={(event) =>
          set({ origin: (event.target.value || null) as GalleryFilters["origin"] })
        }
      >
        <option value="">{t.filters.originAll}</option>
        <option value="mine">{t.filters.mine}</option>
        <option value="base">{t.filters.base}</option>
      </select>
      <select
        aria-label={t.filters.sort}
        className={`${pillSelect} pane-lg:ml-auto`}
        value={filters.sort}
        onChange={(event) => set({ sort: event.target.value as GalleryFilters["sort"] })}
      >
        <option value="name">{t.filters.byName}</option>
        <option value="difficulty">{t.filters.byDifficulty}</option>
        <option value="recent">{t.filters.byRecent}</option>
      </select>
    </div>
  );
}

/** Lo que quedó a medio armar: volver a la galería no lo pierde. */
function Resume() {
  const store = useBestiary();
  const { draft, beast, ready } = store;
  const inGroup = draft.group.items.reduce((sum, one) => sum + one.count, 0);
  const unfinished = beast !== null && isTouched(draft.recipe);
  if (!ready || (!unfinished && inGroup === 0)) return null;
  return (
    <div className="border-wiki-glass-line-strong rounded-wiki-panel flex flex-wrap items-center gap-2 border py-2 pr-2.5 pl-3.5">
      <p className="min-w-40 flex-1 leading-snug">
        <b className="block">
          {unfinished ? beast.name : draft.group.name || t.result.groupNoName}
        </b>
        <span className="text-wiki-muted text-[13px]">
          {unfinished ? t.resume.text : t.resume.group(t.creatures(inGroup))}
        </span>
      </p>
      {unfinished ? (
        <>
          <button type="button" className="btn btn-sm" onClick={store.showBuilder}>
            {t.resume.go}
          </button>
          <button type="button" className="btn btn-quiet btn-sm" onClick={store.restart}>
            {t.resume.restart}
          </button>
        </>
      ) : (
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => {
            store.setResultTab("group");
            store.setSheetOpen(true);
            store.go("build");
          }}
        >
          {t.resume.seeGroup}
        </button>
      )}
    </div>
  );
}

function EmptyBestiary() {
  const { loadBase, createPiece, busy } = useBestiary();
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-14 text-center">
      <PieceIcon name="paw-print" kind="species" size={40} className="text-wiki-muted" />
      <h2 className="text-xl font-bold">{t.start.title}</h2>
      <p className="text-wiki-soft max-w-prose">{t.start.text}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" className="btn btn-primary btn-lg" disabled={busy} onClick={loadBase}>
          {busy ? t.start.loading : t.start.button}
        </button>
        <button
          type="button"
          className="btn btn-lg"
          onClick={() => createPiece("species", {}, { use: false })}
        >
          {t.start.own}
        </button>
      </div>
    </div>
  );
}
