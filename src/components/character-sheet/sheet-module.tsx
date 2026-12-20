"use client";

import { es } from "@/i18n/es";
import type { PlayerFieldKind, ResourceDisplay } from "@/lib/sheets/definition";
import type { Breakdown, EffectLine, EffectTarget, SheetEffects } from "@/lib/sheets/effects";
import type { EffectLineInput } from "./effects/effect-lines-model";
import type { EffectOutcome } from "@/server/actions/effects";
import {
  fieldDisplay,
  type SheetField,
  type SheetModule,
  type sheetVariables,
} from "@/lib/sheets/variables";
import { AddFieldForm } from "./add-field-form";
import { FoldCard } from "./fold-card";
import { useSheetLayout } from "./use-sheet-layout";
import { type FieldActions, SheetFieldView } from "./sheet-field";

export type ModuleContext = {
  variables: ReturnType<typeof sheetVariables>;
  /** Los efectos de la ficha, según quién mira (nulo si no los ve). */
  effects: SheetEffects | null;
  /** El desglose de cada número que un efecto cambia, por clave. */
  breakdowns: Record<string, Breakdown>;
  /** Abre el desglose de un número. */
  onOpenBreakdown: (breakdown: Breakdown) => void;
  /** Los números que un efecto puede cambiar en esta ficha. */
  targets: EffectTarget[];
  /** Los renglones de un origen (un estado, un objeto…), tal como los mandó el servidor; la misma lista mientras no cambien. */
  linesOf: (kind: "item" | "status" | "temp", id: string) => EffectLine[];
  /** Guarda los renglones de un origen. */
  onSaveEffects: (
    kind: "item" | "status" | "temp",
    id: string,
    lines: EffectLineInput[],
  ) => Promise<EffectOutcome>;
  /** Los renglones tal como están ahora (lo equipado y lo prendido, al instante). */
  liveLines: EffectLine[];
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

/** El título de un módulo y, para el GM, si los compañeros de partida lo ven. */
export function ModuleHeader({ module, context }: { module: SheetModule; context: ModuleContext }) {
  return (
    <header className="border-wiki-border flex items-center justify-between gap-2 border-b pb-0.5">
      <h3 className="text-wiki-muted text-xs font-semibold tracking-wide uppercase">
        {module.label}
      </h3>
      {context.isGm && context.canEdit && (
        <label className="text-wiki-muted flex items-center gap-1 text-xs">
          <input
            type="checkbox"
            aria-label={es.sheets.publicModule(module.label)}
            checked={module.isPublic}
            onChange={(event) => context.onPublic(module.id, event.target.checked)}
          />
          {es.sheets.public}
        </label>
      )}
    </header>
  );
}

/** Un módulo de la ficha: su título, sus campos y (si se puede) agregar uno propio. */
export function SheetModuleView({
  module,
  fields,
  context,
  allowAdd = true,
  foldIn,
}: {
  module: SheetModule;
  fields: SheetField[];
  context: ModuleContext;
  /** Los espacios los pone el molde: ahí no se agregan campos propios. */
  allowAdd?: boolean;
  /** La ficha donde se recuerda si la tarjeta está plegada; sin ella, la tarjeta no se pliega. */
  foldIn?: string;
}) {
  const layout = useSheetLayout(foldIn ?? "");
  const { variables, canEdit, isGm, errors, actions, onAdd } = context;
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
      breakdown={context.breakdowns[field.key] ?? null}
      maxBreakdown={context.breakdowns[`${field.key}_max`] ?? null}
      onOpenBreakdown={context.onOpenBreakdown}
      statusEffects={
        field.kind === "status" && context.effects
          ? {
              lines: context.linesOf("status", field.id),
              targets: context.targets,
              recipe: context.effects.recipe,
              onSave: (lines) => context.onSaveEffects("status", field.id, lines),
            }
          : null
      }
    />
  );
  const content = (
    <>
      {statuses.length > 0 && <div className="flex flex-wrap gap-1">{statuses.map(row)}</div>}
      {others.map(row)}
      {canEdit && allowAdd && (
        <AddFieldForm
          moduleLabel={module.label}
          onAdd={(label, kind, display) => onAdd(module.id, label, kind, display)}
        />
      )}
    </>
  );
  if (foldIn) {
    const key = `module:${module.id}`;
    return (
      <FoldCard
        title={module.label}
        folded={layout.folded(key)}
        onToggle={() => layout.toggleFold(key)}
        actions={
          isGm && canEdit ? (
            <label className="text-wiki-muted flex items-center gap-1 text-xs">
              <input
                type="checkbox"
                aria-label={es.sheets.publicModule(module.label)}
                checked={module.isPublic}
                onChange={(event) => context.onPublic(module.id, event.target.checked)}
              />
              {es.sheets.public}
            </label>
          ) : null
        }
      >
        {content}
      </FoldCard>
    );
  }
  return (
    <section aria-label={module.label} className="flex flex-col gap-1">
      <ModuleHeader module={module} context={context} />
      {content}
    </section>
  );
}
