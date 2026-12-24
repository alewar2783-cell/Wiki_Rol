import { createContext, type ReactNode, use, useCallback, useMemo, useState } from "react";
import type { RolledTerm } from "@/engines/dice/roll";
import { offlineAppText } from "@/i18n/sin-conexion";
import type { Modifier } from "@/lib/dice/roll-input";
import {
  keepRoll,
  listRolls,
  type OfflineRoll,
  type OfflineVisibility,
  resultOf,
  type RollValues,
  rollOffline,
} from "@/lib/offline/rolls";
import { stampOf } from "@/lib/offline/unsent";
import { beginWriting, endWriting } from "./reconnect";

// Tirar los dados sin conexión (T6d). Cada tirada queda anotada en el dispositivo (lib/offline/rolls.ts) ANTES de mostrar el
// resultado, y se envía sola al volver internet. No se puede sacar de la lista: si se pudiera, se elegiría cuál contar.

const t = offlineAppText.dice;

/** Con qué personaje se tira. */
export type Roller = { participation: string; name: string; worldName: string };
export type RollWish = { label: string; formula: string; modifiers?: Modifier[] };
type Shown = { row: OfflineRoll } | { problem: string } | null;

type Desk = {
  rows: OfflineRoll[];
  visibility: OfflineVisibility;
  setVisibility: (visibility: OfflineVisibility) => void;
  /** Null: no se sabe de quién es el dispositivo, así que no se tira. */
  roll: ((who: Roller, values: RollValues, wish: RollWish) => void) | null;
};
const DeskContext = createContext<Desk | null>(null);
export const useRolling = () => use(DeskContext)!;

export function Rolling({
  account,
  initial,
  children,
}: {
  account: string | null;
  initial: OfflineRoll[];
  children: ReactNode;
}) {
  const [rows, setRows] = useState(initial);
  const [visibility, setVisibility] = useState<OfflineVisibility>("all");
  const [shown, setShown] = useState<Shown>(null);
  const roll = useCallback(
    ({ participation, name, worldName }: Roller, values: RollValues, wish: RollWish) => {
      if (!account) return;
      const { label, formula, modifiers = [] } = wish;
      const rolled = rollOffline(formula, values, modifiers);
      if (!rolled.ok) return setShown({ problem: rolled.error.message });
      const row: OfflineRoll = {
        id: crypto.randomUUID(),
        account,
        at: Date.now(),
        participation,
        name,
        worldName,
        label: label.slice(0, 100),
        formula,
        modifiers,
        visibility,
        ...rolled.value,
      };
      beginWriting(); // si vuelve internet, la página espera a que quede anotada
      keepRoll(row)
        .then(() => listRolls(account))
        .then(
          (after) => {
            setRows(after);
            setShown({ row });
            // Que el navegador no la borre cuando le falte lugar; si no quiere, funciona igual
            void navigator.storage?.persist?.().catch(() => false);
          },
          () => setShown({ problem: t.notKept }),
        )
        .finally(endWriting);
    },
    [account, visibility],
  );
  const desk = useMemo<Desk>(
    () => ({ rows, visibility, setVisibility, roll: account ? roll : null }),
    [rows, visibility, account, roll],
  );
  return (
    <DeskContext value={desk}>
      {children}
      <Result shown={shown} onClose={() => setShown(null)} />
    </DeskContext>
  );
}

export const useRollCount = () => useRolling().rows.length;

/** El resultado, siempre a la vista: se tira desde cualquier parte de la ficha. */
function Result({ shown, onClose }: { shown: Shown; onClose: () => void }) {
  return (
    // (la caja está siempre: así los lectores de pantalla anuncian lo que aparece adentro)
    <div role="status" className={shown ? "resultado" : undefined}>
      {shown && (
        <>
          {"row" in shown ? (
            <RollLine key={shown.row.id} row={shown.row} />
          ) : (
            <p role="alert">{shown.problem}</p>
          )}
          <button type="button" className="suave" onClick={onClose}>
            {t.close}
          </button>
        </>
      )}
    </div>
  );
}

const Faces = ({ term }: { term: RolledTerm }) =>
  term.dice.map((die, index) => (
    <span key={index}>
      {index > 0 && ", "}
      {die.kept ? die.value : <s aria-label={t.discarded(die.value)}>{die.value}</s>}
    </span>
  ));

function RollLine({ row, detail }: { row: OfflineRoll; detail?: string }) {
  const result = resultOf(row);
  return (
    <div className="tirada">
      <strong className="total">{result?.total.toLocaleString("es") ?? "—"}</strong>
      <span>
        {row.label || row.expression}
        <span className="nota">
          {row.label && `${row.expression} · `}
          {result?.terms.map((term, index) => (
            <span key={index}>
              {index > 0 && " · "}
              {term.notation} [<Faces term={term} />]
            </span>
          ))}
          {` · ${t.seenBy[row.visibility]}`}
          {detail && ` · ${detail}`}
        </span>
      </span>
    </div>
  );
}

/** Las tiradas que faltan enviar, la última primero. */
export function RollList() {
  const { rows } = useRolling();
  if (rows.length === 0) return null;
  return (
    <section aria-label={t.waiting}>
      <h2>{t.waiting}</h2>
      <p className="nota">{t.waitingHint}</p>
      <ul>
        {[...rows].reverse().map((row) => (
          <li key={row.id}>
            <RollLine row={row} detail={`${row.name} · ${stampOf(row.at)}`} />
          </li>
        ))}
      </ul>
    </section>
  );
}
