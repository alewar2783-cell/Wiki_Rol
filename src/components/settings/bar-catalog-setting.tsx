"use client";

import { PlusIcon } from "@/components/icons/plus";
import { XIcon } from "@/components/icons/x";
import { useRouter } from "@/components/panels/panel-context";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { DEFAULT_BAR, MAX_BAR_LABEL, missingBars } from "@/lib/sheets/bar-catalog";
import { setBarCatalog } from "@/server/actions/bar-catalog";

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
  const chip =
    "border-wiki-border bg-wiki-canvas rounded-wiki inline-flex items-center gap-1.5 border px-2.5 py-1 text-sm";

  return (
    <div className="flex flex-col gap-2.5 text-sm">
      <p className="text-wiki-muted text-xs">{t.hint}</p>
      <ul className="flex flex-wrap gap-1.5">
        {labels.map((label) => (
          <li key={label} className={chip}>
            {label}
            {label === DEFAULT_BAR ? (
              <span className="text-wiki-muted text-xs">{t.always}</span>
            ) : (
              <button
                type="button"
                disabled={busy}
                aria-label={t.remove(label)}
                onClick={() => save(labels.filter((other) => other !== label))}
                className="text-wiki-muted hover:text-wiki-text"
              >
                <XIcon size={12} aria-hidden />
              </button>
            )}
          </li>
        ))}
      </ul>
      <form
        className="flex flex-wrap items-center gap-1.5"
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
          className="border-wiki-border bg-wiki-bg rounded-wiki border px-1.5 py-0.5"
        />
        <button
          type="submit"
          disabled={busy || !draft.trim()}
          className="text-wiki-link text-sm hover:underline disabled:opacity-50"
        >
          {t.add}
        </button>
      </form>
      {pending.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-wiki-muted text-xs">{t.suggested}</span>
          {pending.map((label) => (
            <button
              key={label}
              type="button"
              disabled={busy}
              aria-label={t.addBar(label)}
              onClick={() => add(label)}
              className={`${chip} hover:bg-wiki-hover`}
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
