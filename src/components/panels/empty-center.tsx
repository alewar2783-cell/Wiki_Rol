"use client";

import { es } from "@/i18n/es";
import type { Card } from "@/lib/panels/cards";
import type { TemplateRef } from "@/lib/panels/card-types";
import { CardThumb, KIND_ICONS } from "./card-icon";
import { NewPageButton } from "./home-parts";
import { useWorkspace } from "./workspace";

export type EmptyCreate = {
  worldId: string;
  templates: TemplateRef[];
};

// Las herramientas que el GM suele querer a mano, en este orden
const GM_KINDS = ["maps", "dungeons", "timeline", "calendar", "sheets", "graph"] as const;
// Lo más usado por un jugador, además de sus accesos
const PLAYER_KINDS = ["journal", "maps", "quests", "calendar", "timeline", "dungeons", "catalog"];
const PLAYER_MAX = 8;

/**
 * El centro sin ventanas. Todo sale de `cards`, la lista que el servidor ya filtró por lo que la persona ve:
 * nunca ofrece algo oculto.
 */
export function EmptyCenter({ create }: { create: EmptyCreate | null }) {
  const { cards, card, state, open, worldName, worldSlug, isGm } = useWorkspace();
  const manage = isGm && create !== null;

  const byKind = (kinds: readonly string[]) =>
    kinds.flatMap((kind) => cards.filter((one) => one.kind === kind && one.tool).slice(0, 1));
  const mine = state.shortcuts.flatMap((href) => {
    const found = card(href);
    return found ? [found] : [];
  });
  const tiles: Card[] = manage ? byKind(GM_KINDS) : [...mine, ...byKind(PLAYER_KINDS)];
  const unique = [...new Map(tiles.map((one) => [one.href, one])).values()].slice(
    0,
    manage ? GM_KINDS.length : PLAYER_MAX,
  );

  return (
    <section
      aria-label={es.panels.center.label}
      className="mx-auto flex min-h-full max-w-2xl flex-col items-center justify-center gap-6 py-10 text-center"
    >
      <div className="flex flex-col items-center gap-2">
        <p className="text-wiki-muted text-sm">{es.panels.center.youAreIn}</p>
        <h2 className="font-display text-wiki-title text-[28px] leading-tight font-bold">
          {worldName}
        </h2>
        {!manage && <p className="text-wiki-muted text-sm">{es.panels.center.playerHint}</p>}
      </div>
      {manage && create && (
        <div className="flex flex-col items-center">
          <NewPageButton worldId={create.worldId} templates={create.templates} />
        </div>
      )}
      <ul className={`grid gap-3 ${manage ? "grid-cols-3" : "grid-cols-3 sm:grid-cols-4"}`}>
        {unique.map((one) => {
          const Icon = KIND_ICONS[one.kind];
          return (
            <li key={one.href}>
              <button
                type="button"
                onClick={() => open(one.href)}
                className="hover:bg-wiki-hover rounded-wiki flex w-28 flex-col items-center gap-2 px-2 py-3"
              >
                <span className="bg-wiki-panel border-wiki-border grid size-14 place-items-center rounded-xl border">
                  {one.tool ? (
                    <Icon size={26} className="text-wiki-accent" />
                  ) : (
                    <CardThumb card={one} worldSlug={worldSlug} size={34} />
                  )}
                </span>
                <span className="font-display text-wiki-text line-clamp-2 text-[14.5px] leading-tight">
                  {one.title}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {unique.length === 0 && !manage && (
        <p className="text-wiki-muted text-sm">{es.panels.center.nothing}</p>
      )}
    </section>
  );
}
