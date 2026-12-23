"use client";

import { useMemo, useState } from "react";
import { esCombat } from "@/i18n/combat";
import type { LogLine } from "@/lib/combat/log-text";

export type LogFilter = { round: number | "all"; actor: string };

/** Las líneas que pasan los filtros (por ronda y por combatiente). */
export function filterLines(lines: LogLine[], filter: LogFilter): LogLine[] {
  return lines.filter(
    (l) =>
      (filter.round === "all" || l.round === filter.round) &&
      // Las líneas sin actores (el fin de la pelea, las rondas) quedan siempre
      (filter.actor === "all" || l.actors.length === 0 || l.actors.includes(filter.actor)),
  );
}

/** La línea «Ronda N» que emite el registro (el h3 del grupo ya la muestra). */
export const isRoundMarker = (l: LogLine): boolean =>
  l.actors.length === 0 && l.depth === 0 && l.text === esCombat.log.round(l.round);

const selectClass = "border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-sm";
const indent = ["", "ml-6", "ml-12"] as const;

/** El registro de la pelea: líneas agrupadas por ronda, sangradas por profundidad, con filtros. El texto se puede seleccionar. */
export function LogView({ lines, names }: { lines: LogLine[]; names: Record<string, string> }) {
  const t = esCombat.logView;
  const [filter, setFilter] = useState<LogFilter>({ round: "all", actor: "all" });
  const rounds = useMemo(() => [...new Set(lines.map((l) => l.round))], [lines]);
  const visible = useMemo(() => filterLines(lines, filter), [lines, filter]);
  const groups = useMemo(() => {
    const out: { round: number; lines: LogLine[] }[] = [];
    for (const line of visible) {
      // El encabezado de la ronda ya la nombra: no se repite como línea
      if (isRoundMarker(line)) continue;
      const last = out[out.length - 1];
      if (last && last.round === line.round) last.lines.push(line);
      else out.push({ round: line.round, lines: [line] });
    }
    return out;
  }, [visible]);

  return (
    <section className="flex flex-col gap-3" aria-label={t.title}>
      <div className="flex flex-wrap items-end gap-3">
        <h2 className="text-lg font-semibold">{t.title}</h2>
        <label className="flex flex-col gap-1 text-sm">
          {t.filterRound}
          <select
            className={selectClass}
            value={String(filter.round)}
            onChange={(e) =>
              setFilter((f) => ({
                ...f,
                round: e.target.value === "all" ? "all" : Number(e.target.value),
              }))
            }
          >
            <option value="all">{t.all}</option>
            {rounds.map((r) => (
              <option key={r} value={r}>
                {r === 0 ? t.start : t.roundHeading(r)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t.filterActor}
          <select
            className={selectClass}
            value={filter.actor}
            onChange={(e) => setFilter((f) => ({ ...f, actor: e.target.value }))}
          >
            <option value="all">{t.allActors}</option>
            {Object.entries(names).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {lines.length === 0 ? (
        <p className="text-wiki-muted text-sm">{t.empty}</p>
      ) : groups.length === 0 ? (
        <p className="text-wiki-muted text-sm">{t.noMatches}</p>
      ) : (
        <div className="flex flex-col gap-3 select-text">
          {groups.map((group, i) => (
            <div key={`${group.round}-${i}`}>
              <h3 className="mb-1 text-sm font-semibold">
                {group.round === 0 ? t.start : t.roundHeading(group.round)}
              </h3>
              <ul className="flex flex-col gap-1 text-sm">
                {group.lines.map((line, j) => (
                  <li key={j} data-depth={line.depth} className={indent[line.depth]}>
                    {line.text}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
