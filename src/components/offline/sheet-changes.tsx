"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { offlineText } from "@/i18n/offline";
import type { SheetCopy } from "@/lib/offline/own-copy";
import { CHANGES_EVENT } from "@/lib/offline/policy";
import {
  changeName,
  changeText,
  clashes,
  currentValue,
  editChanges,
  listChanges,
  pendingChanges,
  removeChange,
  type SheetChange,
  sheetNames,
  valueText,
} from "@/lib/offline/sheet-changes";
import { applyChanges, freshSheets } from "@/lib/offline/sync";

const t = offlineText.changes;

type Choice = "mine" | "web";
type Applied = { name: string; path: string };

/**
 * Los cambios de la ficha hechos sin conexión (T6c): se revisan, se saca lo que no va y se aplican al confirmar. Si algo que no
 * es un número también cambió en la web, el jugador elige. Lo que no se pudo aplicar queda a la vista, sin decir por qué.
 */
export function SheetChanges({ account }: { account: string }) {
  const [rows, setRows] = useState<SheetChange[] | null>(null);
  /** Las fichas como están ahora. Null: se está preguntando; "no": no hubo respuesta. */
  const [sheets, setSheets] = useState<SheetCopy[] | "no" | null>(null);
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [busy, setBusy] = useState(false);
  const [applied, setApplied] = useState<Applied[]>([]);

  const reload = useCallback(
    () =>
      listChanges(account).then(
        (all) => {
          const left = pendingChanges(all);
          setRows(left);
          return left;
        },
        () => {
          setRows([]); // sin IndexedDB no se pudo cambiar nada
          return [];
        },
      ),
    [account],
  );
  const look = useCallback(
    () =>
      reload().then(async (left) => {
        if (left.length > 0) setSheets((await freshSheets(account).catch(() => null)) ?? "no");
      }),
    [account, reload],
  );
  useEffect(() => {
    void look();
    window.addEventListener(CHANGES_EVENT, reload);
    return () => window.removeEventListener(CHANGES_EVENT, reload);
  }, [look, reload]);

  const links = applied.length > 0 && (
    <div role="status" className="flex flex-col gap-1">
      {rows?.length === 0 && <p>{t.applied}</p>}
      {applied.map((one) => (
        <Link
          key={one.path}
          href={one.path}
          className="text-wiki-link underline-offset-4 hover:underline"
        >
          {t.open(one.name)}
        </Link>
      ))}
    </div>
  );
  if (!rows || rows.length === 0) return links || null;

  const known = Array.isArray(sheets) ? sheets : [];
  const sheetOf = (row: SheetChange) => known.find((one) => one.id === row.sheet);
  const clashing = rows.filter((row) => {
    const sheet = sheetOf(row);
    return isWaiting(row) && sheet !== undefined && clashes(sheet, row);
  });
  const ready = rows.filter((row) =>
    row.state === "confirm"
      ? choices[row.id] === "mine"
      : isWaiting(row) && choices[row.id] !== "web",
  );
  const undecided = clashing.some((row) => !choices[row.id]);
  const groups = [...new Set(rows.map((row) => row.sheet))].map((sheet) =>
    rows.filter((row) => row.sheet === sheet),
  );

  const apply = async () => {
    setBusy(true);
    const clash = new Set(clashing.map((row) => row.id));
    await editChanges(account, (all) =>
      all.flatMap((row) => {
        if (row.state === "confirm" && choices[row.id] === "mine")
          return [{ ...row, confirm: true as const }];
        if (!clash.has(row.id)) return [row];
        if (choices[row.id] === "web") return [];
        // Lo tuyo, ahora sabiendo qué decía la web
        return [{ ...row, seen: currentValue(sheetOf(row)!, row) }];
      }),
    );
    const ids = new Set(ready.map((row) => row.id));
    const outcome = await applyChanges(account, ids).catch(() => "failed" as const);
    const left = await reload();
    setChoices({});
    if (outcome === "ok") {
      const done = ready.filter((row) => !left.some((one) => one.id === row.id));
      const paths = new Map(done.map(({ name, path }) => [path, { name, path }]));
      setApplied([...paths.values()]);
    }
    if (left.length > 0) await look();
    setBusy(false);
  };

  return (
    <section className="flex flex-col gap-2" aria-labelledby="offline-changes">
      <h2 id="offline-changes" className="font-display text-xl font-bold">
        {t.title}
      </h2>
      <p className="text-wiki-muted text-sm">{t.intro}</p>
      {groups.map((group) => {
        const sheet = sheetOf(group[0]!);
        const names = sheet && sheetNames(sheet);
        return (
          <div key={group[0]!.sheet} className="wiki-glass px-4 py-2">
            <h3 className="pt-1 font-bold">
              {offlineText.unsent.where(group[0]!.name, group[0]!.worldName)}
            </h3>
            <ul className="divide-wiki-line divide-y">
              {group.map((row) => {
                const text = changeText(row, names);
                return (
                  <li key={row.id} className="flex items-center gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      {sheet && clashing.includes(row) ? (
                        <Clash
                          row={row}
                          sheet={sheet}
                          choice={choices[row.id]}
                          onChoose={(choice) => setChoices((all) => ({ ...all, [row.id]: choice }))}
                        />
                      ) : (
                        <p className="wrap-anywhere">{text}</p>
                      )}
                      {row.state === "confirm" && (
                        <label className="text-wiki-warning flex min-h-11 items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={choices[row.id] === "mine"}
                            disabled={busy}
                            onChange={(event) =>
                              setChoices((all) => ({
                                ...all,
                                [row.id]: event.target.checked ? "mine" : "web",
                              }))
                            }
                          />
                          {t.below}
                        </label>
                      )}
                      {row.state === "failed" && (
                        <p className="text-wiki-warning text-sm">{t.failed}</p>
                      )}
                      {row.state === "sending" && !busy && (
                        <p className="text-wiki-muted text-sm">{t.sending}</p>
                      )}
                    </div>
                    {row.state !== "sending" && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        aria-label={t.removeThis(text)}
                        disabled={busy}
                        onClick={() =>
                          void editChanges(account, (all) => removeChange(all, row.id)).then(reload)
                        }
                      >
                        {t.remove}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      {links}
      {sheets === null && <p role="status">{t.loading}</p>}
      {sheets === "no" ? (
        <div className="flex items-center gap-3">
          <p role="alert" className="text-wiki-warning min-w-0 flex-1 text-sm">
            {t.noAnswer}
          </p>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setSheets(null);
              void look();
            }}
          >
            {t.retry}
          </button>
        </div>
      ) : (
        (ready.length > 0 || clashing.length > 0) && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy || sheets === null || undecided}
              onClick={() => void apply()}
            >
              {busy ? t.applying : t.apply(ready.length)}
            </button>
            {undecided && !busy && <p className="text-wiki-muted text-sm">{t.choose}</p>}
          </div>
        )
      )}
    </section>
  );
}

const isWaiting = (row: SheetChange) => row.state === undefined || row.state === "changed";

/** Un texto o una opción que también cambió en la web: los dos valores, y el jugador elige. */
function Clash({
  row,
  sheet,
  choice,
  onChoose,
}: {
  row: SheetChange;
  sheet: SheetCopy;
  choice: Choice | undefined;
  onChoose: (choice: Choice) => void;
}) {
  const names = sheetNames(sheet);
  const source = [...sheet.items, ...sheet.abilities].find((one) => one.id === row.target);
  const fixed = source?.fixed?.some((part) => part === row.part) ?? false;
  const option = (value: Choice, text: string, disabled = false) => (
    <label className="flex min-h-11 items-center gap-2">
      <input
        type="radio"
        name={`clash-${row.id}`}
        checked={choice === value}
        disabled={disabled}
        onChange={() => onChoose(value)}
      />
      <span className="min-w-0 wrap-anywhere whitespace-pre-wrap">{text}</span>
    </label>
  );
  return (
    <fieldset>
      <legend className="font-semibold">{changeName(row)}</legend>
      <p className="text-wiki-warning text-sm">{t.clash}</p>
      {option("mine", t.mine(valueText(row.part, row.value, names)), fixed)}
      {option("web", t.web(valueText(row.part, currentValue(sheet, row), names)))}
      {fixed && <p className="text-wiki-muted text-sm">{t.links}</p>}
    </fieldset>
  );
}
