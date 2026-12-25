"use client";

import { missingBars } from "@/lib/sheets/bar-catalog";
import { ChartBarIcon } from "@/components/icons/chart-bar";
import { CoinsIcon } from "@/components/icons/coins";
import { HeartbeatIcon } from "@/components/icons/heartbeat";
import { IdentificationCardIcon } from "@/components/icons/identification-card";
import type { IconComponent } from "@/components/icons/icon";
import { ShieldCheckIcon } from "@/components/icons/shield-check";
import { SwordIcon } from "@/components/icons/sword";
import { WindIcon } from "@/components/icons/wind";
import type { ReactNode } from "react";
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
import { AddBar, type NewBar } from "./add-bar";
import { type FieldArrange, ModuleTools } from "./arrange-tools";
import {
  areaModules,
  type Arrangement,
  canArrange,
  canMoveField,
  conversionsFor,
  type ConvertibleKind,
  variantFor,
  withOrder,
} from "@/lib/sheets/arrangement";
import { canGoToNotes, isOwnField, moveTargets } from "@/lib/sheets/field-changes";
import { fieldChangesText } from "@/i18n/field-changes";
import { AddFieldForm } from "./add-field-form";
import { attributeRoll } from "@/lib/sheets/attribute-roll";
import { coinColors } from "@/lib/sheets/resource-colors";
import { FoldCard } from "./fold-card";
import { sheetCard, sheetTile } from "./look";
import { StatusChips } from "./status-chips";
import { FoldSection, Segmented } from "./fold-section";
import {
  meterPercent,
  type PrimaryGroupKey,
  primaryGroups,
  statGroups,
} from "@/lib/sheets/stat-groups";
import { useSheetLayout } from "./use-sheet-layout";
import { type FieldActions, SheetFieldView } from "./sheet-field";
import { SortItem, SortList } from "./sortable";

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
    value?: Record<string, unknown>,
  ) => void;
  /** Suma una barra con su máximo, su tipo y su color. */
  onAddBar: (moduleId: string, bar: NewBar) => void;
  /** Suma varios recursos de una vez, en orden. */
  onAddBars?: (moduleId: string, bars: NewBar[]) => void;
  /** El acomodo de la ficha; sin él (o sin haberlo leído) no se puede acomodar. */
  arrangement?: {
    data: Arrangement;
    /** Los módulos que se ven, en orden. */
    modules: SheetModule[];
    fieldsOf: (moduleId: string) => SheetField[];
    change: (edit: (current: Arrangement) => Arrangement) => void;
    /** Mandar un campo propio a otro módulo, en la ficha misma (lo del molde se mueve solo en la vista). */
    onMove: (field: SheetField, target: { id: string; label: string }) => void;
    onConvert: (field: SheetField, kind: ConvertibleKind) => void;
    /** Pasar un campo propio a Notas; nulo si la ficha no tiene. */
    onNotes: ((field: SheetField) => void) | null;
  };
  /** Las barras del mundo (Vida, Maná…) que se suman con un clic a un módulo con barras. */
  barCatalog?: string[];
  /**
   * Se está acomodando la ficha («Editar»): se ven los ajustes de cada campo del molde y «Público».
   * Sin acomodar, la ficha se juega: los valores se cambian y se suman datos igual. Sin dato, se ven.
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

const GROUP_ICONS: Record<PrimaryGroupKey, IconComponent> = {
  basico: ShieldCheckIcon,
  movimiento: WindIcon,
  dano: SwordIcon,
  otras: ChartBarIcon,
};

/** Cuántos estados están puestos; nada si no hay ninguno. */
function activeCount(statuses: readonly SheetField[]): number | undefined {
  return statuses.filter((field) => field.value.on === true).length || undefined;
}

