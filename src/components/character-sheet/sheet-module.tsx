"use client";

import { es } from "@/i18n/es";
import type { PlayerFieldKind, ResourceDisplay } from "@/lib/sheets/definition";
import {
  fieldDisplay,
  type SheetField,
  type SheetModule,
  type sheetVariables,
} from "@/lib/sheets/variables";
import { AddFieldForm } from "./add-field-form";
import { type FieldActions, SheetFieldView } from "./sheet-field";

export type ModuleContext = {
  variables: ReturnType<typeof sheetVariables>;
  canEdit: boolean;
  isGm: boolean;
  errors: Record<string, string>;
  actions: FieldActions;
  onPublic: (moduleId: string, isPublic: boolean) => void;
  onAdd: (
    moduleId: string,
    label: string,
    kind: PlayerFieldKind,
    display: ResourceDisplay | null,
  ) => void;
};

/** Un atributo se tira con su modificador, si la ficha lo tiene (STR 16 → 1d20 + 3). */
function rollFormula(field: SheetField, fields: SheetField[]) {
  const modifier = `mod_${field.key}`;
  return `1d20 + @${fields.some((other) => other.key === modifier) ? modifier : field.key}`;
}

/** Un módulo de la ficha: su título, sus campos y (si se puede) agregar uno propio. */
export function SheetModuleView({
  module,
  fields,
  context,
}: {
  module: SheetModule;
  fields: SheetField[];
  context: ModuleContext;
}) {
  const { variables, canEdit, isGm, errors, actions, onPublic, onAdd } = context;
  const statuses = fields.filter((field) => field.kind === "status");
  const others = fields.filter((field) => field.kind !== "status");
  const row = (field: SheetField) => (
    <SheetFieldView
      key={field.id}
      field={field}
      display={fieldDisplay(field, variables)}
      canEdit={canEdit}
      isGm={isGm}
      rollFormula={module.group === "stats" ? rollFormula(field, fields) : null}
      multiline={module.group === "trasfondo"}
      error={errors[field.id]}
      actions={actions}
    />
  );
  return (
    <section aria-label={module.label} className="flex flex-col gap-1">
      <header className="border-wiki-border flex items-center justify-between gap-2 border-b pb-0.5">
        <h3 className="text-wiki-muted text-xs font-semibold tracking-wide uppercase">
          {module.label}
        </h3>
        {isGm && canEdit && (
          <label className="text-wiki-muted flex items-center gap-1 text-xs">
            <input
              type="checkbox"
              aria-label={es.sheets.publicModule(module.label)}
              checked={module.isPublic}
              onChange={(event) => onPublic(module.id, event.target.checked)}
            />
            {es.sheets.public}
          </label>
        )}
      </header>
      {statuses.length > 0 && <div className="flex flex-wrap gap-1">{statuses.map(row)}</div>}
      {others.map(row)}
      {canEdit && (
        <AddFieldForm
          moduleLabel={module.label}
          onAdd={(label, kind, display) => onAdd(module.id, label, kind, display)}
        />
      )}
    </section>
  );
}
