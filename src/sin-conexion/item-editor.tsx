import { type FormEvent, useEffect, useState } from "react";
import { offlineAppText } from "@/i18n/sin-conexion";
import type { SheetCopy, SheetCopyItem } from "@/lib/offline/own-copy";
import { isGrade, takesGrade } from "@/lib/sheets/item-labels";
import { parseAtLeast } from "@/lib/sheets/variables";
import type { SheetEditing } from "./changing";
import { NumberInput, numberText, useStay } from "./inputs";
import { BACK_EVENT } from "./reconnect";

// Agregar, editar, equipar, gastar y borrar objetos sin conexión (T6c). El catálogo del mundo y enviar un objeto a un
// compañero piden internet.

const t = offlineAppText.change;

const slotFields = (copy: SheetCopy) =>
  copy.modules.flatMap((one) => one.fields).filter((field) => field.kind === "slot");

/** ¿Entra en su espacio, con lo que ya lleva puesto? La base lo vuelve a mirar al llegar. */
function fits(copy: SheetCopy, item: SheetCopyItem): boolean {
  const slot = slotFields(copy).find((field) => field.key === item.slot);
  if (!slot) return true;
  const used = copy.items
    .filter((one) => one.equipped && one.slot === item.slot && one.id !== item.id)
    .reduce((sum, one) => sum + one.slotCost, 0);
  const { capacity } = slot.value;
  return used + item.slotCost <= (typeof capacity === "number" ? capacity : 0);
}

/** Lo que se puede hacer con un objeto. */
export function ItemActions({ item, editing }: { item: SheetCopyItem; editing: SheetEditing }) {
  const { copy, wish, remove } = editing;
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(false);
  if (!wish) return null;
  if (open) return <ItemForm item={item} editing={editing} onClose={() => setOpen(false)} />;
  const of = (part: string) => ({ do: "item" as const, target: item.id, part, label: item.name });
  const count = (part: "quantity" | "uses", label: string) => (
    <div>
      <span className="nota">{label}</span>
      <NumberInput
        label={`${item.name}: ${label}`}
        value={item[part]}
        min={0}
        whole
        onSet={(set) => wish({ ...of(part), set: set ?? 0 })}
        onAdd={(add) => wish({ ...of(part), add })}
      />
    </div>
  );
  return (
    <div className="editar">
      {count("quantity", t.quantity)}
      {item.uses !== null && count("uses", t.uses)}
      {full && <p role="alert">{t.slotFull}</p>}
      <div className="acciones">
        <button
          type="button"
          className="suave"
          onClick={() => {
            const room = item.equipped || fits(copy, item);
            setFull(!room);
            if (room) wish({ ...of("equipped"), set: !item.equipped });
          }}
        >
          {item.equipped ? t.unequip : t.equip}
        </button>
        <button type="button" className="suave" onClick={() => setOpen(true)}>
          {t.editItem}
        </button>
        <button
          type="button"
          className="suave"
          onClick={() => window.confirm(t.confirmDelete(item.name)) && remove(item)}
        >
          {t.deleteItem}
        </button>
      </div>
    </div>
  );
}

export function AddItem({ editing }: { editing: SheetEditing }) {
  const [open, setOpen] = useState(false);
  if (!editing.wish) return null;
  return open ? (
    <section className="panel" aria-label={t.newItem}>
      <h2>{t.newItem}</h2>
      <ItemForm item={null} editing={editing} onClose={() => setOpen(false)} />
    </section>
  ) : (
    <p>
      <button type="button" onClick={() => setOpen(true)}>
        {t.addItem}
      </button>
    </p>
  );
}

const EMPTY = {
  name: "",
  quantity: 1,
  uses: null,
  types: [],
  rarity: null,
  grade: null,
  slot: null,
  slotCost: 1,
  description: "",
} satisfies Partial<SheetCopyItem>;

