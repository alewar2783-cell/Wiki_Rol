import { offlineAppText } from "@/i18n/sin-conexion";
import type { SheetCopyField } from "@/lib/offline/own-copy";
import type { SheetEditing } from "./changing";
import { NumberInput, TextInput } from "./inputs";

const t = offlineAppText.change;

/** Lo que el jugador cambia sin conexión. Un número con fórmula y el límite de un espacio, no. */
export const canChange = (field: SheetCopyField) =>
  field.kind !== "slot" && !(field.kind === "number" && field.formula);

/** Los controles de un campo de la ficha: los mismos valores que se cambian en la web. */
export function FieldEditor({
  field,
  wish,
}: {
  field: SheetCopyField;
  wish: NonNullable<SheetEditing["wish"]>;
}) {
  const { id: target, label, value, step } = field;
  const of = (part: string) => ({ do: "field" as const, target, part, label });
  const number = (part: string, name: string, options: { amount?: boolean } = {}) => (
    <NumberInput
      label={name}
      value={value[part]}
      {...(step ? { step } : {})}
      {...(field.coin ? { min: 0, whole: true } : {})}
      {...options}
      // Una moneda sin número es 0, como en la web
      onSet={(next) => wish({ ...of(part), set: field.coin ? (next ?? 0) : next })}
      onAdd={(add) => wish({ ...of(part), add })}
    />
  );
  switch (field.kind) {
    case "number":
      return number("number", label, { amount: Boolean(field.coin) });
    case "resource":
      return (
        <>
          {number("current", label, { amount: true })}
          {!field.formula && (
            <>
              <span className="nota">{t.max(label)}</span>
              {number("max", t.max(label))}
            </>
          )}
        </>
      );
    case "training":
      return (
        <>
          {number("current", label)}
          <span className="nota">{t.target(label)}</span>
          {number("target", t.target(label))}
        </>
      );
    case "checkbox":
    case "status": {
      const part = field.kind === "status" ? "on" : "checked";
      const on = value[part] === true;
      return (
        <button
          type="button"
          className="suave"
          role="switch"
          aria-checked={on}
          aria-label={label}
          onClick={() => wish({ ...of(part), set: !on })}
        >
          {on ? offlineAppText.sheetView.yes : offlineAppText.sheetView.no}
        </button>
      );
    }
    case "text":
    case "dice": {
      const part = field.kind === "text" ? "text" : "notation";
      const text = value[part];
      return (
        <TextInput
          label={label}
          value={typeof text === "string" ? text : ""}
          long={field.kind === "text"}
          maxLength={field.kind === "text" ? 20_000 : 500}
          onSet={(set) => wish({ ...of(part), set })}
        />
      );
    }
    case "slot":
      return null;
  }
}
