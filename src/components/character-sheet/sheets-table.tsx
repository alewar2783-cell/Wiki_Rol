import Link from "next/link";
import type { ReactNode } from "react";
import { es } from "@/i18n/es";
import { sheetPath } from "@/lib/sheet-path";
import type { WorldSheets } from "@/server/queries/sheets";

/** Las fichas del mundo, por partida: lo que el GM quiere ver de un vistazo. */
export function SheetsTable({
  worldSlug,
  playthroughs,
  extras,
}: {
  worldSlug: string;
  playthroughs: WorldSheets[];
  /** Lo que va debajo de la tabla de cada partida (sus mini-fichas), por id de partida. */
  extras?: Record<string, ReactNode>;
}) {
  const t = es.sheets.list;
  if (playthroughs.length === 0) return <p className="text-wiki-muted">{t.empty}</p>;
  return (
    <div className="flex flex-col gap-6">
      {playthroughs.map((playthrough) => (
        <section
          key={playthrough.playthroughId}
          aria-label={playthrough.playthroughName}
          className="flex flex-col gap-2"
        >
          <h2 className="text-wiki-header-fg font-bold">{playthrough.playthroughName}</h2>
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[32rem] border-collapse text-sm">
              <thead>
                <tr className="border-wiki-border text-wiki-muted border-b text-left text-xs uppercase">
                  <th scope="col" className="py-1 pr-3 font-semibold">
                    {t.character}
                  </th>
                  <th scope="col" className="py-1 pr-3 font-semibold">
                    {t.player}
                  </th>
                  <th scope="col" className="py-1 pr-3 font-semibold">
                    {t.level}
                  </th>
                  <th scope="col" className="py-1 pr-3 font-semibold">
                    {t.resources}
                  </th>
                  <th scope="col" className="py-1 font-semibold">
                    <span className="sr-only">{t.state}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {playthrough.rows.map((row) => (
                  <tr key={row.sheetId} className="border-wiki-border hover:bg-wiki-hover border-b">
                    <td className="py-1 pr-3">
                      <Link
                        href={sheetPath(worldSlug, row.sheetId)}
                        className="text-wiki-link font-semibold hover:underline"
                      >
                        {row.characterName}
                      </Link>
                    </td>
                    <td className="py-1 pr-3">{row.playerName ?? "—"}</td>
                    <td className="py-1 pr-3 tabular-nums">{row.level ?? "—"}</td>
                    <td className="py-1 pr-3 tabular-nums">
                      {row.resources
                        .map(({ label, current, max }) => `${label} ${current}/${max}`)
                        .join(" · ")}
                    </td>
                    <td className="py-1">
                      {row.outdated && (
                        <span className="text-wiki-warning text-xs">
                          {es.sheets.templates.outdated}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {extras?.[playthrough.playthroughId]}
        </section>
      ))}
    </div>
  );
}
