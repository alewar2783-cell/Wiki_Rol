import { type FormEvent, useMemo, useState } from "react";
import { offlineAppText } from "@/i18n/sin-conexion";
import { type Pool, poolFormula, withModifier } from "@/lib/dice/pool";
import { quickDice } from "@/lib/dice/roll-input";
import type { SheetCopy } from "@/lib/offline/own-copy";
import { noValues } from "@/lib/offline/rolls";
import { useSheetEditing } from "./changing";
import type { Saved } from "./data";
import { type Roller, RollList, useRolling } from "./rolling";
import { sheetNumbers } from "@/lib/offline/sheet-numbers";

// La parte «Dados» de la app sin conexión (T6d): elegir los dados o escribir la fórmula, con los valores de la ficha guardada.

const t = offlineAppText.dice;
type Character = Roller & { playthrough: string; sheet: SheetCopy | null };

/** Los personajes de lo guardado: con su ficha, o solo con su diario (tiran igual, sin @valores). */
export function rollersOf(saved: Pick<Saved, "sheets" | "journals">): Character[] {
  const all = new Map<string, Character>();
  for (const { copy } of saved.sheets)
    if (!copy.readOnly) all.set(copy.participation, { ...pick(copy), sheet: copy });
  for (const { copy } of saved.journals)
    if (!all.has(copy.participation)) all.set(copy.participation, { ...pick(copy), sheet: null });
  return [...all.values()];
}
const pick = (copy: Omit<Character, "sheet">) => ({
  participation: copy.participation,
  name: copy.name,
  worldName: copy.worldName,
  playthrough: copy.playthrough,
});

export function DiceTab({ saved }: { saved: Saved }) {
  const { roll } = useRolling();
  const characters = useMemo(() => rollersOf(saved), [saved]);
  const [chosen, setChosen] = useState("");
  const who = characters.find((one) => one.participation === chosen) ?? characters[0];
  return (
    <section aria-label={offlineAppText.diceTab}>
      {who && roll && (
        <>
          {characters.length > 1 && (
            <label>
              {t.who}
              <select value={who.participation} onChange={(event) => setChosen(event.target.value)}>
                {characters.map((one) => (
                  <option key={one.participation} value={one.participation}>
                    {`${one.name} · ${one.worldName} · ${one.playthrough}`}
                  </option>
                ))}
              </select>
            </label>
          )}
          {who.sheet ? (
            <SheetTray key={who.participation} who={who} sheet={who.sheet} />
          ) : (
            <Tray key={who.participation} who={who} values={noValues} />
          )}
        </>
      )}
      <RollList />
    </section>
  );
}

/** Con los valores de la ficha, y los cambios que se le hicieron sin conexión. */
function SheetTray({ who, sheet }: { who: Roller; sheet: SheetCopy }) {
  const { copy } = useSheetEditing(sheet);
  const { values } = useMemo(() => sheetNumbers(copy), [copy]);
  return <Tray who={who} values={values} />;
}

type Edge = "none" | "adv" | "dis";

function Tray({ who, values }: { who: Roller; values: typeof noValues }) {
  const { roll, visibility, setVisibility } = useRolling();
  const [pool, setPool] = useState<Pool>({ 20: 1 });
  const [formula, setFormula] = useState("");
  const [modifier, setModifier] = useState(0);
  const [edge, setEdge] = useState<Edge>("none");
  const [label, setLabel] = useState("");
  const typed = formula.trim();
  const wanted = typed ? withModifier(typed, modifier) : poolFormula(pool, modifier);
  const add = (sides: number) => {
    setFormula("");
    // El d20 del principio es solo un punto de partida: si el primero que se elige es otro, lo reemplaza
    setPool((now) =>
      sides !== 20 && wanted === "1d20"
        ? { [sides]: 1 }
        : { ...now, [sides]: Math.min(20, (now[sides] ?? 0) + 1) },
    );
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!wanted || !roll) return;
    roll(who, values, {
      label: label.trim(),
      formula: wanted,
      modifiers: edge === "none" ? [] : [{ op: edge, value: 1 }],
    });
  };
  return (
    <form className="editar" onSubmit={submit}>
      <div className="dados" role="group" aria-label={t.pick}>
        {quickDice.map((sides) => {
          const count = typed ? 0 : (pool[sides] ?? 0);
          return (
            <button
              key={sides}
              type="button"
              className="suave"
              aria-pressed={count > 0}
              aria-label={count > 0 ? t.addCount(sides, count) : t.add(sides)}
              onClick={() => add(sides)}
            >
              {count > 0 ? `${count}d${sides}` : `d${sides}`}
            </button>
          );
        })}
        <button type="button" className="suave" onClick={() => (setPool({}), setFormula(""))}>
          {t.empty}
        </button>
      </div>
      <label>
        {t.formula}
        <input
          value={formula}
          maxLength={400}
          autoCapitalize="off"
          autoComplete="off"
          spellCheck={false}
          placeholder={wanted || "2d8 + 4"}
          onChange={(event) => setFormula(event.target.value)}
        />
        <span className="nota">{values === noValues ? t.noSheet : t.formulaHint}</span>
      </label>
      <div className="numero" role="group" aria-label={t.modifier}>
        <span>{t.modifier}</span>
        <button
          type="button"
          className="suave"
          aria-label={t.less}
          disabled={modifier <= -99}
          onClick={() => setModifier(modifier - 1)}
        >
          −
        </button>
        <output>{modifier > 0 ? `+${modifier}` : modifier}</output>
        <button
          type="button"
          className="suave"
          aria-label={t.more}
          disabled={modifier >= 99}
          onClick={() => setModifier(modifier + 1)}
        >
          +
        </button>
      </div>
      <label>
        {t.edge}
        <select value={edge} onChange={(event) => setEdge(event.target.value as Edge)}>
          {(["none", "adv", "dis"] as const).map((one) => (
            <option key={one} value={one}>
              {t.edges[one]}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t.name}
        <input
          value={label}
          maxLength={100}
          placeholder={t.namePlaceholder}
          onChange={(event) => setLabel(event.target.value)}
        />
      </label>
      <label>
        {t.visibility}
        <select
          value={visibility}
          onChange={(event) => setVisibility(event.target.value as typeof visibility)}
        >
          {(["all", "private"] as const).map((one) => (
            <option key={one} value={one}>
              {t.visibilities[one]}
            </option>
          ))}
        </select>
        <span className="nota">{t.visibilityHint}</span>
      </label>
      <button type="submit" disabled={!wanted}>
        {t.roll}
      </button>
      <p className="nota">{t.mark}</p>
    </form>
  );
}
