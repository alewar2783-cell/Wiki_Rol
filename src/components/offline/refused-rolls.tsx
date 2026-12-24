"use client";

import { useCallback, useEffect, useState } from "react";
import { offlineText } from "@/i18n/offline";
import { ROLLS_EVENT } from "@/lib/offline/policy";
import { dropRolls, listRolls, type OfflineRoll, resultOf } from "@/lib/offline/rolls";

const t = offlineText.rolls;
const dates = new Intl.DateTimeFormat("es", { dateStyle: "long", timeStyle: "short" });

/** Las tiradas hechas sin conexión que el servidor no aceptó (T6d). Las demás se envían solas y no hace falta mostrarlas. */
export function RefusedRolls({ account }: { account: string }) {
  const [rows, setRows] = useState<OfflineRoll[]>([]);
  const reload = useCallback(
    () =>
      listRolls(account).then(
        (all) => setRows(all.filter((row) => row.refusedAt !== undefined)),
        () => {}, // sin IndexedDB no se pudo tirar nada
      ),
    [account],
  );
  useEffect(() => {
    void reload();
    window.addEventListener(ROLLS_EVENT, reload);
    return () => window.removeEventListener(ROLLS_EVENT, reload);
  }, [reload]);

  if (rows.length === 0) return null;
  return (
    <section className="flex flex-col gap-2" aria-labelledby="offline-rolls">
      <h2 id="offline-rolls" className="font-display text-xl font-bold">
        {t.title}
      </h2>
      <p className="text-wiki-muted text-sm">{t.refused}</p>
      <ul className="wiki-glass divide-wiki-line divide-y px-4">
        {rows.map((row) => {
          const title = row.label || row.formula;
          return (
            <li key={row.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold break-words">
                  {title}: {resultOf(row)?.total ?? "—"}
                </p>
                <p className="text-wiki-muted text-sm break-words">
                  {row.expression} · {offlineText.unsent.where(row.name, row.worldName)} ·{" "}
                  {dates.format(row.at)}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                aria-label={t.removeThis(title)}
                onClick={() => {
                  if (window.confirm(t.confirmRemove)) void dropRolls([row.id]).then(reload);
                }}
              >
                {t.remove}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