/** El ícono de la tarjeta de un módulo, por su grupo y su contenido. */
function moduleIcon(module: SheetModule, fields: readonly SheetField[]) {
  if (fields.some((field) => field.kind === "resource"))
    return <HeartbeatIcon size={16} aria-hidden />;
  if (fields.some((field) => field.config.coin_value !== undefined))
    return <CoinsIcon size={16} aria-hidden />;
  if (fields.some((field) => field.kind === "status") || module.key === "estados")
    return <SparkleIcon size={16} aria-hidden />;
  if (module.group === "stats") return <ChartBarIcon size={16} aria-hidden />;
  if (module.group === "trasfondo") return <IdentificationCardIcon size={16} aria-hidden />;
  return undefined;
}

/** Un dato corto («Edad: 20», un número): va en una línea y en una tarjeta; lo largo y lo vacío, en un cuadro de texto. */
export function isShortFact(field: SheetField): boolean {
  if (field.kind === "number") return true;
  if (field.kind !== "text") return false;
  const text = typeof field.value.text === "string" ? field.value.text.trim() : "";
  return text.length > 0 && text.length <= 40 && !text.includes("\n");
}

/** Para el GM, al acomodar: si los compañeros de partida ven este módulo. */
export function PublicToggle({ module, context }: { module: SheetModule; context: ModuleContext }) {
  if (!context.isGm || !isArranging(context)) return null;
  return (
    <label className="text-wiki-muted flex items-center gap-1.5 text-xs pointer-coarse:min-h-11">
      <input
        type="checkbox"
        aria-label={es.sheets.publicModule(module.label)}
        checked={module.isPublic}
        onChange={(event) => context.onPublic(module.id, event.target.checked)}
      />
      {es.sheets.public}
    </label>
  );
}

/** El título de un módulo y, para el GM, si los compañeros de partida lo ven. */
export function ModuleHeader({ module, context }: { module: SheetModule; context: ModuleContext }) {
  return (
    <header className="border-wiki-border flex items-center justify-between gap-2 border-b pb-0.5">
      <h3 className="text-wiki-muted text-xs font-semibold tracking-wide uppercase">
        {module.label}
      </h3>
      <PublicToggle module={module} context={context} />
    </header>
  );
}

/** Guarda el orden nuevo de unos campos de un módulo; nulo si ahora no se puede acomodar. */
export function fieldSorter(
  module: SheetModule,
  context: ModuleContext,
): ((ids: string[]) => void) | null {
  const { arrangement } = context;
  if (!arrangement || !isArranging(context) || !canArrange(module)) return null;
  return (ids) =>
    arrangement.change((current) => ({
      ...current,
      fieldOrder: withOrder(current.fieldOrder, ids),
    }));
}

/** Guarda el orden nuevo de los módulos que se ven juntos; nulo si ahora no se puede acomodar. */
export function moduleSorter(context: ModuleContext): ((ids: string[]) => void) | null {
  const { arrangement } = context;
  if (!arrangement || !isArranging(context)) return null;
  return (ids) =>
    arrangement.change((current) => ({
      ...current,
      moduleOrder: withOrder(current.moduleOrder, ids),
    }));
}

/** Guarda el orden nuevo de los grupos de habilidades o de las de un grupo; nulo si ahora no se puede acomodar. */
export function abilitySorter(
  context: ModuleContext,
): ((key: "categoryOrder" | "abilityOrder", ids: string[]) => void) | null {
  const { arrangement } = context;
  if (!arrangement || !isArranging(context)) return null;
  return (key, ids) =>
    arrangement.change((current) => ({ ...current, [key]: withOrder(current[key], ids) }));
}

/** Los campos que se ordenan: uno que el GM oculta no, porque el orden guardado (que el jugador recibe) lo delataría. */
export const sortableFields = (fields: readonly SheetField[]): string[] =>
  fields.filter((field) => !field.isHidden).map((field) => field.id);

