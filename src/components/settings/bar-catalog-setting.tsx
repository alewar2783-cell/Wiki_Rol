"use client";

import { DropIcon } from "@/components/icons/drop";
import { HeartIcon } from "@/components/icons/heart";
import { PlusIcon } from "@/components/icons/plus";

import { useRouter } from "@/components/panels/panel-context";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { DEFAULT_BAR, MAX_BAR_LABEL, missingBars } from "@/lib/sheets/bar-catalog";
import { setBarCatalog } from "@/server/actions/bar-catalog";
import { Chip, Row, settingsInput } from "./parts";

/** El GM arma la lista de barras del mundo: Vida fija, las demás se suman o se quitan. */
export function BarCatalogSetting({
  worldSlug,
  catalog,
  suggestions,
}: {
  worldSlug: string;
  /** La lista guardada, con Vida primero. */
  catalog: string[];
  /** Las barras que ya usan las fichas del mundo. */
  suggestions: string[];
}) {
  const t = es.sheets.bars;
  const router = useRouter();
  const [labels, setLabels] = useState(catalog);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const save = (next: string[]) => {
    const before = labels;
    setLabels(next);
    setError(null);
    start(async () => {
      const outcome = await setBarCatalog({ worldSlug, labels: next });
      if (outcome.ok) router.refresh();
      else {
        setLabels(before);
        setError(outcome.error);
      }
    });
  };
  const add = (label: string) => {
    const clean = label.trim();
    if (!clean || missingBars([clean], labels).length === 0) return;
    save([...labels, clean]);
  };
  const pending = missingBars(suggestions, labels);

  return (
    <div className="flex flex-col gap-2 text-sm">
      <ul className="flex flex-col gap-2">
        {labels.map((label) => {
          const fixed = label === DEFAULT_BAR;
          return (
            <li key={label}>
              <Row
                icon={fixed ? HeartIcon : DropIcon}
                title={
                  <span className="flex flex-wrap items-center gap-2">
                    {label}
                    {fixed && <Chip>{t.always}</Chip>}
                  </span>
                }
              >
                {!fixed && (
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={t.remove(label)}
                    title={t.removeHint}
                    onClick={() => save(labels.filter((other) => other !== label))}
                    className="btn btn-sm btn-quiet"
                  >
                    {t.removeShort}
                  </button>
                )}
              </Row>
            </li>
          );
        })}
      </ul>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          add(draft);
          setDraft("");
        }}
      >
        <input
          aria-label={t.newLabel}
          placeholder={t.newLabel}
          maxLength={MAX_BAR_LABEL}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          className={`${settingsInput} w-48`}
        />
        <button type="submit" disabled={busy || !draft.trim()} className="btn btn-sm">
          <PlusIcon size={14} aria-hidden /> {t.add}
        </button>
      </form>
      {pending.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-wiki-muted text-[12.5px]">{t.suggested}</span>
          {pending.map((label) => (
            <button
              key={label}
              type="button"
              disabled={busy}
              aria-label={t.addBar(label)}
              onClick={() => add(label)}
              className="btn btn-sm btn-ghost"
            >
              <PlusIcon size={12} aria-hidden /> {label}
            </button>
          ))}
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
