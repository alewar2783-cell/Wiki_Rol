import { useState } from "react";
import { sheetChangeText } from "@/i18n/sheet-changes";
import { offlineAppText } from "@/i18n/sin-conexion";
import type { SheetCopy, SheetCopyAbility } from "@/lib/offline/own-copy";
import { checkUse } from "@/lib/offline/sheet-changes";
import type { AbilityCost } from "@/lib/sheets/abilities";
import type { SheetEditing } from "./changing";
import { EditForm, NumberInput, numberText, readForm } from "./inputs";

// Usar, agregar, editar y borrar habilidades sin conexión (T6c). Los efectos, la parte de combate, el catálogo y a quién le
// avisa piden internet.

const t = offlineAppText.change;
const MAX_COSTS = 5;

/** Lo que se puede hacer con una habilidad. */
export function AbilityActions({
  ability,
  editing,
  maxes,
}: {
  ability: SheetCopyAbility;
  editing: SheetEditing;
  maxes: Record<string, number>;
}) {
  const { copy, wish, remove, spend } = editing;
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (!wish) return null;
  if (open)
    return <AbilityForm ability={ability} editing={editing} onClose={() => setOpen(false)} />;
  const of = (part: string) => ({
    do: "ability" as const,
    target: ability.id,
    part,
    label: ability.name,
  });
  // Una competencia no cuesta, no gasta usos y no deja efectos: no hay nada que usar
  const usable =
    ability.costs.length > 0 || ability.usesMax !== null || ability.leaves || ability.fixed;
  const tryIt = () => {
    const check = checkUse(copy, ability.id, maxes);
    setProblem(check.ok ? null : check.problem);
    if (!check.ok) return;
    if (check.warn && !window.confirm(t.useAnyway(check.warn))) return;
    spend(ability, maxes, check.warn !== undefined);
  };
  return (
    <div className="editar">
      {ability.usesMax !== null && (
        <div>
          <span className="nota">{t.uses}</span>
          <NumberInput
            label={`${ability.name}: ${t.uses}`}
            value={ability.usesCurrent}
            min={0}
            whole
            onSet={(set) => wish({ ...of("usesCurrent"), set: set ?? 0 })}
            onAdd={(add) => wish({ ...of("usesCurrent"), add })}
          />
        </div>
      )}
      {problem && <p role="alert">{problem}</p>}
      <div className="acciones">
        {usable && (
          <button type="button" aria-label={t.useThis(ability.name)} onClick={tryIt}>
            {t.use}
          </button>
        )}
        <button
          type="button"
          className="suave"
          onClick={() => wish({ ...of("isActive"), set: !ability.isActive })}
        >
          {ability.isActive ? t.turnOff : t.turnOn}
        </button>
        <button type="button" className="suave" onClick={() => setOpen(true)}>
          {t.editItem}
        </button>
        <button
          type="button"
          className="suave"
          onClick={() =>
            window.confirm(t.confirmDelete(ability.name)) && remove("delete-ability", ability)
          }
        >
          {t.deleteItem}
        </button>
      </div>
    </div>
  );
}

export function AddAbility({ editing }: { editing: SheetEditing }) {
  const [open, setOpen] = useState(false);
  if (!editing.wish) return null;
  return open ? (
    <section className="panel" aria-label={t.newAbility}>
      <h2>{t.newAbility}</h2>
      <AbilityForm ability={null} editing={editing} onClose={() => setOpen(false)} />
    </section>
  ) : (
    <p>
      <button type="button" onClick={() => setOpen(true)}>
        {t.addAbility}
      </button>
    </p>
  );
}

/** Lo que se puede gastar: las barras y los objetos. Uno agregado sin conexión todavía no: la base no lo conoce. */
function costTargets(copy: SheetCopy, rows: SheetEditing["rows"]) {
  const fresh = new Set(rows.filter((row) => row.do === "add-item").map((row) => row.id));
  return [
    ...copy.modules
      .flatMap((one) => one.fields)
      .filter((field) => field.kind === "resource")
      .map((field) => ({ value: `resource:${field.key}`, label: field.label })),
    ...copy.items
      .filter((item) => !fresh.has(item.id))
      .map((item) => ({ value: `item:${item.id}`, label: item.name })),
  ];
}
type CostRow = { id: number; target: string; amount: string };
const costRow = (cost: AbilityCost, id: number): CostRow => ({
  id,
  target: cost.kind === "item" ? `item:${cost.itemId}` : `resource:${cost.key}`,
  amount: String(cost.amount),
});
/** (los datos, en el mismo orden que en la copia: se comparan como texto) */
function costOf({ target, amount }: CostRow): AbilityCost | null {
  const much = Number(amount);
  if (!Number.isInteger(much) || much < 1 || much > 1_000_000) return null;
  const [kind, id = ""] = target.split(":");
  return kind === "item"
    ? { kind, itemId: id, amount: much }
    : { kind: "resource", key: id, amount: much };
}

