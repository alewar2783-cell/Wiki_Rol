"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { PlusIcon } from "@/components/icons/plus";
import { RowsIcon } from "@/components/icons/rows";
import { SquaresFourIcon } from "@/components/icons/squares-four";
import { UserPlusIcon } from "@/components/icons/user-plus";
import { CreatePageForm } from "@/components/pages/create-page-form";
import { CardThumb } from "@/components/panels/card-icon";
import { es } from "@/i18n/es";
import type { PanelKind } from "@/lib/panels/routes";
import { type PeopleGroup, searchPeople } from "@/lib/people/people";
import { createUnassignedCharacter } from "@/server/actions/gm-characters";
import { PeopleView } from "./people-view";

const t = es.people;

type Create = {
  worldId: string;
  worldSlug: string;
  playthroughs: { id: string; label: string }[];
  currentPlaythroughId: string | null;
  /** Null: el mundo no tiene una carpeta de personajes donde dejarlo. */
  npc: {
    folderId: string;
    templates: { id: string; name: string; icon: string | null }[];
    templateId: string | undefined;
  } | null;
};

/** La pantalla Personajes: buscar, elegir tarjetas o lista y, para el GM, crear. */
export function PeopleScreen({
  groups,
  create,
  links,
}: {
  groups: PeopleGroup[];
  create: Create | null;
  links: { href: string; kind: PanelKind; title: string }[];
}) {
  const [query, setQuery] = useState("");
  const [asList, setAsList] = useState(false);
  const [creating, setCreating] = useState<"npc" | "character" | null>(null);
  const found = searchPeople(groups, query);
  const toggle = (what: "npc" | "character") => setCreating(creating === what ? null : what);

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-3">
        <h1 className="font-display text-wiki-title text-[34px] leading-[1.1] font-bold">
          {t.title}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t.search}
            aria-label={t.search}
            className="border-wiki-glass-line-strong bg-wiki-control placeholder:text-wiki-muted rounded-wiki h-11 w-full border px-3 text-sm md:h-[34px] pane-sm:w-60"
          />
          <div
            role="group"
            aria-label={t.viewLabel}
            className="border-wiki-glass-line rounded-wiki inline-flex gap-0.5 border p-[3px]"
          >
            {[
              { list: false, Icon: SquaresFourIcon, label: t.cards },
              { list: true, Icon: RowsIcon, label: t.list },
            ].map(({ list, Icon, label }) => (
              <button
                key={label}
                type="button"
                aria-pressed={asList === list}
                onClick={() => setAsList(list)}
                className="text-wiki-muted hover:text-wiki-text aria-pressed:bg-wiki-selected aria-pressed:text-wiki-text flex h-11 items-center gap-1.5 rounded-[calc(var(--wiki-radius)-3px)] px-2.5 text-[12.5px] font-bold md:h-[26px]"
              >
                <Icon size={15} /> {label}
              </button>
            ))}
          </div>
          {create && (
            <div className="flex gap-2 pane-sm:ml-auto">
              {create.npc && (
                <button
                  type="button"
                  aria-expanded={creating === "npc"}
                  onClick={() => toggle("npc")}
                  className="btn btn-sm max-md:h-11"
                >
                  <PlusIcon size={15} /> {t.newNpc}
                </button>
              )}
              {create.playthroughs.length > 0 && (
                <button
                  type="button"
                  aria-expanded={creating === "character"}
                  onClick={() => toggle("character")}
                  className="btn btn-primary btn-sm max-md:h-11"
                >
                  <UserPlusIcon size={15} /> {t.newCharacter}
                </button>
              )}
            </div>
          )}
        </div>
        {create && creating === "character" && (
          <NewCharacter create={create} onClose={() => setCreating(null)} />
        )}
        {create?.npc && creating === "npc" && (
          <section aria-label={t.newNpcTitle} className="wiki-glass max-w-md p-3">
            <h2 className="mb-1 px-2 font-bold">{t.newNpcTitle}</h2>
            <p className="text-wiki-muted mb-1 px-2 text-xs">{t.newNpcHint}</p>
            <CreatePageForm
              worldId={create.worldId}
              worldSlug={create.worldSlug}
              parentId={create.npc.folderId}
              label={t.newNpcTitle}
              templates={create.npc.templates}
              initialTemplateId={create.npc.templateId}
              startAs="page"
              onClose={() => setCreating(null)}
            />
          </section>
        )}
      </header>

      {found.length > 0 ? (
        <PeopleView groups={found} asList={asList} />
      ) : (
        <div className="text-wiki-muted py-8 text-center">
          <p className="text-wiki-text font-bold">{query.trim() ? t.noMatch : t.empty}</p>
          {query.trim() && <p className="text-sm">{t.noMatchHint}</p>}
        </div>
      )}

      {links.length > 0 && (
        <nav
          aria-label={t.more}
          className="border-wiki-glass-line flex flex-wrap gap-x-4 border-t pt-2"
        >
          {links.map((one) => (
            <Link
              key={one.href}
              href={one.href}
              className="text-wiki-muted hover:text-wiki-text flex min-h-11 items-center gap-2 text-sm md:min-h-8"
            >
              <CardThumb card={{ kind: one.kind }} worldSlug="" size={20} />
              {one.title}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}

const field =
  "border-wiki-glass-line-strong bg-wiki-control rounded-wiki h-11 border px-2.5 text-sm md:h-9";

function NewCharacter({ create, onClose }: { create: Create; onClose: () => void }) {
  const [state, action, pending] = useActionState(createUnassignedCharacter, { error: null });
  return (
    <form
      action={action}
      aria-label={es.gmCharacters.newCharacter}
      className="wiki-glass flex max-w-md flex-col gap-3 p-4"
    >
      <input type="hidden" name="worldSlug" value={create.worldSlug} />
      <h2 className="font-bold">{es.gmCharacters.newCharacter}</h2>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-wiki-muted">{es.gmCharacters.namePlaceholder}</span>
        <input name="name" required autoFocus maxLength={120} className={field} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-wiki-muted">{es.panels.selector.playthrough}</span>
        <select
          name="playthroughId"
          defaultValue={create.currentPlaythroughId ?? undefined}
          className={field}
        >
          {create.playthroughs.map((one) => (
            <option key={one.id} value={one.id}>
              {one.label}
            </option>
          ))}
        </select>
      </label>
      <p className="text-wiki-muted text-xs">{es.gmCharacters.newCharacterHint}</p>
      <p role="alert" className="text-wiki-danger text-xs empty:hidden">
        {state.error}
      </p>
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className="btn btn-primary max-md:h-11">
          {es.gmCharacters.add}
        </button>
        <button type="button" onClick={onClose} className="btn max-md:h-11">
          {es.savePoints.cancel}
        </button>
      </div>
    </form>
  );
}
