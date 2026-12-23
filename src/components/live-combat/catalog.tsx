"use client";

import { type ReactNode, useDeferredValue, useMemo, useRef, useState } from "react";
import { inputClass } from "@/components/bestiary/ui";
import { MagnifyingGlassIcon } from "@/components/icons/magnifying-glass";
import { PlusIcon } from "@/components/icons/plus";
import { UsersThreeIcon } from "@/components/icons/users-three";
import { esLiveCombat } from "@/i18n/live-combat";
import { toneStyle } from "@/components/bestiary/piece-icon";
import { readText } from "@/lib/bestiary/read-text";
import { emptyRecipe, type Library, type Saved } from "@/lib/bestiary/types";
import { plain } from "@/lib/bestiary/words";
import type { FighterInput } from "@/lib/live-combat/fight";
import { fromRecipe, fromScratch } from "@/lib/live-combat/from-app";
import { loadFighter } from "@/server/actions/live-combat";
import type { RosterEntry } from "@/server/queries/combat";
import { Avatar, digits, SectionTitle, whole } from "./parts";

const t = esLiveCombat.setup;

export type Incoming = { fighter: FighterInput; count: number };
type Entry = {
  key: string;
  name: string;
  note: string;
  look: { icon: string | null; tone: number } | null;
  get: () => Incoming[];
};

const entryOf = (key: string, fighter: FighterInput, count = 1): Entry => ({
  key,
  name: fighter.name,
  note: (count > 1 ? `${t.several(count)} · ` : "") + t.hpMax(fighter.hpMax),
  look: { icon: fighter.icon ?? null, tone: fighter.tone ?? 8 },
  get: () => [{ fighter, count }],
});

/** De dónde salen los enemigos: el bestiario, lo guardado, las mini-fichas y los sumados a mano. */
export function Catalog({
  worldSlug,
  lib,
  saved,
  roster,
  onAdd,
  autoFocus = false,
}: {
  worldSlug: string;
  lib: Library;
  saved: Saved;
  roster: RosterEntry[];
  onAdd: (incoming: Incoming[]) => void;
  autoFocus?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const wanted = useDeferredValue(query).trim();

  const all = useMemo(() => {
    const groups = saved.groups.flatMap((group): Entry[] => {
      const items = group.items.flatMap(({ recipe, count }) => {
        const fighter = fromRecipe(lib, recipe);
        return fighter ? [{ fighter, count }] : [];
      });
      if (items.length === 0) return [];
      return [
        {
          key: `g:${group.id}`,
          name: group.name,
          note: items.map(({ fighter, count }) => `${count} × ${fighter.name}`).join(" + "),
          look: null,
          get: () => items,
        },
      ];
    });
    const combos = saved.combos.flatMap((combo) => {
      const fighter = fromRecipe(lib, combo.recipe);
      return fighter ? [entryOf(`c:${combo.id}`, fighter)] : [];
    });
    const species = lib.species
      .filter((one) => !one.hidden)
      .flatMap((one) => {
        const fighter = fromRecipe(lib, emptyRecipe(one.id));
        return fighter ? [{ ...entryOf(`s:${one.id}`, fighter), id: one.id }] : [];
      });
    return { groups, combos, species };
  }, [lib, saved]);

  const { written, groups, combos, minis, species } = useMemo(() => {
    const has = (name: string) => !wanted || plain(name).includes(plain(wanted));
    const read = wanted ? readText(lib, wanted) : null;
    const typed = read?.recipe.species && read.leftovers.length === 0 ? read : null;
    // Solo suma algo si lo escrito dice más que el nombre de la especie: «3 lobos», «lobo gigante»
    const more =
      typed &&
      (typed.count > 1 ||
        typed.recipe.mods.length + typed.recipe.gear.length + typed.recipe.abilities.length > 0);
    const fighter = more ? fromRecipe(lib, typed.recipe) : null;
    return {
      written: fighter ? [entryOf("t", fighter, typed?.count)] : [],
      groups: all.groups.filter((one) => has(one.name)),
      combos: all.combos.filter((one) => has(one.name)),
      minis: roster.filter((one) => has(one.name)),
      species: all.species.filter((one) => has(one.name) || one.id === read?.recipe.species),
    };
  }, [all, lib, roster, wanted]);

  const add = (entry: Entry) => {
    setError(null);
    onAdd(entry.get());
  };
  const addMini = async (one: RosterEntry) => {
    setError(null);
    setLoading(one.sheetId);
    const read = await loadFighter({ worldSlug, sheetId: one.sheetId }).catch(() => null);
    setLoading(null);
    if (read?.ok) onAdd([{ fighter: read.fighter, count: 1 }]);
    else setError(read?.error ?? esLiveCombat.errors.load);
  };
  const addFirst = () => {
    const first = [...written, ...groups, ...combos][0];
    if (first) add(first);
    else if (minis[0]) void addMini(minis[0]);
    else if (species[0]) add(species[0]);
  };

  const cards = (entries: Entry[]) =>
    entries.map((one) => (
      <Card
        key={one.key}
        name={one.name}
        note={one.note}
        look={one.look}
        onClick={() => add(one)}
      />
    ));
  const nothing = written.length + groups.length + combos.length + minis.length + species.length;

  return (
    <div className="flex flex-col gap-3">
      <label className="relative flex items-center">
        <MagnifyingGlassIcon size={18} className="text-wiki-muted absolute left-3" />
        <input
          data-autofocus={autoFocus || undefined}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || !query.trim()) return;
            event.preventDefault();
            addFirst();
          }}
          autoComplete="off"
          spellCheck={false}
          placeholder={t.placeholder}
          aria-label={t.search}
          className={`${inputClass} pl-10 md:h-11`}
        />
      </label>
      {error && (
        <p role="alert" className="text-wiki-danger text-sm">
          {error}
        </p>
      )}
      {written.length > 0 && <Group title={t.written}>{cards(written)}</Group>}
      {groups.length > 0 && <Group title={t.groups}>{cards(groups)}</Group>}
      {combos.length + minis.length > 0 && (
        <Group title={t.combos}>
          {cards(combos)}
          {minis.map((one) => (
            <Card
              key={one.sheetId}
              name={one.name}
              note={one.kind === "model" ? t.model : t.mini}
              look={{ icon: null, tone: 8 }}
              busy={loading === one.sheetId}
              onClick={() => void addMini(one)}
            />
          ))}
        </Group>
      )}
      {species.length > 0 && <Group title={t.bestiary}>{cards(species)}</Group>}
      {nothing === 0 && (
        <p className="text-wiki-muted text-sm">{wanted ? t.nothing : t.emptyBestiary}</p>
      )}
      <ByHand onAdd={onAdd} />
    </div>
  );
}

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <SectionTitle className="mb-1.5">{title}</SectionTitle>
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,11.5rem),1fr))] gap-1.5">
      {children}
    </div>
  </section>
);

