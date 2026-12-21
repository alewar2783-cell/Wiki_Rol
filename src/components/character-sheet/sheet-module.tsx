"use client";

import { missingBars } from "@/lib/sheets/bar-catalog";
import { ChartBarIcon } from "@/components/icons/chart-bar";
import { HeartbeatIcon } from "@/components/icons/heartbeat";
import { IdentificationCardIcon } from "@/components/icons/identification-card";
import { SparkleIcon } from "@/components/icons/sparkle";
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
import { FoldSection } from "./fold-section";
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
  /** Las barras del mundo (Vida, Maná…) que se suman con un clic a un módulo con barras. */
  barCatalog?: string[];
  /**
   * Se está acomodando la ficha («Editar»): se ven los ajustes de cada campo, «Público» y «Agregar
   * campo». Sin acomodar, la ficha se juega: los valores se cambian igual. Sin dato, se ven.
   */
  arranging?: boolean;
};

/** Si se ven los controles para acomodar la ficha (no los de jugar). */
export function isArranging(context: ModuleContext): boolean {
  return context.canEdit && context.arranging !== false;
}

/** El ícono de la tarjeta de un módulo, por su grupo y su contenido. */
function moduleIcon(module: SheetModule, fields: readonly SheetField[]) {
  if (fields.some((field) => field.kind === "resource"))
    return <HeartbeatIcon size={16} aria-hidden />;
  if (fields.some((field) => field.kind === "status") || module.key === "estados")
    return <SparkleIcon size={16} aria-hidden />;
  if (module.group === "stats") return <ChartBarIcon size={16} aria-hidden />;
  if (module.group === "trasfondo") return <IdentificationCardIcon size={16} aria-hidden />;
  return undefined;
}

/** Un atributo se tira con su modificador, si la ficha lo tiene (STR 16 → 1d20 + 3). */
function rollFormula(field: SheetField, fields: SheetField[]) {
  const modifier = `mod_${field.key}`;
  return `1d20 + @${fields.some((other) => other.key === modifier) ? modifier : field.key}`;
}

/** Un dato corto («Edad: 20»): va en una línea y en una tarjeta; lo largo y lo vacío, en un cuadro de texto. */
export function isShortFact(field: SheetField): boolean {
  if (field.kind !== "text") return false;
  const text = typeof field.value.text === "string" ? field.value.text.trim() : "";
  return text.length > 0 && text.length <= 40 && !text.includes("\n");
}

