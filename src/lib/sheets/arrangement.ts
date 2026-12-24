import type { SheetField, SheetModule } from "./variables";
import {
  IDENTITY_MODULE,
  type ResourceDisplay,
  resourceDisplays,
  type SheetFieldKind,
} from "./definition";

// Cómo acomodó cada uno su ficha: qué módulo se ve cómo, en qué orden, qué oculta de su vista y cómo se
// dibuja cada recurso. Va aparte de la ficha (sheet_prefs.layout) para no tocar el molde: aplicar la
// plantilla no lo pisa, y ocultar aquí no tiene nada que ver con lo que el GM oculta.

export const moduleViews = ["cards", "bars", "list"] as const;
export type ModuleView = (typeof moduleViews)[number];
export type ModuleVariant = "rows" | "chips" | "tiles" | "cards" | "primary" | "meters";

export type ModuleChoice = { view?: ModuleView; hidden?: boolean; label?: string };
export type FieldChoice = { display?: ResourceDisplay; hidden?: boolean; module?: string };
/** Cuánto lugar ocupa una imagen de «Aspecto»; sin elegir, chica. */
export const imageSizes = ["wide", "tall"] as const;
export type ImageSize = (typeof imageSizes)[number];
/** Lo que un jugador puede anclar en sus notas. */
export const MAX_PINS = 60;
export type Arrangement = {
  modules: Record<string, ModuleChoice>;
  fields: Record<string, FieldChoice>;
  moduleOrder: string[];
  fieldOrder: string[];
  /** Los recordatorios destacados (su texto): van primero y en color. */
  starredReminders: string[];
  /** Las imágenes de «Aspecto»: su orden y las que no son chicas. Solo las acomoda el dueño (ver InfoTab). */
  imageOrder: string[];
  imageSizes: Record<string, ImageSize>;
  /** Lo que el dueño ancló en sus notas: direcciones del mundo. Se muestra solo lo que quien mira puede ver. */
  pins: string[];
};

export const EMPTY_ARRANGEMENT: Arrangement = {
  modules: {},
  fields: {},
  moduleOrder: [],
  fieldOrder: [],
  starredReminders: [],
  imageOrder: [],
  imageSizes: {},
  pins: [],
};

const MAX_ENTRIES = 500;
const MAX_LABEL = 120;

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const ids = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((one): one is string => typeof one === "string").slice(0, MAX_ENTRIES)
    : [];

function entries<T>(value: unknown, read: (raw: Record<string, unknown>) => T): Record<string, T> {
  return Object.fromEntries(
    Object.entries(record(value))
      .slice(0, MAX_ENTRIES)
      .map(([id, raw]) => [id, read(record(raw))] as const)
      .filter(([, choice]) => Object.keys(choice as object).length > 0),
  );
}

/** Lo guardado puede venir roto o viejo: lo que no sirve se descarta, sin romper el resto. */
export function readArrangement(raw: unknown): Arrangement {
  const data = record(raw);
  return {
    modules: entries(data.modules, (one) => {
      const choice: ModuleChoice = {};
      if (moduleViews.includes(one.view as ModuleView)) choice.view = one.view as ModuleView;
      if (one.hidden === true) choice.hidden = true;
      if (typeof one.label === "string" && one.label.trim()) {
        choice.label = one.label.trim().slice(0, MAX_LABEL);
      }
      return choice;
    }),
    fields: entries(data.fields, (one) => {
      const choice: FieldChoice = {};
      if (resourceDisplays.includes(one.display as ResourceDisplay)) {
        choice.display = one.display as ResourceDisplay;
      }
      if (one.hidden === true) choice.hidden = true;
      if (typeof one.module === "string") choice.module = one.module;
      return choice;
    }),
    moduleOrder: ids(data.moduleOrder),
    fieldOrder: ids(data.fieldOrder),
    starredReminders: ids(data.starredReminders),
    imageOrder: ids(data.imageOrder),
    imageSizes: Object.fromEntries(
      Object.entries(record(data.imageSizes))
        .filter((one): one is [string, ImageSize] => imageSizes.includes(one[1] as ImageSize))
        .slice(0, MAX_ENTRIES),
    ),
    pins: [...new Set(ids(data.pins).filter((href) => /^\/w\/[^/]+\/.{1,400}$/.test(href)))].slice(
      0,
      MAX_PINS,
    ),
  };
}

/** Los que se pueden reordenar, ocultar y cambiar de forma (no la identidad ni las tablas). */
export function canArrange(module: Pick<SheetModule, "group" | "key">): boolean {
  return (
    (module.group === "hud" || module.group === "trasfondo" || module.group === "stats") &&
    module.key !== IDENTITY_MODULE
  );
}

/** Ordena lo que está en `order` entre sí; lo que no está (algo nuevo) se queda donde estaba. */
export function orderBy<T extends { id: string }>(list: readonly T[], order: readonly string[]) {
  const rank = new Map(order.map((id, index) => [id, index]));
  const listed = list.filter((one) => rank.has(one.id));
  listed.sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
  let next = 0;
  return list.map((one) => (rank.has(one.id) ? (listed[next++] ?? one) : one));
}

/** Los módulos de un área en el orden en que se ven (en stats, las Primarias van primero). */
export function areaModules(
  modules: readonly SheetModule[],
  group: SheetModule["group"],
  order: readonly string[] = [],
): SheetModule[] {
  const own = modules.filter((module) => module.group === group);
  const base =
    group === "stats" ? [...own.filter((one) => one.hud), ...own.filter((one) => !one.hud)] : own;
  return orderBy(base, order);
}