function Card({
  name,
  note,
  look,
  busy = false,
  onClick,
}: {
  name: string;
  note: string;
  look: Entry["look"];
  busy?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={onClick}
      className="border-wiki-glass-line bg-wiki-control flex min-h-13 min-w-0 items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left hover:border-(--wiki-focus) disabled:opacity-50"
    >
      {look ? (
        <Avatar of={{ name, ...look }} />
      ) : (
        <span
          style={toneStyle(8)}
          className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-[color-mix(in_srgb,var(--tone)_20%,var(--wiki-canvas))] text-(--tone)"
        >
          <UsersThreeIcon size={20} />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <b className="block text-sm leading-tight">{name}</b>
        <small className="text-wiki-muted block text-xs">{note}</small>
      </span>
      <PlusIcon size={15} className="text-wiki-muted shrink-0" />
    </button>
  );
}

function ByHand({ onAdd }: { onAdd: (incoming: Incoming[]) => void }) {
  const [name, setName] = useState("");
  const [hp, setHp] = useState("");
  const nameBox = useRef<HTMLInputElement>(null);
  const hpBox = useRef<HTMLInputElement>(null);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!name.trim()) return nameBox.current?.focus();
        const points = whole(hp);
        if (!points) return hpBox.current?.focus();
        onAdd([{ fighter: fromScratch(name.trim(), points), count: 1 }]);
        setName("");
        setHp("");
        nameBox.current?.focus();
      }}
    >
      <SectionTitle className="mb-1.5">{t.byHand}</SectionTitle>
      <div className="grid max-w-md grid-cols-[minmax(0,1fr)_5rem_auto] gap-1.5">
        <input
          ref={nameBox}
          value={name}
          maxLength={60}
          onChange={(event) => setName(event.target.value)}
          placeholder={t.name}
          aria-label={t.name}
          className={inputClass}
        />
        <input
          ref={hpBox}
          value={hp}
          inputMode="numeric"
          onChange={(event) => setHp(digits(event.target.value))}
          placeholder={esLiveCombat.hp}
          aria-label={esLiveCombat.hp}
          className={`${inputClass} text-center font-bold`}
        />
        <button type="submit" className="btn max-md:h-11">
          {t.add}
        </button>
      </div>
    </form>
  );
}
