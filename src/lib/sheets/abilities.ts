import { es } from "@/i18n/es";
import { NO_CATEGORY, orderBy } from "./arrangement";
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

// Categorías dentro de categorías: la categoría sigue siendo un texto, leído como un camino.

export const CATEGORY_MAX_LENGTH = 40;
export const CATEGORY_MAX_DEPTH = 3;
const CATEGORY_SEPARATOR = " / ";
const TO_LEARN = /^(.*\S)\s+por aprender$/i;

const segmentsOf = (category: string) =>
  category
    .trim()
    .split(/\s+\/\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

/**
 * El camino de una categoría, de hasta 3 niveles (lo que sobra queda en el último). «X por aprender»
 * se lee como el subgrupo «Por aprender» de X, sin tocar lo guardado.
 */
export function categoryPath(category: string): string[] {
  const parts = segmentsOf(category);
  if (parts.length > CATEGORY_MAX_DEPTH) {
    const rest = parts.splice(CATEGORY_MAX_DEPTH - 1);
    parts.push(rest.join(CATEGORY_SEPARATOR));
  }
  const match = parts.length < CATEGORY_MAX_DEPTH ? TO_LEARN.exec(parts.at(-1) ?? "") : null;
  if (match?.[1]) parts.splice(-1, 1, match[1], es.abilities.look.toLearn);
  return parts;
}

/** «Invocaciones › Permanentes». */
export function categoryLabel(category: string): string {
  return categoryPath(category).join(" › ");
}

export type AbilityNode<T> = {
  /** El camino con « / » (sirve de `root`); null en «sin categoría». */
  path: string | null;
  label: string | null;
  abilities: T[];
  children: AbilityNode<T>[];
  /** Cuántas hay adentro, contando los subgrupos. */
  count: number;
};

/** El nodo de un camino, creando los que falten en orden de aparición. */
function nodeAt<T>(roots: AbilityNode<T>[], parts: readonly string[]): AbilityNode<T> | null {
  let level = roots;
  let node: AbilityNode<T> | null = null;
  for (const [index, label] of parts.entries()) {
    let next: AbilityNode<T> | undefined = level.find(
      (other) => plain(other.label ?? "") === plain(label),
    );
    if (!next) {
      const path: string[] = [...(node?.path ? [node.path] : parts.slice(0, index)), label];
      next = {
        path: path.join(CATEGORY_SEPARATOR),
        label,
        abilities: [],
        children: [],
        count: 0,
      };
      level.push(next);
    }
    node = next;
    level = next.children;
  }
  return node;
}

/** Quita los grupos vacíos y suma lo de adentro. */
function prune<T>(nodes: AbilityNode<T>[]): AbilityNode<T>[] {
  return nodes.flatMap((node) => {
    const children = prune(node.children);
    const count = node.abilities.length + children.reduce((sum, child) => sum + child.count, 0);
    return count > 0 ? [{ ...node, children, count }] : [];
  });
}

/**
 * El árbol de habilidades: el orden es el de las categorías de la ficha (luego las que aparecen
 * solas y al final «sin categoría»). La búsqueda no deja grupos vacíos.
 */
export function abilityTree<T extends AbilitySummary>(
  list: readonly T[],
  categories: readonly string[],
  query = "",
): AbilityNode<T>[] {
  const needle = plain(query.trim());
  const shown = needle ? list.filter((ability) => plain(ability.name).includes(needle)) : list;
  const roots: AbilityNode<T>[] = [];
  for (const category of categories) nodeAt(roots, categoryPath(category));
  const loose: T[] = [];
  for (const ability of shown) {
    const node = ability.category === null ? null : nodeAt(roots, categoryPath(ability.category));
    if (node) node.abilities.push(ability);
    else loose.push(ability);
  }
  const tree = prune(roots);
  if (loose.length > 0) {
    tree.push({ path: null, label: null, abilities: loose, children: [], count: loose.length });
  }
  return tree;
}

/** El árbol en el orden que eligió el jugador: los grupos entre sí, en cada nivel, y las habilidades de cada uno. */
export function orderAbilityTree<T extends { id: string }>(
  tree: readonly AbilityNode<T>[],
  order: { categoryOrder: readonly string[]; abilityOrder: readonly string[] },
): AbilityNode<T>[] {
  return orderBy(
    tree.map((node) => ({ id: node.path ?? NO_CATEGORY, node })),
    order.categoryOrder,
  ).map(({ node }) => ({
    ...node,
    abilities: orderBy(node.abilities, order.abilityOrder),
    children: orderAbilityTree(node.children, order),
  }));
}

/** El grupo de un camino («Invocaciones» o «Invocaciones / Permanentes»), si tiene algo. */
export function findAbilityNode<T>(
  tree: readonly AbilityNode<T>[],
  root: string,
): AbilityNode<T> | null {
  let level = tree;
  let found: AbilityNode<T> | null = null;
  for (const label of categoryPath(root)) {
    found = level.find((node) => node.label !== null && plain(node.label) === plain(label)) ?? null;
    if (!found) return null;
    level = found.children;
  }
  return found;
}

/** Todos los caminos posibles, padres incluidos, cada uno seguido de lo suyo. */
export function categoryOptions(categories: string[]): { path: string; label: string }[] {
  const roots: AbilityNode<never>[] = [];
  for (const category of categories) nodeAt(roots, categoryPath(category));
  const walk = (nodes: AbilityNode<never>[]): { path: string; label: string }[] =>
    nodes.flatMap((node) => [
      { path: node.path ?? "", label: categoryLabel(node.path ?? "") },
      ...walk(node.children),
    ]);
  return walk(roots);
}

/**
 * Lo que se puede elegir como categoría de una habilidad: el valor es el texto ya guardado cuando
 * existe (no se reescribe «X por aprender»); para un padre que solo es camino, el camino.
 */
export function categoryChoices(categories: string[]): { value: string; label: string }[] {
  const key = (category: string) => plain(categoryPath(category).join(CATEGORY_SEPARATOR));
  return categoryOptions(categories).flatMap(({ path, label }) => {
    const stored = categories.filter((category) => key(category) === key(path));
    return (stored.length > 0 ? stored : [path]).map((value) => ({ value, label }));
  });
}

/** El texto de una categoría nueva, opcionalmente dentro de otra. */
export function composeCategory(
  parent: string,
  name: string,
): { ok: true; value: string } | { ok: false; reason: "empty" | "tooDeep" | "tooLong" } {
  const own = segmentsOf(name);
  if (own.length === 0) return { ok: false, reason: "empty" };
  const above = parent ? categoryPath(parent) : [];
  if (above.length + own.length > CATEGORY_MAX_DEPTH) return { ok: false, reason: "tooDeep" };
  const value = [...above, ...own].join(CATEGORY_SEPARATOR);
  return value.length > CATEGORY_MAX_LENGTH
    ? { ok: false, reason: "tooLong" }
    : { ok: true, value };
}

/** Con qué nombre se recuerda si el jugador comprimió (tarjetas) o abrió (lista) una habilidad. */
export const abilityFoldKey = (id: string, list: boolean) =>
  `${list ? "ability-row" : "ability"}:${id}`;
