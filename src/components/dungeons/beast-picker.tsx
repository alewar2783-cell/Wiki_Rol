"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { PawPrintIcon } from "@/components/icons/paw-print";
import { XIcon } from "@/components/icons/x";
import { es } from "@/i18n/es";
import { esDungeons } from "@/i18n/dungeons";
import { calculate } from "@/lib/bestiary/calc";
import type { Recipe } from "@/lib/bestiary/types";
import { beastChoices, type Shelf } from "@/lib/dungeons/beast-choices";
import { loadBeastShelf } from "@/server/actions/dungeon-fight";

const t = esDungeons.beast;

/** Qué criatura del bestiario es un pin de enemigo. El bestiario se pide recién al abrir el formulario. */
export function BeastPicker({
  worldSlug,
  value,
  disabled,
  onPick,
}: {
  worldSlug: string;
  value: Recipe | null;
  disabled: boolean;
  onPick: (recipe: Recipe | null) => void;
}) {
  const [shelf, setShelf] = useState<Shelf | "loading" | "failed">("loading");
  const [query, setQuery] = useState("");
  useEffect(() => {
    let stop = false;
    void loadBeastShelf(worldSlug)
      .catch(() => null)
      .then((read) => {
        if (!stop) setShelf(read?.ok ? read : "failed");
      });
    return () => {
      stop = true;
    };
  }, [worldSlug]);
  const ready = typeof shelf === "object" ? shelf : null;
  const choices = useMemo(() => (ready ? beastChoices(ready, query) : []), [ready, query]);
  const chosen = ready && value ? calculate(ready.lib, value) : null;

  return (
    <div data-pin-beast="" className="flex flex-col gap-1.5">
      <p className="text-wiki-muted text-xs tracking-wide uppercase">{t.title}</p>
      {shelf === "loading" && <p className="text-wiki-muted text-xs">{es.panel.loading}</p>}
      {shelf === "failed" && <p className="text-wiki-warning text-xs">{t.failed}</p>}
      {ready && value && (
        <p className="border-wiki-border rounded-wiki flex items-center gap-2 border px-2 py-1 text-sm">
          <PawPrintIcon size={16} aria-hidden />
          <span data-pin-beast-name="" className="min-w-0 flex-1">
            {chosen ? t.chosen(chosen.name, chosen.stats.hp.value) : t.gone}
          </span>
          <button
            type="button"
            disabled={disabled}
            aria-label={t.clear}
            title={t.clear}
            onClick={() => onPick(null)}
            className="hover:bg-wiki-canvas rounded-wiki p-1"
          >
            <XIcon size={14} aria-hidden />
          </button>
        </p>
      )}
      {ready && !value && ready.lib.species.length === 0 && (
        <p className="text-wiki-muted text-xs">{t.empty}</p>
      )}
      {ready && !value && ready.lib.species.length > 0 && (
        <>
          <input
            value={query}
            disabled={disabled}
            autoComplete="off"
            spellCheck={false}
            aria-label={t.search}
            placeholder={t.placeholder}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              // Enter elige la primera; no guarda el pin
              if (event.key !== "Enter") return;
              event.preventDefault();
              const first = query.trim() ? choices[0] : undefined;
              if (first) onPick(first.recipe);
            }}
            className="border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-sm"
          />
          <ul className="flex flex-wrap gap-1">
            {choices.map(({ key, recipe, beast }) => (
              <li key={key}>
                <button
                  type="button"
                  disabled={disabled}
                  title={t.hp(beast.stats.hp.value)}
                  onClick={() => onPick(recipe)}
                  className="border-wiki-border bg-wiki-bg hover:bg-wiki-canvas rounded-wiki border px-2 py-1 text-sm"
                >
                  {beast.name}
                </button>
              </li>
            ))}
          </ul>
          <p className="text-wiki-muted text-xs">{choices.length === 0 ? t.nothing : t.hint}</p>
        </>
      )}
      <Link href={`/w/${worldSlug}/bestiario`} className="text-wiki-link text-xs hover:underline">
        {t.open}
      </Link>
    </div>
  );
}
