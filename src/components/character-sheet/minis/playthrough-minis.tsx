"use client";

import Link from "next/link";
import { useRouter } from "@/components/panels/panel-context";
import { type FormEvent, useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { durationText, MINI_NAME_MAX, type MiniCard } from "@/lib/sheets/minis";
import { sheetPath } from "@/lib/sheet-path";
import { assignMini, createMini } from "@/server/actions/minis";

// «Mini-fichas de la partida», debajo de cada partida en Fichas (solo el GM): las asignadas y las sueltas, crear una
// nueva (con molde y dueño opcional) y asignar cada una a un personaje de la partida.

const field = "border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-sm";

type Option = { id: string; name: string };

function NewForm({
  worldSlug,
  playthroughId,
  templates,
  participations,
  onError,
}: {
  worldSlug: string;
  playthroughId: string;
  templates: Option[];
  participations: Option[];
  onError: (message: string | null) => void;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [pending, startTransition] = useTransition();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    onError(null);
    startTransition(async () => {
      const outcome = await createMini({
        worldSlug,
        playthroughId,
        name,
        ...(templateId ? { templateId } : {}),
        ...(ownerId ? { ownerParticipationId: ownerId } : {}),
      });
      if (outcome.ok) {
        setName("");
        router.refresh();
      } else onError(outcome.error);
    });
  };

  return (
    <form
      onSubmit={submit}
      aria-label={es.minis.tab.newTitle}
      className="flex flex-wrap items-end gap-2"
    >
      <label className="flex flex-col gap-0.5 text-sm">
        <span className="text-wiki-muted">{es.minis.tab.name}</span>
        <input
          type="text"
          value={name}
          maxLength={MINI_NAME_MAX}
          onChange={(event) => setName(event.target.value)}
          className={`${field} w-48`}
        />
      </label>
      <label className="flex flex-col gap-0.5 text-sm">
        <span className="text-wiki-muted">{es.minis.tab.template}</span>
        <select
          value={templateId}
          onChange={(event) => setTemplateId(event.target.value)}
          className={field}
        >
          <option value="">—</option>
          {templates.map((template) => (
            <option key={template.id} value={template.id}>
              {template.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-0.5 text-sm">
        <span className="text-wiki-muted">{es.minis.playthrough.owner}</span>
        <select
          value={ownerId}
          onChange={(event) => setOwnerId(event.target.value)}
          className={field}
        >
          <option value="">{es.minis.playthrough.noOwner}</option>
          {participations.map((one) => (
            <option key={one.id} value={one.id}>
              {one.name}
            </option>
          ))}
        </select>
      </label>
      <button
        type="submit"
        disabled={pending || !name.trim()}
        className="bg-wiki-accent text-wiki-bg rounded-wiki px-3 py-1 text-sm font-semibold disabled:opacity-50"
      >
        {es.minis.tab.create}
      </button>
    </form>
  );
}

function AssignRow({
  worldSlug,
  card,
  participations,
  onError,
}: {
  worldSlug: string;
  card: MiniCard;
  participations: Option[];
  onError: (message: string | null) => void;
}) {
  const router = useRouter();
  const [choice, setChoice] = useState(card.ownerParticipationId ?? participations[0]?.id ?? "");
  const [pending, startTransition] = useTransition();
  return (
    <span className="flex items-center gap-1">
      <select
        aria-label={es.minis.playthrough.assignTo(card.name)}
        value={choice}
        onChange={(event) => setChoice(event.target.value)}
        className={field}
      >
        {participations.map((one) => (
          <option key={one.id} value={one.id}>
            {one.name}
          </option>
        ))}
      </select>
      <button
        type="button"
        disabled={pending || !choice || choice === card.ownerParticipationId}
        onClick={() => {
          onError(null);
          startTransition(async () => {
            const outcome = await assignMini({
              worldSlug,
              id: card.id,
              ownerParticipationId: choice,
            });
            if (outcome.ok) router.refresh();
            else onError(outcome.error);
          });
        }}
        className="border-wiki-border hover:bg-wiki-hover rounded-wiki border px-2 py-1 text-sm disabled:opacity-50"
      >
        {es.minis.header.assignApply}
      </button>
    </span>
  );
}

export function PlaythroughMinis({
  worldSlug,
  playthroughId,
  cards,
  templates,
  participations,
}: {
  worldSlug: string;
  playthroughId: string;
  cards: MiniCard[];
  templates: { id: string; name: string; preset: string | null }[];
  participations: Option[];
}) {
  const [error, setError] = useState<string | null>(null);
  const t = es.minis.playthrough;
  return (
    <section
      aria-label={t.title}
      data-testid="playthrough-minis"
      className="border-wiki-border rounded-wiki flex flex-col gap-3 border p-3"
    >
      <h3 className="text-wiki-muted text-xs font-semibold tracking-wide uppercase">{t.title}</h3>
      <NewForm
        worldSlug={worldSlug}
        playthroughId={playthroughId}
        templates={templates}
        participations={participations}
        onError={setError}
      />
      {error && (
        <p role="alert" className="text-wiki-danger text-sm">
          {error}
        </p>
      )}
      {cards.length === 0 ? (
        <p className="text-wiki-muted text-sm">{t.empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {cards.map((card) => {
            const duration = durationText(card.durationKind, card.roundsLeft);
            return (
              <li
                key={card.id}
                data-mini-id={card.id}
                className="border-wiki-border flex flex-wrap items-center gap-x-3 gap-y-1 border-b pb-2 text-sm"
              >
                <Link
                  href={sheetPath(worldSlug, card.id)}
                  className="text-wiki-link font-semibold hover:underline"
                >
                  {card.name}
                </Link>
                {card.templateName && (
                  <span className="text-wiki-muted text-xs">{card.templateName}</span>
                )}
                <span>{card.ownerName ?? t.loose}</span>
                {duration && <span className="text-wiki-muted text-xs">{duration}</span>}
                {card.dismissed && <span className="text-wiki-warning text-xs">{t.dismissed}</span>}
                {participations.length > 0 && (
                  <AssignRow
                    worldSlug={worldSlug}
                    card={card}
                    participations={participations}
                    onError={setError}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