/** Cómo se dibuja cada campo de un módulo (en una fila, o apilado en una tarjeta). */
export function fieldRenderer(
  module: SheetModule,
  fields: SheetField[],
  context: ModuleContext,
  foldIn: string | null,
) {
  const { variables, canEdit, isGm, errors, actions } = context;
  const arrangement = isArranging(context) && canArrange(module) ? context.arrangement : null;
  return function renderField(
    field: SheetField,
    stacked: boolean | "below" = false,
    /** Entre cuáles se sube y se baja; por defecto, los del módulo del mismo tipo (estado o no). */
    among?: readonly SheetField[],
  ) {
    const home = arrangement?.modules.find((one) => one.id === module.id);
    const arrange: FieldArrange | null =
      arrangement && home
        ? {
            siblings: sortableFields(
              among ??
                arrangement
                  .fieldsOf(module.id)
                  .filter((other) => (other.kind === "status") === (field.kind === "status")),
            ),
            targets: isOwnField(field)
              ? moveTargets(field, module.id, arrangement.modules).map((other) => ({
                  id: other.id,
                  // Un campo oculto no lo ven los compañeros ni en un módulo público
                  label:
                    other.isPublic && !module.isPublic && !field.isHidden
                      ? fieldChangesText.toPublic(other.label)
                      : other.label,
                }))
              : arrangement.modules
                  .filter((other) => other.id !== module.id && canMoveField(field, home, other))
                  .map((other) => ({ id: other.id, label: other.label })),
            kinds: conversionsFor(field),
            change: arrangement.change,
            onMove: (target) => arrangement.onMove(field, target),
            onConvert: (kind) => arrangement.onConvert(field, kind),
            onNotes:
              arrangement.onNotes && canGoToNotes(field)
                ? () => arrangement.onNotes?.(field)
                : null,
          }
        : null;
    return (
      <SheetFieldView
        arrange={arrange}
        stacked={stacked}
        key={field.id}
        field={field}
        display={fieldDisplay(field, variables)}
        canEdit={canEdit}
        isGm={isGm}
        rollFormula={module.group === "stats" ? attributeRoll(field.key, fields) : null}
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
  variant: fallback = "rows",
  basics = [],
  footer = null,
  headerActions = null,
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
  /** En las Primarias, el máximo de cada barra del personaje (van al grupo Básico). */
  basics?: { id: string; label: string; value: string }[];
  /** Lo que va al pie de la tarjeta (en Economía, el formulario de «Convertir»). */
  footer?: ReactNode;
  /** Botones en el título de la tarjeta. */
  headerActions?: ReactNode;
}) {
  const layout = useSheetLayout(foldIn ?? "");
  const { onAdd } = context;
  const arrange = isArranging(context);
  // La forma que eligió el jugador para este módulo, si eligió otra
  const chosen = canArrange(module)
    ? context.arrangement?.data.modules[module.id]?.view
    : undefined;
  const variant = variantFor(fallback, chosen);
  // Sumar un dato está siempre a la vista; en un módulo de barras ya está «Agregar barra»
  const canAdd =
    context.canEdit && allowAdd && (arrange || !fields.some((field) => field.kind === "resource"));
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
  const coins = coinColors(fields);
  const row = fieldRenderer(module, fields, context, foldIn ?? null);
  const onOrder = fieldSorter(module, context);
  /** Un campo en una lista que se ordena; sin acomodar va suelto, como siempre. */
  const sorted = (field: SheetField) =>
    onOrder ? (
      <SortItem key={field.id} id={field.id}>
        {row(field)}
      </SortItem>
    ) : (
      row(field)
    );
  const statusChips = statuses.length > 0 && (
    <SortList kind="field" ids={sortableFields(statuses)} onOrder={onOrder}>
      <StatusChips
        statuses={statuses}
        renderStatus={sorted}
        canEdit={context.canEdit}
        showAll={arrange}
      />
    </SortList>
  );
  const publicToggle = <PublicToggle module={module} context={context} />;
  const moduleTools =
    arrange && canArrange(module) && context.arrangement ? (
      <ModuleTools
        module={module}
        arrangement={context.arrangement.data}
        siblings={areaModules(
          context.arrangement.modules,
          module.group,
          context.arrangement.data.moduleOrder,
        )
          .filter(canArrange)
          .map((one) => one.id)}
        variant={fallback}
        change={context.arrangement.change}
      />
    ) : null;
  const headerTools = (
    <>
      {publicToggle}
      {moduleTools}
    </>
  );
  // «Agregar recurso» está donde ya hay recursos, o en un módulo de la cabecera que quedó vacío
  const addResource =
    context.canEdit &&
    allowAdd &&
    (others.some((field) => field.kind === "resource") ||
      (module.group === "hud" && fields.length === 0)) ? (
      <AddBar
        catalog={context.barCatalog ?? []}
        present={fields.map((field) => field.label)}
        onAdd={(bar) => context.onAddBar(module.id, bar)}
        onAddMany={(bars) => context.onAddBars?.(module.id, bars)}
      />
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
        actions={headerTools}
      >
        <div className="flex flex-col gap-2.5">
          {statusChips}
          <SortList
            kind="field"
            ids={sortableFields(others)}
            onOrder={onOrder}
            className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-2"
          >
            {others.map((field) => (
              <SortItem
                key={field.id}
                id={field.id}
                className={
                  wide(field)
                    ? `${sheetCard} col-span-full px-3.5 py-2.5`
                    : // Un recurso trae barra o puestos: necesita todo el ancho
                      `${sheetTile} px-3 py-2 ${field.kind === "resource" ? "col-span-full" : ""}`
                }
              >
                {wide(field) ? row(field) : row(field, true)}
              </SortItem>
            ))}
          </SortList>
          {addResource}
          {canAdd && (
            <AddFieldForm
              moduleLabel={module.label}
              onAdd={(...added) => onAdd(module.id, ...added)}
              bars={worldBars}
            />
          )}
        </div>
      </FoldSection>
    );
  }
  const addForm = canAdd && (
    <AddFieldForm
      moduleLabel={module.label}
      onAdd={(...added) => onAdd(module.id, ...added)}
      bars={worldBars}
    />
  );
  if (variant === "primary") {
    const groupLabels = es.sheets.primaryGroups;
    const groups = withBasics(primaryGroups(others), basics.length);
    const tilesIn = (group: (typeof groups)[number]) =>
      group.fields.length + (group.key === "basico" ? basics.length : 0);
    const [first, ...rest] = groups;
    const beside =
      first !== undefined &&
      rest.length > 0 &&
      rest.reduce((sum, group) => sum + tilesIn(group), 0) <= tilesIn(first);
    // Con pocas barras, Básico va en su propia fila: al lado de grupos más largos quedaba alto y vacío
    const short =
      first !== undefined && rest.length > 0 && rest.some((one) => tilesIn(one) > tilesIn(first));
    const compact = layout.compact("stats");
    const groupCard = (group: (typeof groups)[number], size: string) => {
      const Icon = GROUP_ICONS[group.key];
      return (
        <section
          key={group.key}
          aria-label={groupLabels[group.key]}
          className={`${sheetCard} flex min-w-0 flex-col px-3 pt-2.5 pb-3 ${size}`}
        >
          <h3 className="mb-2 flex items-center gap-2 text-[13.5px] font-bold">
            <Icon size={16} aria-hidden className="text-wiki-muted" />
            {groupLabels[group.key]}
          </h3>
          <SortList
            kind="field"
            ids={sortableFields(group.fields)}
            onOrder={onOrder}
            className={
              compact
                ? "divide-wiki-line flex flex-col divide-y [&>*]:py-1"
                : "flex flex-1 flex-wrap items-stretch gap-2"
            }
          >
            {group.key === "basico" &&
              basics.map((bar) => (
                <div
                  key={bar.id}
                  className={
                    compact
                      ? "flex items-center justify-between gap-2"
                      : `${sheetTile} flex flex-[1_1_104px] flex-col justify-center gap-1 px-2.5 py-2`
                  }
                >
                  <span
                    className={
                      compact
                        ? "text-sm"
                        : "text-wiki-muted text-[10.5px] font-bold tracking-[.06em] break-words hyphens-auto uppercase"
                    }
                  >
                    {es.sheets.statsView.max(bar.label)}
                  </span>
                  <span
                    className={`font-bold tabular-nums ${compact ? "text-[15px]" : "text-2xl leading-tight"}`}
                  >
                    {bar.value}
                  </span>
                </div>
              ))}
            {group.fields.map((field) => (
              <SortItem
                key={field.id}
                id={field.id}
                className={
                  compact
                    ? ""
                    : `${sheetTile} flex flex-[1_1_104px] flex-col justify-center px-2.5 py-2`
                }
              >
                {row(field, !compact, group.fields)}
              </SortItem>
            ))}
          </SortList>
        </section>
      );
    };
    return (
      <FoldSection
        sheetId={foldIn ?? ""}
        foldKey={`module:${module.id}`}
        title={es.sheets.primaries}
        icon={moduleIcon(module, fields)}
        actions={
          <>
            {headerTools}
            {/* Al acomodar manda «Ver como»: dos controles de tarjetas juntos confunden */}
            {!moduleTools && (
              <Segmented
                label={es.sheets.statsView.view}
                value={compact ? "compact" : "cards"}
                options={[
                  { value: "cards", label: es.sheets.statsView.cards },
                  { value: "compact", label: es.sheets.statsView.compact },
                ]}
                onChange={(value) => {
                  if ((value === "compact") !== compact) layout.toggleCompact("stats");
                }}
              />
            )}
          </>
        }
      >
        {/* Básico manda el alto y los demás se apilan al lado; si son muchos, cada grupo toma su fila.
            En los dos casos los casilleros crecen hasta llenar: no quedan huecos */}
        <div className={`flex flex-col gap-2.5 ${beside ? "pane-lg:flex-row" : ""}`}>
          {beside && first ? (
            <>
              {groupCard(first, "pane-lg:flex-[1.4_1_0]")}
              <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                {rest.map((group) => groupCard(group, "flex-auto"))}
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-stretch gap-2.5">
              {groups.map((group) =>
                groupCard(group, short && group === first ? "basis-full" : "flex-[1_1_240px]"),
              )}
            </div>
          )}
        </div>
        {addForm && <div className="mt-2.5">{addForm}</div>}
      </FoldSection>
    );
  }
  if (variant === "meters") {
    const meter = (field: SheetField) => {
      // Una casilla está puesta o no: no tiene nada que medir
      if (field.kind === "checkbox") return null;
      if (field.kind === "training") {
        const current = Number(field.value.current ?? 0);
        const target = Number(field.value.target ?? 0);
        return { percent: target > 0 ? meterPercent(current, target) : 0, negative: false };
      }
      const display = fieldDisplay(field, context.variables);
      const value = display.kind === "value" ? display.number : null;
      return value === null ? null : { percent: meterPercent(value), negative: value < 0 };
    };
    const parts = statGroups(fields);
    const titled = parts.some((part) => part.key !== "otras");
    return (
      <FoldSection
        sheetId={foldIn ?? ""}
        foldKey={`module:${module.id}`}
        title={module.label}
        icon={moduleIcon(module, fields)}
        actions={headerTools}
      >
        <div className="flex flex-wrap items-start gap-2.5">
          {parts.map((part) => (
            <section
              key={part.key}
              aria-label={titled ? es.sheets.statGroups[part.key] : undefined}
              className={`${sheetCard} min-w-0 flex-[1_1_300px] px-3.5 py-3`}
            >
              {titled && (
                <h3 className="mb-2 text-[13.5px] font-bold">{es.sheets.statGroups[part.key]}</h3>
              )}
              <SortList
                kind="field"
                ids={sortableFields(part.fields)}
                onOrder={onOrder}
                className={`grid gap-x-6 gap-y-2 ${parts.length === 1 ? "pane-md:grid-cols-2" : ""}`}
              >
                {part.fields.map((field) => {
                  const bar = meter(field);
                  return (
                    <SortItem key={field.id} id={field.id} className="flex min-w-0 flex-col gap-1">
                      {row(field)}
                      {bar && (
                        <div className="bg-wiki-bg/45 border-wiki-glass-line h-1.5 overflow-hidden rounded-full border">
                          <div
                            className={`h-full rounded-full ${bar.negative ? "bg-wiki-danger" : field.kind === "training" ? "bg-wiki-accent" : "bg-wiki-soft"}`}
                            style={{ width: `${bar.percent}%` }}
                          />
                        </div>
                      )}
                    </SortItem>
                  );
                })}
              </SortList>
            </section>
          ))}
        </div>
        {addResource && <div className="mt-2.5">{addResource}</div>}
        {canAdd && (
          <div className="mt-2.5">
            <AddFieldForm
              moduleLabel={module.label}
              onAdd={(...added) => onAdd(module.id, ...added)}
              bars={worldBars}
            />
          </div>
        )}
      </FoldSection>
    );
  }
  if (variant === "chips") {
    return (
      <section aria-label={module.label} className="flex flex-wrap items-center gap-2">
        {others.map((field) => (
          <div
            key={field.id}
            className="border-wiki-glass-line bg-wiki-glass rounded-wiki flex items-center border px-2.5 py-0.5"
          >
            {row(field)}
          </div>
        ))}
        {canAdd && (
          <AddFieldForm
            moduleLabel={module.label}
            onAdd={(...added) => onAdd(module.id, ...added)}
            bars={worldBars}
          />
        )}
      </section>
    );
  }
  const content = (
    <>
      {foldIn && moduleTools}
      {statusChips}
      {module.group === "trasfondo" && others.some(isShortFact) && (
        <SortList
          kind="field"
          ids={sortableFields(others.filter(isShortFact))}
          onOrder={onOrder}
          className="grid grid-cols-2 gap-2 pane-md:grid-cols-3"
        >
          {others.filter(isShortFact).map((field) => (
            <SortItem key={field.id} id={field.id} className={`${sheetTile} px-3 py-1.5`}>
              {row(field, true)}
            </SortItem>
          ))}
        </SortList>
      )}
      {variant === "tiles" ? (
        // Columnas iguales: un nombre largo se corta, no empuja a los demás
        <div className="grid grid-cols-2 gap-1.5 pane-md:grid-cols-[repeat(auto-fill,minmax(136px,1fr))]">
          {others.map((field) => {
            const color = coins[field.id];
            return (
              <div
                key={field.id}
                // Toda la ficha de la moneda lleva a su número: con el dedo, el número solo es chico
                onClick={(event) => {
                  if ((event.target as Element).closest("input, button, a, select, label")) return;
                  event.currentTarget.querySelector("input")?.focus();
                }}
                className={`${sheetTile} flex items-center gap-2.5 px-3 py-2`}
              >
                {color && (
                  <span
                    aria-hidden
                    className="size-[18px] shrink-0 rounded-full"
                    style={{ background: color }}
                  />
                )}
                <div className="min-w-0 flex-1">{row(field, color ? "below" : true)}</div>
              </div>
            );
          })}
        </div>
      ) : (
        others.length > 0 && (
          <SortList
            kind="field"
            ids={sortableFields(others)}
            onOrder={onOrder}
            className={
              others.some((field) => field.kind === "resource")
                ? "divide-wiki-line flex flex-col divide-y [&>*]:py-2.5 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0.5"
                : "flex flex-col gap-2"
            }
          >
            {others
              .filter((field) => module.group !== "trasfondo" || !isShortFact(field))
              .map(sorted)}
          </SortList>
        )
      )}
      {/* Sumar un recurso es de jugar: no pide «Editar» */}
      {addResource}
      {canAdd && (
        <AddFieldForm
          moduleLabel={module.label}
          onAdd={(...added) => onAdd(module.id, ...added)}
          bars={worldBars}
        />
      )}
      {footer}
    </>
  );
  if (foldIn) {
    const key = `module:${module.id}`;
    return (
      <FoldCard
        title={module.label}
        icon={moduleIcon(module, fields)}
        count={module.key === "estados" || statuses.length > 0 ? activeCount(statuses) : undefined}
        folded={layout.folded(key)}
        onToggle={() => layout.toggleFold(key)}
        actions={
          <>
            {publicToggle}
            {headerActions}
          </>
        }
      >
        {content}
      </FoldCard>
    );
  }
  return (
    <section aria-label={module.label} className="flex flex-col gap-1">
      <ModuleHeader module={module} context={context} />
      {moduleTools}
      {content}
    </section>
  );
}
