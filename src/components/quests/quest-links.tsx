"use client";

import { useState } from "react";
import { es } from "@/i18n/es";
import type { Quest, QuestLink, QuestLinkKind } from "@/lib/quests/types";
import { deleteQuestLink, saveQuestLink } from "@/server/actions/quests";
import { button, field, heading } from "../timeline/styles";
import { useQuestRun } from "./use-quest-run";

const text = es.quests.links;

/** Cómo se lee un enlace desde la misión `questId`. */
export function linkText(link: QuestLink, questId: string, titles: Map<string, string>): string {
  const outgoing = link.fromQuestId === questId;
  const title = titles.get(outgoing ? link.toQuestId : link.fromQuestId) ?? "—";
  if (outgoing) return link.kind === "requires" ? text.requires(title) : text.unlocks(title);
  return link.kind === "requires" ? text.requiredBy(title) : text.unlockedBy(title);
}

/** Los enlaces de una misión con otras de su campaña: se ven, se quitan y se agregan. Sin <form>. */
export function QuestLinks({
  worldSlug,
  quest,
  quests,
  links,
}: {
  worldSlug: string;
  quest: Quest;
  quests: Quest[];
  links: QuestLink[];
}) {
  const { run, error, setError, pending } = useQuestRun();
  const [kind, setKind] = useState<QuestLinkKind>("requires");
  const [other, setOther] = useState("");
  const titles = new Map(quests.map((one) => [one.id, one.title]));
  const mine = links.filter((link) => link.fromQuestId === quest.id || link.toQuestId === quest.id);
  const others = quests.filter((one) => one.id !== quest.id);

  const add = async () => {
    if (!other) {
      setError(text.needOther);
      return;
    }
    const saved = await run(() =>
      saveQuestLink({ worldSlug, fromQuestId: quest.id, toQuestId: other, kind }),
    );
    if (saved) setOther("");
  };

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className={heading}>{text.heading}</p>
      {mine.length === 0 ? (
        <p className="text-wiki-muted text-xs">{text.none}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {mine.map((link) => {
            const label = linkText(link, quest.id, titles);
            return (
              <li key={link.id} className="flex min-w-0 items-center gap-2 text-xs">
                <span className="min-w-0 flex-1 break-words">{label}</span>
                <button
                  type="button"
                  disabled={pending}
                  aria-label={text.remove(label)}
                  onClick={() => void run(() => deleteQuestLink({ worldSlug, id: link.id }))}
                  className={`${button} shrink-0 px-2`}
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {others.length > 0 && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1">
            <span className={heading}>{text.kind}</span>
            <select
              value={kind}
              disabled={pending}
              onChange={(event) => setKind(event.target.value as QuestLinkKind)}
              className={field}
            >
              <option value="requires">{text.kindRequires}</option>
              <option value="unlocks">{text.kindUnlocks}</option>
            </select>
          </label>
          <label className="flex min-w-0 basis-full flex-col gap-1 pane-sm:flex-1 pane-sm:basis-0">
            <span className={heading}>{text.other}</span>
            <select
              value={other}
              disabled={pending}
              onChange={(event) => setOther(event.target.value)}
              className={field}
            >
              <option value="">{text.choose}</option>
              {others.map((one) => (
                <option key={one.id} value={one.id}>
                  {one.title}
                </option>
              ))}
            </select>
          </label>
          <button type="button" disabled={pending} onClick={() => void add()} className={button}>
            {text.add}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
    </div>
  );
}