function ItemForm({
  item,
  editing,
  onClose,
}: {
  item: SheetCopyItem | null;
  editing: SheetEditing;
  onClose: () => void;
}) {
  const { copy, wish, add } = editing;
  const { itemOptions } = copy;
  const start = item ?? EMPTY;
  const [types, setTypes] = useState<string[]>(start.types);
  const [slot, setSlot] = useState(start.slot);
  const [problem, setProblem] = useState<string | null>(null);
  const [back, setBack] = useState(false);
  useStay(true);
  useEffect(() => {
    const onBack = () => setBack(true);
    window.addEventListener(BACK_EVENT, onBack);
    return () => window.removeEventListener(BACK_EVENT, onBack);
  }, []);
  const slots = slotFields(copy);
  const graded = takesGrade({ types, grade: start.grade }, itemOptions.graded);
  // Un tipo que el GM ya sacó de la lista sigue siendo de este objeto
  const allTypes = [...new Set([...itemOptions.types, ...start.types])];
  const rarities = [...new Set([...itemOptions.rarities, ...(start.rarity ? [start.rarity] : [])])];

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "");
    /** `undefined`: no es un número que valga. */
    const number = (name: string, min: number, max = 1_000_000) => {
      const parsed = parseAtLeast(text(name), min);
      if (!parsed.ok || (parsed.value !== null && parsed.value > max)) return undefined;
      return parsed.value;
    };
    const whole = (value: number | null | undefined) =>
      value === undefined || (value !== null && !Number.isInteger(value)) ? undefined : value;
    const name = text("name").trim();
    const quantity = item ? item.quantity : whole(number("quantity", 0));
    const uses = whole(number("uses", 0));
    const grade = graded ? number("grade", 1, 10) : start.grade;
    const cost = slot ? whole(number("slotCost", 1, 99)) : start.slotCost;
    if (
      quantity === undefined ||
      uses === undefined ||
      grade === undefined ||
      cost === undefined ||
      (grade !== null && !isGrade(grade))
    )
      return setProblem(t.badNumber);
    const next: Record<string, unknown> = {
      quantity: quantity ?? 0,
      uses,
      types,
      rarity: text("rarity") || null,
      grade,
      slot_key: slot,
      slot_cost: cost ?? 1,
      ...(form.has("description") ? { description: text("description") } : {}),
    };
    if (!item) add(name, next);
    else {
      const after = { ...item, slot, slotCost: cost ?? 1 };
      if (item.equipped && slot !== null && !fits(copy, after)) return setProblem(t.slotFull);
      if (item.fixed?.includes("slot_key")) {
        delete next.slot_key;
        delete next.slot_cost;
      }
      delete next.quantity;
      wish?.(
        ...Object.entries({ name, ...next }).map(([part, set]) => ({
          do: "item" as const,
          target: item.id,
          part,
          label: name,
          set,
        })),
      );
    }
    onClose();
  };

  return (
    <form className="editar" onSubmit={save}>
      <label>
        {t.name}
        <input name="name" required maxLength={120} pattern=".*\S.*" defaultValue={start.name} />
      </label>
      {!item && (
        <label>
          {t.quantity}
          <input name="quantity" inputMode="numeric" defaultValue={numberText(start.quantity)} />
        </label>
      )}
      <label>
        {t.uses}
        <input name="uses" inputMode="numeric" defaultValue={numberText(start.uses)} />
        <span className="nota">{t.usesHint}</span>
      </label>
      {allTypes.length > 0 && (
        <fieldset>
          <legend>{t.types}</legend>
          {allTypes.map((type) => (
            <label key={type} className="opcion">
              <input
                type="checkbox"
                checked={types.includes(type)}
                onChange={(event) =>
                  setTypes(
                    event.target.checked ? [...types, type] : types.filter((one) => one !== type),
                  )
                }
              />
              {type}
            </label>
          ))}
        </fieldset>
      )}
      {graded && (
        <label>
          {t.grade}
          <input name="grade" inputMode="decimal" defaultValue={numberText(start.grade)} />
        </label>
      )}
      {rarities.length > 0 && (
        <label>
          {t.rarity}
          <select name="rarity" defaultValue={start.rarity ?? ""}>
            <option value="">{t.noneChosen}</option>
            {rarities.map((rarity) => (
              <option key={rarity}>{rarity}</option>
            ))}
          </select>
        </label>
      )}
      {slots.length > 0 && !item?.fixed?.includes("slot_key") && (
        <label>
          {t.slot}
          <select value={slot ?? ""} onChange={(event) => setSlot(event.target.value || null)}>
            <option value="">{t.noSlot}</option>
            {slots.map((field) => (
              <option key={field.key} value={field.key}>
                {field.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {slot && (
        <label>
          {t.slotCost}
          <input name="slotCost" inputMode="numeric" defaultValue={numberText(start.slotCost)} />
        </label>
      )}
      {item?.fixed?.includes("description") ? (
        <p className="nota">{`${t.description}: ${t.links}`}</p>
      ) : (
        <label>
          {t.description}
          <textarea name="description" rows={3} maxLength={2000} defaultValue={start.description} />
        </label>
      )}
      {problem && <p role="alert">{problem}</p>}
      {back && <p role="status">{t.back}</p>}
      <div className="acciones">
        <button type="submit">{t.done}</button>
        <button type="button" className="suave" onClick={onClose}>
          {t.cancel}
        </button>
      </div>
    </form>
  );
}
