"use client";

import { useCallback, useEffect, useState } from "react";
import { offlineText } from "@/i18n/offline";
import { UNSENT_EVENT } from "@/lib/offline/policy";
import { dropUnsent, listUnsent, type Unsent } from "@/lib/offline/unsent";

const t = offlineText.unsent;
const dates = new Intl.DateTimeFormat("es", { dateStyle: "long", timeStyle: "short" });

/** Lo que esta cuenta escribió sin conexión y sigue en este dispositivo (T6b): para copiarlo o borrarlo. `empty`: qué decir si no hay nada. */
export function UnsentList({ account, empty }: { account: string; empty?: string }) {
  const [rows, setRows] = useState<Unsent[] | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const reload = useCallback(
    () =>
      listUnsent(account).then(setRows, () => {
        setRows([]); // sin IndexedDB no se pudo escribir nada
      }),
    [account],
  );
  useEffect(() => {
    void reload();
    window.addEventListener(UNSENT_EVENT, reload);
    return () => window.removeEventListener(UNSENT_EVENT, reload);
  }, [reload]);

  if (!rows) return null;
  if (rows.length === 0) return empty ? <p className="text-wiki-muted">{empty}</p> : null;
  return (
    <section className="flex flex-col gap-2" aria-labelledby="offline-unsent">
      <h2 id="offline-unsent" className="font-display text-xl font-bold">
        {t.title}
      </h2>
      <ul className="wiki-glass divide-wiki-line divide-y px-4">
        {rows.map((row) => (
          <li key={row.id} className="flex flex-col gap-1.5 py-3">
            <p className="font-semibold">{row.title}</p>
            <p className="text-wiki-muted text-sm">
              {t.where(row.name, row.worldName)} · {dates.format(row.at)}
            </p>
            <p className="wiki-read whitespace-pre-wrap">{row.text}</p>
            <p className={`text-sm ${row.refusedAt ? "text-wiki-warning" : "text-wiki-muted"}`}>
              {row.refusedAt ? t.refused : t.waiting}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  navigator.clipboard.writeText(row.text).then(
                    () => setCopied(row.id),
                    () => {},
                  )
                }
              >
                {copied === row.id ? t.copied : t.copy}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  if (window.confirm(t.confirmRemove)) void dropUnsent([row.id]).then(reload);
                }}
              >
                {t.remove}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
