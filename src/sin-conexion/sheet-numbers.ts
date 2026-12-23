import type { SheetCopy, SheetCopyField } from "@/lib/offline/own-copy";
import type { RollValues } from "@/lib/offline/rolls";
import { resourceMaxes } from "@/lib/sheets/ability-use";
import { resolveSheetEffects } from "@/lib/sheets/effects";
import { fieldDisplay, sheetDiceNotations, type SheetField } from "@/lib/sheets/variables";
import { offlineAppText } from "@/i18n/sin-conexion";

const t = offlineAppText.sheetView;

/** Los números de una ficha guardada, calculados en el dispositivo con el mismo motor que la web (src/engines). */
export function sheetNumbers(copy: SheetCopy): {
  show: (field: SheetCopyField) => string;
  /** El máximo de cada barra, con fórmulas y efectos: al usar una habilidad dice hasta dónde puede bajar. */
  maxes: Record<string, number>;
  /** Con qué se tira (T6d): @fuerza y los dados de la ficha. */
  values: RollValues;
} {
  const asField = (field: SheetCopyField, moduleId: string): SheetField => ({
    id: `${moduleId}:${field.key}`,
    moduleId,
    key: field.key,
    label: field.label,
    kind: field.kind,
    config: field.unit ? { unit: field.unit } : {},
    value: field.value,
    formula: field.formula,
    origin: "template",
    isHidden: false,
    position: "",
  });
  const fields = copy.modules.flatMap((module) =>
    module.fields.map((field) => asField(field, module.id)),
  );
  const { variables, diceBonus } = resolveSheetEffects(
    fields,
    copy.locked,
    {
      recipe: { steps: copy.effects.steps },
      ownRecipe: false,
      lines: copy.effects.lines.map((line) => ({
        ...line,
        id: null,
        sourceKind: null,
        sourceId: null,
        sourceName: null,
        hidden: false,
        active: true,
      })),
      temps: [],
    },
    [],
  );
  const dice = sheetDiceNotations(fields, diceBonus);
  const show = (field: SheetCopyField) => {
    if (field.kind === "dice") return dice[field.key] ?? t.noValue;
    const shown = fieldDisplay(asField(field, ""), variables);
    if (shown.kind === "locked") return t.locked;
    // Una fórmula con un error se arregla con internet: acá solo se lee que no hay resultado
    if (shown.kind === "error") return t.noValue;
    return shown.text || t.noValue;
  };
  return { show, maxes: resourceMaxes(fields, variables), values: { variables, dice } };
}
