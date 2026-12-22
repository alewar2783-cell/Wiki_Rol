import {
  fieldValueSchema,
  MINIS_MODULE,
  type SheetFieldKind,
  sheetFieldKinds,
} from "@/lib/sheets/definition";
import { BAR_COLORS } from "@/lib/sheets/resource-colors";

// Limpiar una plantilla de ficha antes de sacarla de un mundo o de meterla en otro. Un archivo ajeno no es confiable:
// solo queda lo que se conoce, y lo que se quita se anota para mostrarlo antes de importar.

/** Por qué se quitó algo. */
export type RemovedReason =
  | "unknown"
  | "text"
  | "links"
  | "color"
  | "default"
  | "minis"
  // De una página
  | "media"
  | "embeds"
  | "mentions"
  | "relations"
  | "dates"
  | "audience";
/** `where`: el módulo o el campo, por su nombre; vacío si es la plantilla entera. */
export type Removed = { where: string; reason: RemovedReason };

export type Raw = Record<string, unknown>;

export const isRecord = (value: unknown): value is Raw =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// Caracteres de control (salvo tabulación y salto de línea), los que cambian el sentido del texto y las mitades sueltas
// de un emoji: la base rechaza unos y los otros disfrazan un nombre
const ODD_CHARACTERS =
  /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;

export const plainText = (text: string) => text.replace(ODD_CHARACTERS, "");

/** Saca de un texto las imágenes, los enlaces a páginas de un mundo y los identificadores. */
export function withoutLinks(text: string): string {
  return text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/<img\b[^>]*>/gi, "")
    .replace(/data:[a-z]+\/[^\s)"']+/gi, "")
    .replace(/\[([^\]]*)\]\((?:https?:\/\/[^\s/)]+)?\/w\/[^)]*\)/gi, "$1")
    .replace(/(?:https?:\/\/[^\s/]+)?\/w\/[^\s)]+/gi, "")
    .replace(/\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/gi, "");
}

/** Todos los textos de adentro, sin caracteres raros. */
export function deepPlain(value: unknown): unknown {
  if (typeof value === "string") return plainText(value);
  if (Array.isArray(value)) return value.map(deepPlain);
  if (!isRecord(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, inner]) => [plainText(key), deepPlain(inner)]),
  );
}

const CONFIG_KEYS: Record<SheetFieldKind, readonly string[]> = {
  number: ["unit", "min", "step", "coin_value", "color"],
  dice: ["unit"],
  text: [],
  checkbox: [],
  resource: ["unit", "min", "step", "display", "negative", "color"],
  training: ["unit", "min", "step"],
  status: ["effects"],
  slot: ["unit"],
};

const shortName = (value: unknown, fallback = "") =>
  typeof value === "string" ? value.trim().slice(0, 120) || fallback : fallback;

/**
 * La definición sin lo que no puede viajar. No dice si es válida: eso lo decide después `sheetDefinitionSchema`.
 * Sin `texts`, los textos por defecto de los campos se quedan en el mundo de origen (pueden tener secretos).
 */
export function cleanDefinition(
  raw: unknown,
  { texts, kind }: { texts: boolean; kind: "character" | "mini" },
): { definition: unknown; removed: Removed[] } {
  const removed: Removed[] = [];
  const note = (where: string, reason: RemovedReason) => {
    if (!removed.some((one) => one.where === where && one.reason === reason))
      removed.push({ where, reason });
  };
  const pick = (from: Raw, keys: readonly string[], where: string): Raw => {
    const entries = Object.entries(from);
    const kept = entries.filter(([key]) => keys.includes(key));
    if (kept.length < entries.length) note(where, "unknown");
    return Object.fromEntries(kept);
  };

  const cleanField = (value: unknown): unknown => {
    if (!isRecord(value)) return value;
    const where = shortName(value.label);
    const field = pick(
      value,
      ["key", "label", "kind", "config", "default", "formula", "hidden"],
      where,
    );
    const fieldKind = sheetFieldKinds.find((one) => one === field.kind);
    if (!fieldKind) return field;

    if (isRecord(field.config)) {
      const config = pick(field.config, CONFIG_KEYS[fieldKind], where);
      if (
        config.color !== undefined &&
        !(BAR_COLORS as readonly unknown[]).includes(config.color)
      ) {
        delete config.color;
        note(where, "color");
      }
      if (Object.keys(config).length > 0) field.config = config;
      else delete field.config;
    }

    if (
      field.default !== undefined &&
      !fieldValueSchema(fieldKind).safeParse(field.default).success
    ) {
      delete field.default;
      note(where, "default");
    }
    if (fieldKind === "text" && isRecord(field.default) && typeof field.default.text === "string") {
      const original = field.default.text;
      const text = texts ? withoutLinks(original) : "";
      if (original.trim() && text !== original) note(where, texts ? "links" : "text");
      if (text.trim()) field.default = { text };
      else delete field.default;
    }
    return field;
  };

  const source = deepPlain(raw);
  if (!isRecord(source)) return { definition: source, removed };
  const definition = pick(source, ["modules", "itemOptions", "abilityOptions"], "");

  if (Array.isArray(definition.modules)) {
    definition.modules = definition.modules
      .filter((module: unknown) => {
        // Una mini-ficha no tiene mini-fichas (la base lo rechaza)
        const drop = kind === "mini" && isRecord(module) && module.key === MINIS_MODULE;
        if (drop) note(shortName(module.label), "minis");
        return !drop;
      })
      .map((module: unknown) => {
        if (!isRecord(module)) return module;
        const next = pick(
          module,
          ["key", "label", "group", "enabled", "hud", "public", "fields"],
          shortName(module.label),
        );
        if (Array.isArray(next.fields)) next.fields = next.fields.map(cleanField);
        return next;
      });
  }

  if (isRecord(definition.itemOptions)) {
    const options = pick(definition.itemOptions, ["types", "rarities", "colors", "graded"], "");
    // Un color o una categoría de algo que no está en las listas no sirve
    const names = [options.types, options.rarities].flatMap((list) =>
      Array.isArray(list) ? list : [],
    );
    if (isRecord(options.colors)) {
      options.colors = Object.fromEntries(
        Object.entries(options.colors).filter(([name]) => names.includes(name)),
      );
    }
    definition.itemOptions = options;
  }
  if (isRecord(definition.abilityOptions)) {
    definition.abilityOptions = pick(definition.abilityOptions, ["categories"], "");
  }
  return { definition, removed };
}