const EMPTY = {
  name: "",
  category: null,
  level: null,
  rangeText: null,
  usesMax: null,
  recovery: "manual",
  costs: [],
  description: "",
} satisfies Partial<SheetCopyAbility>;

function AbilityForm({
  ability,
  editing,
  onClose,
}: {
  ability: SheetCopyAbility | null;
  editing: SheetEditing;
  onClose: () => void;
}) {
  const { copy, rows, wish, add } = editing;
  const start = ability ?? EMPTY;
  const [costs, setCosts] = useState(() => start.costs.map(costRow));
  const [problem, setProblem] = useState<string | null>(null);
  const targets = costTargets(copy, rows);
  const categories = [
    ...new Set([...copy.categories, ...(start.category ? [start.category] : [])]),
  ];
  const changeCost = (id: number, next: Partial<CostRow>) =>
    setCosts(costs.map((one) => (one.id === id ? { ...one, ...next } : one)));

  const save = (form: FormData) => {
    const { text, number } = readForm(form);
    const level = number("level", 0, 9999);
    const usesMax = number("usesMax", 1, 9999);
    const spent = costs.map(costOf);
    if (level === undefined || usesMax === undefined || spent.includes(null))
      return setProblem(t.badNumber);
    const name = text("name").trim();
    const next: Record<string, unknown> = {
      category: text("category") || null,
      level,
      rangeText: text("rangeText").trim() || null,
      usesMax,
      recovery: text("recovery"),
      ...(ability?.fixed?.includes("costs") ? {} : { costs: spent }),
      ...(form.has("description") ? { description: text("description") } : {}),
    };
    if (!ability) add("add-ability", name, next);
    else
      wish?.(
        ...Object.entries({ name, ...next }).map(([part, set]) => ({
          do: "ability" as const,
          target: ability.id,
          part,
          label: name,
          set,
        })),
      );
    onClose();
  };

  return (
    <EditForm problem={problem} onSave={save} onClose={onClose}>
      <label>
        {t.name}
        <input name="name" required maxLength={120} pattern=".*\S.*" defaultValue={start.name} />
      </label>
      {categories.length > 0 && (
        <label>
          {t.category}
          <select name="category" defaultValue={start.category ?? ""}>
            <option value="">{t.noneChosen}</option>
            {categories.map((category) => (
              <option key={category}>{category}</option>
            ))}
          </select>
        </label>
      )}
      <label>
        {t.level}
        <input name="level" inputMode="numeric" defaultValue={numberText(start.level)} />
      </label>
      <label>
        {t.range}
        <input name="rangeText" maxLength={120} defaultValue={start.rangeText ?? ""} />
      </label>
      {ability?.fixed?.includes("costs") ? (
        <p className="nota">{t.costsOnline}</p>
      ) : (
        targets.length > 0 && (
          <fieldset>
            <legend>{t.costs}</legend>
            {costs.map((cost) => (
              <div key={cost.id} className="costo">
                <input
                  aria-label={t.costAmount}
                  inputMode="numeric"
                  value={cost.amount}
                  onChange={(event) => changeCost(cost.id, { amount: event.target.value })}
                />
                <select
                  aria-label={t.costOf}
                  value={cost.target}
                  onChange={(event) => changeCost(cost.id, { target: event.target.value })}
                >
                  {targets.map((one) => (
                    <option key={one.value} value={one.value}>
                      {one.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="suave"
                  aria-label={t.removeCost}
                  onClick={() => setCosts(costs.filter((one) => one !== cost))}
                >
                  ×
                </button>
              </div>
            ))}
            {costs.length < MAX_COSTS && (
              <button
                type="button"
                className="suave"
                onClick={() =>
                  setCosts([
                    ...costs,
                    {
                      id: Math.max(-1, ...costs.map((one) => one.id)) + 1,
                      target: targets[0]!.value,
                      amount: "1",
                    },
                  ])
                }
              >
                {t.addCost}
              </button>
            )}
          </fieldset>
        )
      )}
      <label>
        {t.usesMax}
        <input name="usesMax" inputMode="numeric" defaultValue={numberText(start.usesMax)} />
        <span className="nota">{t.usesMaxHint}</span>
      </label>
      <label>
        {t.recovery}
        <select name="recovery" defaultValue={start.recovery}>
          {Object.entries(sheetChangeText.recovery).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {ability?.fixed?.includes("description") ? (
        <p className="nota">{`${t.description}: ${t.links}`}</p>
      ) : (
        <label>
          {t.description}
          <textarea name="description" rows={3} maxLength={2000} defaultValue={start.description} />
        </label>
      )}
    </EditForm>
  );
}
