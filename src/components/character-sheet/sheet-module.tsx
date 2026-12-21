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
import { meterPercent, primaryGroups } from "@/lib/sheets/stat-groups";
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

/** El grupo Básico va primero aunque el módulo no tenga Armadura, si hay barras para mostrar. */
function withBasics<T extends { key: string; fields: unknown[] }>(groups: T[], bars: number): T[] {
  if (bars === 0 || groups.some((group) => group.key === "basico")) return groups;
  return [{ key: "basico", fields: [] } as unknown as T, ...groups];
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
  basics = [],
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
   * de pestaña con un título grande y cada campo en una tarjeta (nombre arriba, valor grande);
   * «primary»: las Primarias en grupos (Defensa, Movimiento y alcance, Daño); «meters»: filas en dos
   * columnas con una barra (roja si el número es negativo; en un entrenamiento, lo que falta).
   */
  variant?: "rows" | "chips" | "tiles" | "cards" | "primary" | "meters";
  /** En la columna de al lado: las tarjetas van de a dos. */
  narrow?: boolean;
  /** En las Primarias, el máximo de cada barra del personaje (van al grupo Básico). */
  basics?: { id: string; label: string; value: string }[];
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
  const addForm = arrange && allowAdd && (
    <AddFieldForm
      moduleLabel={module.label}
      onAdd={(label, kind, display) => onAdd(module.id, label, kind, display)}
      bars={worldBars}
    />
  );
  if (variant === "primary") {
    const groupLabels = es.sheets.primaryGroups;
    return (
      <FoldSection
        sheetId={foldIn ?? ""}
        foldKey={`module:${module.id}`}
        title={es.sheets.primaries}
        icon={moduleIcon(module, fields)}
        actions={publicToggle}
      >
        {/* Cada grupo crece según cuántas tarjetas tiene: las filas se llenan sin huecos */}
        <div className="flex flex-wrap items-stretch gap-3">
          {withBasics(primaryGroups(others), basics.length).map((group) => {
            const tiles = group.fields.length + (group.key === "basico" ? basics.length : 0);
            return (
              <section
                key={group.key}
                aria-label={groupLabels[group.key]}
                style={{ flexGrow: tiles, flexBasis: `${Math.min(tiles, 3) * 150}px` }}
                className="bg-wiki-canvas min-w-0 rounded-[var(--wiki-radius-panel)] px-3.5 pt-2.5 pb-3"
              >
                <h3 className="text-wiki-muted mb-2 text-xs font-semibold tracking-wide uppercase">
                  {groupLabels[group.key]}
                </h3>
                <div className="flex flex-wrap gap-2">
                  {group.key === "basico" &&
                    basics.map((bar) => (
                      <div
                        key={bar.id}
                        className="bg-wiki-panel/60 min-w-0 flex-[1_1_140px] rounded-[var(--wiki-radius-panel)] px-3 py-2"
                      >
                        <span className="text-wiki-muted line-clamp-2 text-[10.5px] font-bold tracking-[.08em] uppercase">
                          {es.sheets.maxOf(bar.label)}
                        </span>
                        <span className="font-display mt-1 block text-[22px] leading-tight font-bold tabular-nums">
                          {bar.value}
                        </span>
                      </div>
                    ))}
                  {group.fields.map((field) => (
                    <div
                      key={field.id}
                      className="bg-wiki-panel/60 min-w-0 flex-[1_1_140px] rounded-[var(--wiki-radius-panel)] px-3 py-2"
                    >
                      {row(field, true)}
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
          {addForm}
        </div>
      </FoldSection>
    );
  }
  if (variant === "meters") {
    const meter = (field: SheetField) => {
      if (field.kind === "training") {
        const current = Number(field.value.current ?? 0);
        const target = Number(field.value.target ?? 0);
        return { percent: target > 0 ? meterPercent(current, target) : 0, negative: false };
      }
      const display = fieldDisplay(field, context.variables);
      const value = display.kind === "value" ? display.number : null;
      return value === null ? null : { percent: meterPercent(value), negative: value < 0 };
    };
    return (
      <FoldSection
        sheetId={foldIn ?? ""}
        foldKey={`module:${module.id}`}
        title={module.label}
        icon={moduleIcon(module, fields)}
        actions={publicToggle}
      >
        <div className="bg-wiki-canvas grid gap-x-6 gap-y-2.5 rounded-[var(--wiki-radius-panel)] px-3.5 py-3 pane-md:grid-cols-2">
          {fields.map((field) => {
            const bar = meter(field);
            return (
              <div key={field.id} className="flex min-w-0 flex-col gap-1">
                {row(field)}
                {bar && (
                  <div className="bg-wiki-panel h-1 overflow-hidden rounded-full">
                    <div
                      className={`h-full rounded-full ${bar.negative ? "bg-wiki-danger" : "bg-wiki-accent"}`}
                      style={{ width: `${bar.percent}%` }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {addForm}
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
