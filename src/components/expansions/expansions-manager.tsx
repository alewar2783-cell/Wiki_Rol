"use client";

import { EyeIcon } from "@/components/icons/eye";
import { PuzzlePieceIcon } from "@/components/icons/puzzle-piece";
import { TrashIcon } from "@/components/icons/trash";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import {
  createExpansion,
  deleteExpansion,
  revealExpansionPages,
  setCampaignExpansion,
  setPlaythroughExpansion,
  updateExpansion,
} from "@/server/actions/expansions";
import type { ExpansionAdmin } from "@/server/queries/expansions";

const inputClass = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-2 py-1 text-sm";

type Campaign = { id: string; name: string; playthroughs: { id: string; name: string }[] };

// Ajustes del mundo: expansiones (EXP-01, EXP-03). Para cada una, en qué campañas está
// habilitada y, dentro de ellas, en qué partidas está activa. Todo es de una en una (X-04, X-06).
export function ExpansionsManager({
  worldId,
  expansions,
  campaigns,
}: {
  worldId: string;
  expansions: ExpansionAdmin[];
  campaigns: Campaign[];
}) {
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<{ error: string | null; count?: number }>) =>
    startTransition(async () => {
      const result = await action();
      setMessage(
        result.error
          ? { error: true, text: result.error }
          : result.count !== undefined
            ? { error: false, text: es.expansions.revealed(result.count) }
            : null,
      );
    });

  return (
    <div className={`flex flex-col gap-4 ${pending ? "opacity-70" : ""}`}>
      {expansions.length === 0 && <p className="text-wiki-muted text-sm">{es.expansions.empty}</p>}
      {expansions.map((expansion) => (
        <article
          key={expansion.id}
          aria-label={expansion.name}
          className="border-wiki-border rounded-wiki flex flex-col gap-3 border p-3"
        >
          <div className="flex flex-wrap items-center gap-2">
            <input
              key={`icon-${expansion.icon ?? ""}`}
              defaultValue={expansion.icon ?? ""}
              maxLength={16}
              aria-label={es.expansions.iconLabel}
              onBlur={(event) =>
                event.target.value !== (expansion.icon ?? "") &&
                run(() => updateExpansion(expansion.id, { icon: event.target.value }))
              }
              className={`${inputClass} w-12 text-center`}
            />
            <input
              key={`name-${expansion.name}`}
              defaultValue={expansion.name}
              maxLength={80}
              aria-label={es.expansions.nameLabel}
              onBlur={(event) =>
                event.target.value.trim() &&
                event.target.value !== expansion.name &&
                run(() => updateExpansion(expansion.id, { name: event.target.value }))
              }
              className={`${inputClass} flex-1 font-bold`}
            />
            <button
              type="button"
              aria-label={`${es.expansions.deleteLabel}: ${expansion.name}`}
              onClick={() =>
                window.confirm(es.expansions.delete(expansion.name)) &&
                run(() => deleteExpansion(expansion.id))
              }
              className="text-wiki-muted hover:text-wiki-danger"
            >
              <TrashIcon size={14} />
            </button>
          </div>
          <textarea
            key={`description-${expansion.description ?? ""}`}
            defaultValue={expansion.description ?? ""}
            maxLength={1000}
            rows={2}
            placeholder={es.expansions.descriptionLabel}
            aria-label={es.expansions.descriptionLabel}
            onBlur={(event) =>
              event.target.value !== (expansion.description ?? "") &&
              run(() => updateExpansion(expansion.id, { description: event.target.value }))
            }
            className={inputClass}
          />
          <ul className="flex flex-col gap-2 text-sm">
            {campaigns.map((campaign) => {
              const enabled = expansion.campaignIds.includes(campaign.id);
              return (
                <li key={campaign.id} className="flex flex-col gap-1">
                  <label className="flex items-center gap-2 font-bold">
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={(event) =>
                        run(() =>
                          setCampaignExpansion({
                            worldId,
                            campaignId: campaign.id,
                            expansionId: expansion.id,
                            enabled: event.target.checked,
                          }),
                        )
                      }
                      className="accent-wiki-accent"
                    />
                    {campaign.name}
                    <span className="text-wiki-muted text-xs font-normal">
                      {es.expansions.enabledIn}
                    </span>
                  </label>
                  {enabled && (
                    <ul className="flex flex-col gap-1 pl-6">
                      {campaign.playthroughs.map((playthrough) => {
                        const active = expansion.activePlaythroughIds.includes(playthrough.id);
                        const paused = expansion.inactivePlaythroughIds.includes(playthrough.id);
                        return (
                          <li key={playthrough.id}>
                            <label className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={active}
                                onChange={(event) =>
                                  run(() =>
                                    setPlaythroughExpansion({
                                      worldId,
                                      playthroughId: playthrough.id,
                                      expansionId: expansion.id,
                                      active: event.target.checked,
                                    }),
                                  )
                                }
                                className="accent-wiki-accent"
                              />
                              {playthrough.name}
                              <span className="text-wiki-muted text-xs">
                                {active
                                  ? es.expansions.activeIn
                                  : paused
                                    ? es.expansions.deactivated
                                    : ""}
                              </span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
          {expansion.activePlaythroughIds.length > 0 && (
            <button
              type="button"
              onClick={() =>
                window.confirm(es.expansions.revealConfirm) &&
                run(() => revealExpansionPages(expansion.id))
              }
              className="flex items-center gap-1 self-start text-xs text-[var(--vis-custom)] hover:underline"
            >
              <EyeIcon size={12} /> {es.expansions.reveal}
            </button>
          )}
        </article>
      ))}

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          run(async () => {
            const result = await createExpansion(worldId, {
              name: String(data.get("name") ?? ""),
              icon: String(data.get("icon") ?? ""),
            });
            if (!result.error) form.reset();
            return result;
          });
        }}
      >
        <PuzzlePieceIcon size={16} className="text-wiki-muted" />
        <input
          name="icon"
          maxLength={16}
          aria-label={es.expansions.iconLabel}
          className={`${inputClass} w-12 text-center`}
        />
        <input
          name="name"
          required
          maxLength={80}
          placeholder={es.expansions.create}
          aria-label={es.expansions.create}
          className={`${inputClass} flex-1`}
        />
        <button
          type="submit"
          className="bg-wiki-accent text-wiki-bg rounded-wiki px-3 py-1 text-xs font-bold"
        >
          {es.infobox.add}
        </button>
      </form>
      {message && (
        <p className={`text-xs ${message.error ? "text-wiki-danger" : "text-wiki-muted"}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}
