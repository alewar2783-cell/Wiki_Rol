import { ClockCounterClockwiseIcon } from "@/components/icons/clock-counter-clockwise";
import { es } from "@/i18n/es";
import { type ChangeSummary, summarizeChanges } from "@/lib/history/summary";
import type { PageHistory } from "@/server/queries/save-points";
import { RestoreButton } from "./restore-button";

const dateFormat = new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" });

// Versiones de una página (AUDIT-04, ROLL-01): cada punto de guardado con lo que cambió
// respecto al anterior, y "Volver a esta versión". Solo lo ve el GM.
export function PageHistoryPanel({ history }: { history: PageHistory }) {
  const { points } = history;
  return (
    <section className="flex flex-col gap-2">
      <h3 className="flex items-center gap-2 text-sm font-bold">
        <ClockCounterClockwiseIcon size={14} /> {es.savePoints.historyTitle}
      </h3>
      <p className="text-wiki-muted text-xs">{es.savePoints.historyHint}</p>
      {points.length === 0 ? (
        <p className="text-wiki-muted text-sm">{es.savePoints.historyEmpty}</p>
      ) : (
        <ol className="flex flex-col gap-1">
          {points.map((point) => {
            const changes = summarizeChanges(point.changes);
            const name = point.label ?? es.savePoints.unnamed;
            return (
              <li key={point.id} className="border-wiki-border rounded-wiki border">
                <details>
                  <summary className="flex cursor-pointer flex-wrap items-baseline gap-x-2 px-3 py-2 text-sm">
                    <span className="font-bold">{name}</span>
                    {point.kind === "restore" && (
                      <span className="text-wiki-warning text-xs">
                        {es.savePoints.restoredBadge}
                      </span>
                    )}
                    <span className="text-wiki-muted text-xs">
                      {dateFormat.format(new Date(point.createdAt))}
                      {point.actor && ` · ${es.savePoints.by(point.actor)}`}
                      {` · ${es.savePoints.changes(changes.length)}`}
                    </span>
                  </summary>
                  <div className="flex flex-col gap-2 px-3 pb-3">
                    {changes.length === 0 ? (
                      <p className="text-wiki-muted text-xs">{es.savePoints.noChanges}</p>
                    ) : (
                      <ul className="flex flex-col gap-1 text-xs">
                        {changes.map((change, changeIndex) => (
                          <ChangeLine key={changeIndex} change={change} />
                        ))}
                      </ul>
                    )}
                    {/* También en el más reciente: sirve para descartar lo que no se guardó */}
                    <RestoreButton batchId={point.id} name={name} />
                  </div>
                </details>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function ChangeLine({ change }: { change: ChangeSummary }) {
  return (
    <li>
      <span className="text-wiki-muted">{es.savePoints.actions[change.action]} · </span>
      <span className="font-bold">{change.subject}</span>
      {change.before !== null && change.after !== null ? (
        <>
          : <del className="text-wiki-danger">{change.before}</del> →{" "}
          <ins className="text-wiki-success no-underline">{change.after}</ins>
        </>
      ) : (
        (change.after ?? change.before) && <>: «{change.after ?? change.before}»</>
      )}
    </li>
  );
}
