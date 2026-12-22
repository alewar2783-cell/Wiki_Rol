import { settingsRow } from "@/components/settings/parts";
import { es } from "@/i18n/es";
import type { ImportPreviewEntry } from "@/server/actions/template-files";

/** Qué entra, qué se quitó y qué no va a funcionar. Lo que no puede entrar se muestra sin casilla, con el motivo. */
export function ImportPreview({
  entries,
  picks,
  onToggle,
}: {
  entries: readonly ImportPreviewEntry[];
  picks: ReadonlySet<number>;
  onToggle: (index: number, on: boolean) => void;
}) {
  const t = es.templateFiles;
  return (
    <ul aria-label={t.previewTitle} className="flex flex-col gap-2">
      {entries.map((entry, index) => (
        <li key={index} className={`${settingsRow} flex flex-col gap-1 px-3 py-2 text-[13px]`}>
          {entry.ok ? (
            <>
              <label className="flex items-center gap-2 text-sm font-bold break-words">
                <input
                  type="checkbox"
                  checked={picks.has(index)}
                  onChange={(event) => onToggle(index, event.target.checked)}
                />
                <span className="min-w-0">{entry.name}</span>
              </label>
              <p className="text-wiki-muted">
                {t.summary(t.kinds[entry.kind], entry.modules, entry.fields)}
              </p>
              {entry.renamedFrom && <p>{t.renamed(entry.renamedFrom)}</p>}
              {entry.removed.map((line) => (
                <p key={line}>{line}</p>
              ))}
              {entry.texts.length > 0 && <p>{t.bringsTexts(t.list(entry.texts))}</p>}
              {entry.idle.length > 0 && (
                <p className="text-wiki-warning">{t.idle(t.list(entry.idle))}</p>
              )}
            </>
          ) : (
            <>
              <p className="text-sm font-bold break-words">{entry.name}</p>
              <p className="text-wiki-danger">{entry.reason}</p>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
