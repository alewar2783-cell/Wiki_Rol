"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { CheckIcon } from "@/components/icons/check";
import { es } from "@/i18n/es";
import { setActiveParticipation } from "@/server/actions/invites";
import { setCurrentPlaythrough } from "@/server/actions/settings";

// El selector de la flechita junto al nombre del mundo (mockup v3, pedido del dueño 2026-12-20): tres columnas, Mundo,
// Campaña y Partida. El GM elige la partida en curso; el jugador, con qué personaje y en qué partida juega. Elegir guarda
// al instante (como antes los selectores). En el celular las columnas van una debajo de otra.

const t = es.panels.selector;

export type SelectorPlaythrough = {
  id: string;
  name: string;
  campaignId: string;
  campaignName: string;
  /** Jugador: sus personajes en esta partida (uno casi siempre). */
  participations?: { id: string; label: string }[];
};

export type SelectorData = {
  worldId: string;
  isGm: boolean;
  worlds: { slug: string; name: string }[];
  currentSlug: string;
  playthroughs: SelectorPlaythrough[];
  /** GM: la partida en curso. Jugador: la de su participación activa. */
  currentPlaythroughId: string | null;
  /** Jugador: su participación activa. */
  activeParticipationId: string | null;
};

const option =
  "hover:bg-wiki-hover aria-pressed:bg-wiki-selected aria-pressed:text-wiki-text text-wiki-soft flex min-h-11 w-full items-center gap-2 rounded-[var(--wiki-radius)] px-2.5 text-left text-[14px] font-semibold md:min-h-9";

function Tick({ on }: { on: boolean }) {
  return on ? <CheckIcon size={14} className="text-wiki-accent ml-auto shrink-0" /> : null;
}

function Column({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex min-w-0 flex-col gap-0.5">
      <p className="t-label px-2.5 pb-1">{label}</p>
      {children}
    </div>
  );
}

export function WorldSelector({ data }: { data: SelectorData }) {
  const [pending, start] = useTransition();
  const current = data.playthroughs.find((one) => one.id === data.currentPlaythroughId) ?? null;
  const campaigns = [
    ...new Map(data.playthroughs.map((one) => [one.campaignId, one.campaignName])),
  ];
  const [campaignId, setCampaignId] = useState(current?.campaignId ?? campaigns[0]?.[0] ?? null);
  const shown = data.playthroughs.filter((one) => one.campaignId === campaignId);

  const choose = (playthrough: SelectorPlaythrough | null) =>
    start(async () => {
      const form = new FormData();
      if (data.isGm) {
        form.set("worldId", data.worldId);
        form.set("playthroughId", playthrough?.id ?? "");
        await setCurrentPlaythrough(form);
      } else {
        const participation = playthrough?.participations?.[0];
        if (!participation) return;
        form.set("participationId", participation.id);
        await setActiveParticipation(form);
      }
    });

  const playAs = (participationId: string) =>
    start(async () => {
      const form = new FormData();
      form.set("participationId", participationId);
      await setActiveParticipation(form);
    });

  // El jugador ve siempre con quién juega; si tiene más de un personaje en la partida, puede cambiar
  const characters = !data.isGm ? (current?.participations ?? []) : [];

  return (
    <div className="flex flex-col gap-2 p-1" aria-busy={pending || undefined}>
      <div className="grid gap-3 md:grid-cols-3">
        <Column label={t.world}>
          {data.worlds.map((world) => {
            const on = world.slug === data.currentSlug;
            return (
              <Link
                key={world.slug}
                href={`/w/${world.slug}`}
                data-menu-close
                aria-current={on ? "true" : undefined}
                className="hover:bg-wiki-hover aria-[current]:bg-wiki-selected aria-[current]:text-wiki-text text-wiki-soft flex min-h-11 items-center gap-2 rounded-[var(--wiki-radius)] px-1.5 text-[14px] font-semibold md:min-h-9"
              >
                <span
                  aria-hidden
                  className="bg-wiki-selected text-wiki-text grid size-7 shrink-0 place-items-center rounded text-sm font-bold uppercase"
                >
                  {world.name.slice(0, 1)}
                </span>
                <span className="min-w-0 truncate">{world.name}</span>
                <Tick on={on} />
              </Link>
            );
          })}
        </Column>
        <Column label={t.campaign}>
          {campaigns.length === 0 && <p className="text-wiki-muted px-2.5 text-sm">{t.none}</p>}
          {campaigns.map(([id, name]) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === campaignId}
              onClick={() => setCampaignId(id)}
              className={option}
            >
              <span className="min-w-0 truncate">{name}</span>
              <Tick on={id === current?.campaignId} />
            </button>
          ))}
        </Column>
        <Column label={t.playthrough}>
          {shown.map((one) => (
            <button
              key={one.id}
              type="button"
              aria-pressed={one.id === data.currentPlaythroughId}
              disabled={pending}
              onClick={() => one.id !== data.currentPlaythroughId && choose(one)}
              className={option}
            >
              <span className="min-w-0 truncate">{one.name}</span>
              <Tick on={one.id === data.currentPlaythroughId} />
            </button>
          ))}
          {data.isGm && data.currentPlaythroughId && (
            <button
              type="button"
              disabled={pending}
              onClick={() => choose(null)}
              className={`${option} text-wiki-muted font-normal`}
            >
              {t.noneCurrent}
            </button>
          )}
        </Column>
      </div>
      {characters.length > 0 && (
        <div
          role="group"
          aria-label={t.playingAs}
          className="flex flex-wrap items-center gap-1.5 px-2.5"
        >
          <span className="text-wiki-muted text-[13px]">{t.playingAs}</span>
          {characters.map((one) => (
            <button
              key={one.id}
              type="button"
              aria-pressed={one.id === data.activeParticipationId}
              disabled={pending || one.id === data.activeParticipationId}
              onClick={() => playAs(one.id)}
              className="btn btn-sm aria-pressed:bg-wiki-selected aria-pressed:text-wiki-text aria-pressed:border-wiki-accent disabled:opacity-100"
            >
              {one.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
