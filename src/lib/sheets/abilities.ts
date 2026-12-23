import type { EffectTarget } from "./effects";
import type { SheetField } from "./variables";

// Las habilidades de una ficha (hechizos, técnicas, pasivas, competencias): tipos y ayudas puras. Quién
// ve qué lo decide la base (get_sheet_abilities): un compañero recibe solo un AbilitySummary.

export type AbilityCost =
  | { kind: "resource"; key: string; amount: number }
  | { kind: "item"; itemId: string; amount: number };

export type AbilityRecovery = "rest" | "round" | "manual";
export type AbilityUseKind = "rounds" | "rest";
export type AbilityUseMode = "renew" | "stack" | "accumulate";

/** Lo único que ve un compañero de partida. */
export type AbilitySummary = {
  id: string;
  name: string;
  category: string | null;
  level: number | null;
  rangeText: string | null;
  description: string;
  /** Activa o Pasiva, si se decidió (si no, se deduce del texto). */
  nature?: "active" | "passive" | null;
};

/** Un renglón de efecto de una habilidad, como lo manda el servidor (los ocultos no llegan al jugador). */
export type AbilityLine = {
  id: string | null;
  target: string;
  step: string;
  value: number;
  hidden: boolean;
};

export type SheetAbility = AbilitySummary & {
  pageId: string | null;
  costs: AbilityCost[];
  usesMax: number | null;
  usesCurrent: number | null;
  recovery: AbilityRecovery;
  isActive: boolean;
  starred: boolean;
  isHidden: boolean;
  notify: "all" | "gm";
  useName: string | null;
  useKind: AbilityUseKind | null;
  useRounds: number | null;
  useMode: AbilityUseMode;
  catalogAbilityId: string | null;
  position: string;
  /** La parte de combate (sin validar: el servidor solo la guarda; la valida el simulador). Null: no hace nada en combate. */
  combat?: unknown;
  /** Los renglones que aplican mientras la habilidad está activa. */
  passiveLines: AbilityLine[];
  /** Los renglones del efecto temporal que crea al usarla. */
  useLines: AbilityLine[];
};

export type SheetAbilities = {
  abilities: AbilitySummary[] | SheetAbility[];
  deleted: SheetAbility[];
  /** Las categorías del molde. */
  categories: string[];
  /** Las que esta ficha sumó por su cuenta. */
  extraCategories: string[];
  policy: "warn" | "block";
  /** El último uso que se puede deshacer, si hay. */
  lastUse: { id: string } | null;
};

/** Una habilidad del catálogo del mundo: sin lo que es de cada ficha. */
export type CatalogAbility = Omit<
  SheetAbility,
  "usesCurrent" | "isActive" | "starred" | "isHidden" | "pageId"
> & { pageId: string | null; isPublic: boolean };

/**
 * Los recursos que un costo del catálogo puede apuntar: el catálogo no tiene una ficha, pero sabe qué números
 * puede cambiar un efecto, y de cada recurso sale su máximo (`vida_max`).
 */
export function resourceFieldsFromTargets(targets: readonly EffectTarget[]): SheetField[] {
  return targets
    .filter((target) => target.kind === "resource_max")
    .map((target) => ({
      id: target.key,
      moduleId: "",
      key: target.key.replace(/_max$/, ""),
      label: target.label.replace(/ \(máximo\)$/, ""),
      kind: "resource" as const,
      config: {},
      value: {},
      formula: null,
      origin: "template" as const,
      isHidden: false,
      position: "",
    }));
}

export type CostContext = {
  fields: readonly SheetField[];
  items: readonly { id: string; name: string }[];
};

/** «2 Maná» o «1 Poción». `broken`: el recurso o el objeto ya no existe en la ficha. */
export function costText(
  cost: AbilityCost,
  context: CostContext,
): { text: string; broken: boolean } {
  if (cost.kind === "resource") {
    const field = context.fields.find((other) => other.key === cost.key);
    return { text: `${cost.amount} ${field?.label ?? cost.key}`, broken: !field };
  }
  const item = context.items.find((other) => other.id === cost.itemId);
  return { text: `${cost.amount} ${item?.name ?? "?"}`, broken: !item };
}

export function costSummary(costs: readonly AbilityCost[], context: CostContext): string {
  return costs.map((cost) => costText(cost, context).text).join(", ");
}

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/**
 * Agrupa por categoría: primero las de la lista (en su orden), luego las que aparecen solas y al final
 * «sin categoría» (null). La búsqueda ignora mayúsculas y tildes y no deja grupos vacíos.
 */
export function groupAbilities<T extends AbilitySummary>(
  list: readonly T[],
  categories: readonly string[],
  query: string,
): { category: string | null; abilities: T[] }[] {
  const needle = plain(query.trim());
  const shown = needle ? list.filter((ability) => plain(ability.name).includes(needle)) : list;
  const order = [...categories];
  for (const ability of shown) {
    if (ability.category !== null && !order.includes(ability.category))
      order.push(ability.category);
  }
  const groups: { category: string | null; abilities: T[] }[] = [...order, null].map(
    (category) => ({
      category,
      abilities: shown.filter((ability) => ability.category === category),
    }),
  );
  return groups.filter((group) => group.abilities.length > 0);
}

/** Las categorías del molde y las de la ficha, sin repetir. */
export function abilityCategories(template: readonly string[], extra: readonly string[]): string[] {
  return [...new Set([...template, ...extra])];
}

/** STUB A: las categorías y sus caminos («Magia / Fuego» ofrece también «Magia»). */
export function categoryOptions(categories: string[]): { path: string; label: string }[] {
  const paths = categories.flatMap((category) => {
    const parts = category.split("/").map((part) => part.trim());
    return parts.map((_, index) => parts.slice(0, index + 1).join(" / "));
  });
  return [...new Set(paths)].map((path) => ({ path, label: path }));
}
