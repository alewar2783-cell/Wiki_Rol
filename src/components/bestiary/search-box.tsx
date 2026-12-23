"use client";

import { type KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import type { IconComponent } from "@/components/icons/icon";
import { ArrowLeftIcon } from "@/components/icons/arrow-left";
import { HammerIcon } from "@/components/icons/hammer";
import { InfoIcon } from "@/components/icons/info";
import { MagnifyingGlassIcon } from "@/components/icons/magnifying-glass";
import { PlusIcon } from "@/components/icons/plus";
import { PlusCircleIcon } from "@/components/icons/plus-circle";
import { ShuffleIcon } from "@/components/icons/shuffle";
import { Menu } from "@/components/shell/ui";
import { esBestiary } from "@/i18n/bestiary";
import { type Difficulty, DIFFICULTIES } from "@/lib/bestiary/difficulty";
import { randomRecipe } from "@/lib/bestiary/recipe";
import { type SearchOption, searchOptions } from "@/lib/bestiary/search";
import { KIND_PIECE_ICONS } from "./piece-icon";
import { useBestiary } from "./store";
import { Field, selectClass } from "./ui";

const t = esBestiary;

const optionIcon = (option: SearchOption): IconComponent => {
  switch (option.do) {
    case "build":
      return HammerIcon;
    case "add":
      return PlusCircleIcon;
    case "pick":
      return KIND_PIECE_ICONS[option.kind];
    case "create":
      return PlusIcon;
    case "none":
      return InfoIcon;
  }
};

/**
 * El buscador: elige una pieza, arma una criatura escrita entera o crea lo que no existe. En la galería, además, filtra
 * las tarjetas (`gallery`: qué se ve y cuál es la primera).
 */
export function SearchBox({
  gallery,
}: {
  gallery: { first: string | null; matches: number } | null;
}) {
  const store = useBestiary();
  const { lib, draft } = store;
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [builderText, setBuilderText] = useState("");
  const text = gallery ? store.filters.text : builderText;
  const setText = (value: string) =>
    gallery ? store.setFilters((current) => ({ ...current, text: value })) : setBuilderText(value);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(0);

  const matches = gallery?.matches ?? null;
  const options = useMemo(
    () => searchOptions(lib, draft.recipe, text, matches === null ? null : { matches }),
    [lib, draft.recipe, text, matches],
  );
  const active = Math.min(selected, Math.max(0, options.length - 1));
  const shown = open && text.trim() !== "" && !(gallery && options.length === 0);

  // «/» lleva al buscador, salvo que se esté escribiendo en otro lado
  useEffect(() => {
    const onSlash = (event: globalThis.KeyboardEvent) => {
      const at = event.target as Element | null;
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
      if (at?.closest?.("input, textarea, select, [contenteditable=true], dialog")) return;
      event.preventDefault();
      input.current?.focus();
    };
    document.addEventListener("keydown", onSlash);
    return () => document.removeEventListener("keydown", onSlash);
  }, []);

  const choose = (option: SearchOption | undefined) => {
    if (!option || option.do === "none") return;
    setOpen(false);
    setText("");
    switch (option.do) {
      case "build":
        return store.buildRecipe(option.read.recipe, option.read.count);
      case "add":
        return store.addRead(option.read);
      case "pick":
        return store.applyPiece(option.kind, option.id);
      case "create": {
        // Si además nombró una criatura, primero se arma esa y después se le pone lo nuevo
        const { recipe, count } = option.read;
        if (recipe.species) store.buildRecipe(recipe, count);
        const hasSpecies = recipe.species !== null || store.species !== undefined;
        return store.createPiece(
          option.kind,
          { name: option.name, ...(option.groupId && { groupId: option.groupId }) },
          { use: option.kind === "species" || hasSpecies, gearId: option.gearId },
        );
      }
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      if (options.length === 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setSelected((active + step + options.length) % options.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (options.length > 0) choose(options[active]);
      else if (gallery?.first && text.trim()) {
        setText("");
        store.pickSpecies(gallery.first);
      }
    } else if (event.key === "Escape" && shown) {
      event.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div className="flex gap-2">
      {!gallery && (
        <button type="button" onClick={() => store.go("gallery")} className="btn h-11 shrink-0">
          <ArrowLeftIcon size={18} />
          {t.gallery}
        </button>
      )}
      <div
        className="relative min-w-0 flex-1"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
        }}
      >
        <MagnifyingGlassIcon
          size={18}
          className="text-wiki-muted pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2"
        />
        <input
          ref={input}
          role="combobox"
          aria-label={t.search.label}
          aria-autocomplete="list"
          aria-expanded={shown}
          aria-controls={shown ? listId : undefined}
          aria-activedescendant={shown && options.length ? `${listId}-${active}` : undefined}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="go"
          placeholder={gallery ? t.search.gallery : t.search.builder}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setSelected(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className="border-wiki-glass-line-strong bg-wiki-glass-strong text-wiki-text placeholder:text-wiki-muted rounded-wiki h-11 w-full border pr-3 pl-10 text-base text-ellipsis"
        />
        {shown && (
          <div className="wiki-float bg-wiki-canvas absolute top-[calc(100%+4px)] left-0 z-40 max-h-[60dvh] w-[min(38rem,100%)] overflow-y-auto p-1.5">
            {options.length === 0 ? (
              <p className="text-wiki-muted px-2.5 py-2 text-sm">{t.search.nothing}</p>
            ) : (
              <div role="listbox" id={listId} aria-label={t.search.suggestions}>
                {options.map((option, index) => {
                  const Icon = optionIcon(option);
                  return (
                    <div
                      key={index}
                      id={`${listId}-${index}`}
                      role="option"
                      aria-selected={index === active}
                      aria-disabled={option.do === "none"}
                      // El foco se queda en el campo: el clic no lo saca
                      onPointerDown={(event) => event.preventDefault()}
                      onClick={() => choose(option)}
                      className="aria-selected:bg-wiki-selected hover:bg-wiki-hover flex min-h-11 cursor-pointer flex-wrap items-center gap-x-2.5 rounded px-2.5 py-1 text-[15px] aria-disabled:cursor-default md:min-h-9"
                    >
                      <Icon size={18} className="text-wiki-muted shrink-0" />
                      <span className="min-w-0 flex-1">{option.label}</span>
                      {option.note && (
                        <span className="text-wiki-muted pane-md:w-auto w-full pl-7 text-[13px]">
                          {option.note}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
      <Surprise />
    </div>
  );
}

function Surprise() {
  const { lib, draft, buildRecipe, notify } = useBestiary();
  const [typeId, setTypeId] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty | "">("");
  if (lib.species.length === 0) return null;
  return (
    <Menu
      label={t.surprise.button}
      align="right"
      keepOpen
      triggerClass="btn h-11 w-11 shrink-0 p-0 pane-lg:w-auto pane-lg:px-3"
      trigger={
        <>
          <ShuffleIcon size={18} />
          <span className="pane-lg:inline hidden">{t.surprise.button}</span>
        </>
      }
    >
      <div className="flex flex-col gap-3 p-2">
        <Field label={t.surprise.type}>
          <select
            className={selectClass}
            value={typeId}
            onChange={(event) => setTypeId(event.target.value)}
          >
            <option value="">{t.surprise.any}</option>
            {lib.type.map((type) => (
              <option key={type.id} value={type.id}>
                {type.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t.surprise.difficulty}>
          <select
            className={selectClass}
            value={difficulty}
            onChange={(event) => setDifficulty(event.target.value as Difficulty | "")}
          >
            <option value="">{t.surprise.any}</option>
            {DIFFICULTIES.map((level) => (
              <option key={level} value={level}>
                {t.difficulty[level]}
              </option>
            ))}
          </select>
        </Field>
        <button
          type="button"
          data-menu-close
          className="btn btn-primary"
          onClick={() => {
            const wanted = { typeId: typeId || null, difficulty: difficulty || null };
            const recipe = randomRecipe(lib, draft.party, wanted, Math.random);
            if (recipe) buildRecipe(recipe);
            else notify(t.surprise.none);
          }}
        >
          {t.surprise.go}
        </button>
      </div>
    </Menu>
  );
}
