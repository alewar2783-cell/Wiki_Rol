import { createContext, type ReactNode, use, useCallback, useMemo, useState } from "react";
import { offlineAppText } from "@/i18n/sin-conexion";
import type { SheetCopy } from "@/lib/offline/own-copy";
import {
  type ChangeBase,
  changeText,
  editChanges,
  pendingChanges,
  recordChange,
  recordUse,
  recordWish,
  removeChange,
  type SheetChange,
  type SheetChangeKind,
  sheetNames,
  type Wish,
  withChanges,
} from "@/lib/offline/sheet-changes";
import { beginWriting, endWriting } from "./reconnect";

// Cambiar la ficha sin conexión (T6c). Cada cambio se anota al momento en la lista del dispositivo (lib/offline/
// sheet-changes.ts) y se ve puesto en la ficha guardada. Acá nada se manda: al volver internet, el jugador confirma la lista.

const t = offlineAppText.change;

type Edit = (rows: SheetChange[]) => SheetChange[];
type Desk = {
  account: string | null;
  rows: SheetChange[];
  broken: boolean;
  edit: (work: Edit) => void;
};
const DeskContext = createContext<Desk | null>(null);
const useDesk = () => use(DeskContext)!;

export function Changing({
  account,
  initial,
  children,
}: {
  account: string | null;
  initial: SheetChange[];
  children: ReactNode;
}) {
  const [rows, setRows] = useState(initial);
  const [broken, setBroken] = useState(false);
  const edit = useCallback(
    (work: Edit) => {
      if (!account) return;
      beginWriting(); // si vuelve internet, la página espera a que quede anotado
      editChanges(account, work)
        .then(
          (after) => {
            setRows(after);
            setBroken(false);
            // Que el navegador no lo borre cuando le falte lugar; si no quiere, funciona igual
            void navigator.storage?.persist?.().catch(() => false);
          },
          () => setBroken(true),
        )
        .finally(endWriting);
    },
    [account],
  );
  const desk = useMemo(() => ({ account, rows, broken, edit }), [account, rows, broken, edit]);
  return <DeskContext value={desk}>{children}</DeskContext>;
}

export const useChangeCount = () => pendingChanges(useDesk().rows).length;

export type SheetEditing = {
  /** La ficha guardada con los cambios puestos. */
  copy: SheetCopy;
  rows: SheetChange[];
  /** Null: no se sabe de quién es el dispositivo, así que solo se lee. */
  wish: ((...wishes: Wish[]) => void) | null;
  add: (kind: "add-item" | "add-ability", name: string, patch: Record<string, unknown>) => void;
  remove: (kind: "delete-item" | "delete-ability", one: { id: string; name: string }) => void;
  /** Usa una habilidad. `confirm`: aceptó que algo quede bajo 0. */
  spend: (
    ability: { id: string; name: string },
    maxes: Record<string, number>,
    confirm: boolean,
  ) => void;
};

/** Una ficha guardada, con lo que se le puede cambiar. */
export function useSheetEditing(saved: SheetCopy): SheetEditing {
  const { account, rows, edit } = useDesk();
  return useMemo(() => {
    const { id: sheet, name, worldName, path } = saved;
    const mine = pendingChanges(rows).filter((row) => row.sheet === sheet);
    const base: ChangeBase = { account: account ?? "", sheet, name, worldName, path };
    const whole = (kind: SheetChangeKind, target: string, label: string) => ({
      ...base,
      at: Date.now(),
      do: kind,
      target,
      part: "",
      label,
    });
    return {
      copy: withChanges(saved, rows),
      rows: mine,
      wish:
        account && !saved.readOnly
          ? (...wishes) =>
              edit((before) =>
                wishes.reduce(
                  (all, wish, index) =>
                    // (un milisegundo de diferencia: el orden en que se anotaron es el orden en que se aplican)
                    recordWish(all, saved, base, wish, Date.now() + index, crypto.randomUUID()),
                  before,
                ),
              )
          : null,
      add: (kind, label, patch) => {
        const id = crypto.randomUUID();
        edit((before) => recordChange(before, { ...whole(kind, id, label), id, patch }));
      },
      remove: (kind, one) =>
        edit((before) =>
          recordChange(before, { ...whole(kind, one.id, one.name), id: crypto.randomUUID() }),
        ),
      spend: (ability, maxes, confirm) =>
        edit((before) =>
          recordUse(before, saved, {
            ...whole("use", ability.id, ability.name),
            id: crypto.randomUUID(),
            maxes,
            ...(confirm ? { confirm } : {}),
          }),
        ),
    };
  }, [account, rows, edit, saved]);
}

function ChangeLines({
  rows,
  names,
}: {
  rows: SheetChange[];
  names?: ReadonlyMap<string, string>;
}) {
  const { edit } = useDesk();
  return (
    <ul className="cambios">
      {rows.map((row) => {
        const text = changeText(row, names);
        return (
          <li key={row.id}>
            <span>
              {text}
              {row.state === "sending" && <span className="nota"> · {t.sending}</span>}
              {row.state === "failed" && <span className="nota"> · {t.failed}</span>}
              {row.state === "confirm" && <span className="nota"> · {t.toConfirm}</span>}
            </span>
            {row.state !== "sending" && (
              <button
                type="button"
                className="suave"
                aria-label={t.takeOutThis(text)}
                onClick={() =>
                  window.confirm(t.confirmTakeOut(text)) &&
                  edit((before) => removeChange(before, row.id))
                }
              >
                {t.takeOut}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Lo que se le cambió a esta ficha y falta enviar, para mirarlo o sacar algo. */
export function SheetChanges({ copy, rows }: { copy: SheetCopy; rows: SheetChange[] }) {
  const { broken } = useDesk();
  const names = useMemo(() => sheetNames(copy), [copy]);
  const statuses = useMemo(
    () =>
      new Set(
        copy.modules.flatMap((one) =>
          one.fields.flatMap((field) => (field.kind === "status" ? [field.id] : [])),
        ),
      ),
    [copy],
  );
  const effects = rows.some(
    (row) =>
      row.do === "use" ||
      row.part === "equipped" ||
      row.part === "isActive" ||
      statuses.has(row.target),
  );
  return (
    <>
      {broken && <p role="alert">{t.notKept}</p>}
      {rows.length > 0 && (
        <details className="pendiente">
          <summary>{t.list(rows.length)}</summary>
          <p className="nota">{t.listHint}</p>
          <ChangeLines rows={rows} names={names} />
        </details>
      )}
      {effects && <p className="nota">{t.effects}</p>}
    </>
  );
}

/** Los cambios de una ficha cuya copia ya no está (venció, o se perdió el acceso): no se borran solos. */
export function LostChanges({ sheets }: { sheets: readonly SheetCopy[] }) {
  const rows = pendingChanges(useDesk().rows).filter(
    (row) => !sheets.some((one) => one.id === row.sheet),
  );
  if (rows.length === 0) return null;
  const owners = new Map(rows.map((row) => [row.sheet, `${row.name} · ${row.worldName}`]));
  return (
    <section aria-label={t.lost}>
      <h2>{t.lost}</h2>
      {[...owners].map(([sheet, owner]) => (
        <div key={sheet}>
          <p className="nota">{owner}</p>
          <ChangeLines rows={rows.filter((row) => row.sheet === sheet)} />
        </div>
      ))}
    </section>
  );
}