export type ArrangedSheet = {
  /** Los módulos que se dibujan, con su nombre y sin los ocultos de la vista. */
  modules: SheetModule[];
  fieldsOf: (moduleId: string) => SheetField[];
  hiddenModules: SheetModule[];
  hiddenFields: SheetField[];
};

export function applyArrangement(
  modules: readonly SheetModule[],
  fields: readonly SheetField[],
  arrangement: Arrangement,
): ArrangedSheet {
  const byId = new Map(modules.map((module) => [module.id, module]));
  const named = modules.map((module) => {
    const label = arrangement.modules[module.id]?.label;
    return label ? { ...module, label } : module;
  });
  const isHidden = (module: SheetModule) =>
    canArrange(module) && arrangement.modules[module.id]?.hidden === true;

  // Una barra cargada en Información (pasa al importar) se ve con los demás recursos, si quien mira los ve
  const resourcesHome = modules.find(
    (module) =>
      module.group === "hud" &&
      fields.some((field) => field.moduleId === module.id && field.kind === "resource"),
  );
  // A dónde va cada campo: a otro módulo solo si existe y es del mismo grupo; si no, al suyo
  const homeOf = (field: SheetField) => {
    const target = byId.get(arrangement.fields[field.id]?.module ?? "");
    const saved = byId.get(field.moduleId);
    const own =
      field.kind === "resource" && saved?.group === "trasfondo" ? (resourcesHome ?? saved) : saved;
    if (target && own && canMoveField(field, own, target)) return target.id;
    return own?.id ?? field.moduleId;
  };
  const byModule = new Map<string, SheetField[]>();
  const hiddenFields: SheetField[] = [];
  for (const field of orderBy(fields, arrangement.fieldOrder)) {
    const choice = arrangement.fields[field.id];
    if (choice?.hidden) {
      hiddenFields.push(field);
      continue;
    }
    const shown =
      field.kind === "resource" && choice?.display
        ? { ...field, config: { ...field.config, display: choice.display } }
        : field;
    const home = homeOf(field);
    const list = byModule.get(home);
    if (list) list.push(shown);
    else byModule.set(home, [shown]);
  }
  const ordered = orderBy(named, arrangement.moduleOrder);
  return {
    modules: ordered.filter((module) => !isHidden(module)),
    fieldsOf: (moduleId) => byModule.get(moduleId) ?? [],
    hiddenModules: ordered.filter(isHidden),
    hiddenFields,
  };
}

/** Monedas y espacios no se mueven (los usan la conversión y el equipo). */
export function canMoveField(field: SheetField, from: SheetModule, to: SheetModule): boolean {
  if (field.kind === "slot" || field.config.coin_value !== undefined) return false;
  return canArrange(from) && canArrange(to) && from.group === to.group;
}

const DEFAULT_VIEW: Record<ModuleVariant, ModuleView> = {
  primary: "cards",
  cards: "cards",
  tiles: "cards",
  chips: "cards",
  meters: "bars",
  rows: "list",
};

export function viewOfVariant(variant: ModuleVariant): ModuleView {
  return DEFAULT_VIEW[variant];
}

/** La variante con la que se dibuja: la de siempre, salvo que el jugador haya elegido otra vista. */
export function variantFor(fallback: ModuleVariant, view: ModuleView | undefined): ModuleVariant {
  if (!view || view === DEFAULT_VIEW[fallback]) return fallback;
  return view === "cards" ? "cards" : view === "bars" ? "meters" : "rows";
}

function patch<T extends object>(all: Record<string, T>, id: string, change: Partial<T>) {
  const next = Object.fromEntries(
    Object.entries({ ...all[id], ...change }).filter(([, value]) => value !== undefined),
  ) as T;
  const copy = { ...all };
  if (Object.keys(next).length > 0) copy[id] = next;
  else delete copy[id];
  return copy;
}

export function chooseModule(
  arrangement: Arrangement,
  id: string,
  change: ModuleChoice,
): Arrangement {
  return { ...arrangement, modules: patch(arrangement.modules, id, change) };
}

export function chooseField(
  arrangement: Arrangement,
  id: string,
  change: FieldChoice,
): Arrangement {
  return { ...arrangement, fields: patch(arrangement.fields, id, change) };
}

/** El orden guardado, con `siblings` (tal como se ven) intercambiando `id` con su vecino. */
export function moveInOrder(
  order: readonly string[],
  siblings: readonly string[],
  id: string,
  step: 1 | -1,
): string[] {
  const list = [...siblings];
  const from = list.indexOf(id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= list.length) return [...order];
  [list[from], list[to]] = [list[to]!, list[from]!];
  return [...order.filter((one) => !list.includes(one)), ...list];
}

/** Los tipos entre los que un campo se puede convertir sin perder su valor (lo confirma la base). */
export const convertibleKinds = ["number", "resource", "checkbox", "text", "training"] as const;
export type ConvertibleKind = (typeof convertibleKinds)[number];

export function conversionsFor(field: {
  kind: SheetFieldKind;
  config: SheetField["config"];
  formula: string | null;
}): ConvertibleKind[] {
  const from = convertibleKinds.find((kind) => kind === field.kind);
  if (!from || field.formula || field.config.coin_value !== undefined) return [];
  return convertibleKinds.filter((kind) => kind !== from);
}

export function chooseImageSize(
  arrangement: Arrangement,
  assetId: string,
  size: ImageSize | null,
): Arrangement {
  const next = { ...arrangement.imageSizes };
  if (size) next[assetId] = size;
  else delete next[assetId];
  return { ...arrangement, imageSizes: next };
}
