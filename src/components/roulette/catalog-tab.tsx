"use client";

import { useMemo, useRef, useState } from "react";
import { TrashIcon } from "@/components/icons/trash";
import { UploadSimpleIcon } from "@/components/icons/upload-simple";
import { esRoulette } from "@/i18n/roulette";
import { type GameSkill, RANKS, type RouletteState } from "@/lib/roulette";
import { SkillRow } from "./skill-row";

const t = esRoulette;
const LIMIT = 120; // filas a la vez: con cientos, el celular se arrastra

const field =
  "border-wiki-glass-line bg-wiki-control rounded-wiki h-11 min-w-0 border px-3 text-base md:h-9 md:text-sm";

/** El catálogo del GM: buscar, sacar de la bolsa y cargar el archivo de la ruleta. */
export function CatalogTab({
  catalog,
  state,
  nameOf,
  busy,
  onOpen,
  onToggle,
  onLoad,
  onRemove,
}: {
  catalog: GameSkill[];
  state: RouletteState;
  nameOf: (participation: string | null) => string | null;
  busy: boolean;
  onOpen: (skill: GameSkill) => void;
  onToggle: (key: string) => void;
  onLoad: (file: File) => void;
  onRemove: (game: string) => void;
}) {
  const [text, setText] = useState("");
  const [rank, setRank] = useState("");
  const [game, setGame] = useState("");
  const [asking, setAsking] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const games = useMemo(() => [...new Set(catalog.map((skill) => skill.game))], [catalog]);
  const chosen = games.includes(game) ? game : "";
  const found = useMemo(() => {
    const plain = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    const needle = plain(text.trim());
    return catalog.filter(
      (skill) =>
        (!rank || skill.rank === rank) &&
        (!chosen || skill.game === chosen) &&
        (!needle ||
          plain(`${skill.name} ${skill.tags.join(" ")} ${skill.effect}`).includes(needle)),
    );
  }, [catalog, chosen, rank, text]);

  const load = (
    <>
      <button
        type="button"
        className={`btn min-h-11 md:min-h-0 ${catalog.length === 0 ? "btn-primary" : "md:ml-auto"}`}
        disabled={busy}
        onClick={() => input.current?.click()}
      >
        <UploadSimpleIcon size={16} />
        {t.catalog.load}
      </button>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        aria-label={t.catalog.load}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = ""; // se puede volver a elegir el mismo
          if (file) onLoad(file);
        }}
      />
    </>
  );
  if (catalog.length === 0) {
    return (
      <section className="wiki-glass flex flex-col items-center gap-4 p-8 text-center">
        <p className="text-wiki-muted max-w-md">{t.catalog.empty}</p>
        {load}
      </section>
    );
  }

  return (
    <section className="wiki-glass flex flex-col gap-2 p-3 md:p-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          aria-label={t.catalog.search}
          placeholder={t.catalog.searchHint}
          value={text}
          onChange={(event) => setText(event.target.value)}
          className={`${field} w-full md:w-72`}
        />
        <select
          aria-label={t.catalog.rank}
          value={rank}
          onChange={(event) => setRank(event.target.value)}
          className={`${field} flex-1 md:flex-none`}
        >
          <option value="">{t.catalog.allRanks}</option>
          {RANKS.map((one) => (
            <option key={one}>{one}</option>
          ))}
        </select>
        <select
          aria-label={t.catalog.game}
          value={chosen}
          onChange={(event) => {
            setGame(event.target.value);
            setAsking(false);
          }}
          className={`${field} flex-1 md:flex-none`}
        >
          <option value="">{t.catalog.allGames}</option>
          {games.map((one) => (
            <option key={one}>{one}</option>
          ))}
        </select>
        {chosen && (
          <button
            type="button"
            className="btn btn-danger min-h-11 md:min-h-0"
            disabled={busy}
            onClick={() => setAsking(true)}
          >
            <TrashIcon size={16} />
            {t.catalog.remove}
          </button>
        )}
        {load}
      </div>
      {asking && chosen && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <p className="min-w-52 flex-1">
            {t.catalog.removeQuestion(chosen, catalog.filter((one) => one.game === chosen).length)}
          </p>
          <button
            type="button"
            className="btn btn-danger min-h-11 md:min-h-0"
            onClick={() => {
              setAsking(false);
              onRemove(chosen);
            }}
          >
            {t.catalog.remove}
          </button>
          <button
            type="button"
            className="btn min-h-11 md:min-h-0"
            onClick={() => setAsking(false)}
          >
            {t.cancel}
          </button>
        </div>
      )}
      <p className="text-wiki-muted text-sm">{t.catalog.onlyYou}</p>
      <ul className="pane-lg:grid-cols-2 grid grid-cols-[minmax(0,1fr)] gap-x-8">
        {found.slice(0, LIMIT).map((skill) => {
          const out = state.session.out[skill.id];
          const owner = nameOf(state.owners[skill.id]?.participation ?? null);
          const note = !out
            ? [skill.game, skill.actionType].filter(Boolean).join(" · ")
            : out.reason === "manual"
              ? t.catalog.out
              : owner
                ? t.catalog.has(owner)
                : t.catalog.nobodyHas;
          return (
            <SkillRow
              key={skill.id}
              skill={skill}
              note={note}
              dimmed={!!out}
              onOpen={() => onOpen(skill)}
              action={
                out?.reason !== "drawn" && (
                  <button
                    type="button"
                    className="btn btn-sm min-h-11 md:min-h-0"
                    disabled={busy}
                    onClick={() => onToggle(skill.id)}
                  >
                    {out ? t.catalog.putBack : t.catalog.takeOut}
                  </button>
                )
              }
            />
          );
        })}
      </ul>
      {found.length > LIMIT && (
        <p className="text-wiki-muted text-sm">{t.catalog.more(found.length - LIMIT)}</p>
      )}
      {found.length === 0 && <p className="text-wiki-muted text-sm">{t.catalog.noMatch}</p>}
    </section>
  );
}