/** El título de un módulo y, para el GM, si los compañeros de partida lo ven. */
export function ModuleHeader({ module, context }: { module: SheetModule; context: ModuleContext }) {
  return (
    <header className="border-wiki-border flex items-center justify-between gap-2 border-b pb-0.5">
      <h3 className="text-wiki-muted text-xs font-semibold tracking-wide uppercase">
        {module.label}
      </h3>
      {context.isGm && isArranging(context) && (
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

/** Cómo se dibuja cada campo de un módulo (en una fila, o apilado en una tarjeta). */
export function fieldRenderer(
  module: SheetModule,
  fields: SheetField[],
  context: ModuleContext,
  foldIn: string | null,
) {
  const { variables, canEdit, isGm, errors, actions } = context;
  return function renderField(field: SheetField, stacked = false) {
    return (
      <SheetFieldView
        stacked={stacked}
        key={field.id}
        field={field}
        display={fieldDisplay(field, variables)}
        canEdit={canEdit}
        isGm={isGm}
        rollFormula={module.group === "stats" ? rollFormula(field, fields) : null}
        multiline={module.group === "trasfondo" && !isShortFact(field)}
        error={errors[field.id]}
        actions={actions}
        breakdown={context.breakdowns[field.key] ?? null}
        maxBreakdown={context.breakdowns[`${field.key}_max`] ?? null}
        onOpenBreakdown={context.onOpenBreakdown}
        showTools={isArranging(context)}
        layoutId={foldIn}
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
  };
}

/** Un módulo de la ficha: su título, sus campos y (si se puede) agregar uno propio. */
export function SheetModuleView({
  module,
  fields,
  context,
  allowAdd = true,
  foldIn,
  variant = "rows",
  narrow = false,
}: {
  module: SheetModule;
  fields: SheetField[];
  context: ModuleContext;
  /** Los espacios los pone el molde: ahí no se agregan campos propios. */
  allowAdd?: boolean;
  /** La ficha donde se recuerda si la tarjeta está plegada; sin ella, la tarjeta no se pliega. */
  foldIn?: string;
  /**
   * «chips»: cada campo en una pastilla, para la cabecera; «tiles»: en tarjetas; «cards»: una sección
   * de pestaña con un título grande y cada campo en una tarjeta (nombre arriba, valor grande).
   */
  variant?: "rows" | "chips" | "tiles" | "cards";
  /** En la columna de al lado: las tarjetas van de a dos. */
  narrow?: boolean;
}) {
  const layout = useSheetLayout(foldIn ?? "");
  const { isGm, onAdd } = context;
  const arrange = isArranging(context);
  // En un módulo con barras, las del mundo que todavía no tiene
  const worldBars = fields.some(
    (field) => field.kind === "resource" && field.config.display === "bar",
  )
    ? missingBars(
        context.barCatalog ?? [],
        fields.map((field) => field.label),
      )
    : [];
  const statuses = fields.filter((field) => field.kind === "status");
  const others = fields.filter((field) => field.kind !== "status");
  const row = fieldRenderer(module, fields, context, foldIn ?? null);
  const publicToggle =
    isGm && arrange ? (
      <label className="text-wiki-muted flex items-center gap-1 text-xs">
        <input
          type="checkbox"
          aria-label={es.sheets.publicModule(module.label)}
          checked={module.isPublic}
          onChange={(event) => context.onPublic(module.id, event.target.checked)}
        />
        {es.sheets.public}
      </label>
    ) : null;
  if (variant === "cards") {
    // Lo largo (un texto de varias líneas) ocupa toda la fila; lo demás, una tarjeta
    const wide = (field: SheetField) =>
      field.kind === "text" && module.group === "trasfondo" && !isShortFact(field);
    return (
      <FoldSection
        sheetId={foldIn ?? ""}
        foldKey={`module:${module.id}`}
        title={module.label}
        icon={moduleIcon(module, fields)}
        actions={publicToggle}
      >
        <div className="flex flex-col gap-2.5">
          {statuses.length > 0 && (
            <div className="flex flex-wrap gap-1">{statuses.map((f) => row(f))}</div>
          )}
          <div className="grid grid-cols-2 gap-2.5 pane-md:grid-cols-3 pane-xl:grid-cols-4">
            {others.map((field) => (
              <div
                key={field.id}
                className={`bg-wiki-canvas rounded-[var(--wiki-radius-panel)] px-3.5 py-2.5 ${wide(field) ? "col-span-full" : ""}`}
              >
                {wide(field) ? row(field) : row(field, true)}
              </div>
            ))}
          </div>
          {arrange && allowAdd && (
            <AddFieldForm
              moduleLabel={module.label}
              onAdd={(label, kind, display) => onAdd(module.id, label, kind, display)}
              bars={worldBars}
            />
          )}
        </div>
      </FoldSection>
    );
  }
  if (variant === "chips") {
    return (
      <section aria-label={module.label} className="flex flex-wrap items-center gap-2">
        {others.map((field) => (
          <div
            key={field.id}
            className="border-wiki-border bg-wiki-canvas/70 rounded-wiki flex items-center border px-2.5 py-0.5"
          >
            {row(field)}
          </div>
        ))}
        {arrange && allowAdd && (
          <AddFieldForm
            moduleLabel={module.label}
            onAdd={(label, kind, display) => onAdd(module.id, label, kind, display)}
            bars={worldBars}
          />
        )}
      </section>
    );
  }
  const content = (
    <>
      {statuses.length > 0 && (
        <div className="flex flex-wrap gap-1">{statuses.map((field) => row(field))}</div>
      )}
      {module.group === "trasfondo" && others.some(isShortFact) && (
        <div className="grid grid-cols-2 gap-2 pane-md:grid-cols-3">
          {others.filter(isShortFact).map((field) => (
            <div
              key={field.id}
              className="border-wiki-border bg-wiki-bg/60 rounded-wiki border px-3 py-1"
            >
              {row(field, true)}
            </div>
          ))}
        </div>
      )}
      {variant === "tiles" ? (
        <div className={`grid grid-cols-2 gap-2 ${narrow ? "" : "pane-lg:grid-cols-4"}`}>
          {others.map((field) => (
            <div
              key={field.id}
              className="bg-wiki-panel/60 rounded-[var(--wiki-radius-panel)] px-3 py-2"
            >
              {row(field, true)}
            </div>
          ))}
        </div>
      ) : (
        others
          .filter((field) => module.group !== "trasfondo" || !isShortFact(field))
          .map((field) => row(field))
      )}
      {arrange && allowAdd && (
        <AddFieldForm
          moduleLabel={module.label}
          onAdd={(label, kind, display) => onAdd(module.id, label, kind, display)}
          bars={worldBars}
        />
      )}
    </>
  );
  if (foldIn) {
    const key = `module:${module.id}`;
    return (
      <FoldCard
        title={module.label}
        icon={moduleIcon(module, fields)}
        folded={layout.folded(key)}
        onToggle={() => layout.toggleFold(key)}
        actions={publicToggle}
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
