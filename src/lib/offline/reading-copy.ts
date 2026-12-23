import { es } from "@/i18n/es";
import type { Calendar } from "@/engines/calendar";
import { docOf, type MentionAttrs, plainText } from "@/lib/blocks/plain-text";
import { HIDDEN_LABEL } from "@/lib/hidden-label";
import { tableOf } from "@/lib/blocks/table";
import { isTextBlock, listNumbers } from "@/lib/blocks/text-blocks";
import type { PropertyType, SelectOption } from "@/lib/infobox/schema";
import { valueText } from "@/lib/infobox/values";
import {
  counterOf,
  formatResult,
  formulaOf,
  formulaResult,
  pageVariables,
  progressMax,
  progressOf,
  statusItemsOf,
} from "@/lib/sheet/sheet";

// La copia de lectura de una página (T4, NFR-04c): el título y el texto que esa persona ve, como DATOS y nunca como HTML.
// Función pura: recibe lo que la base ya filtró y pasa SOLO lo que la página dibuja. Nada de ids de otras páginas, archivos,
// mapas ni mazmorras: lo que no está escrito acá abajo no viaja. La dibuja public/sin-conexion.js, todo como texto.

export type CopyBlock = {
  /** Cómo se dibuja. */
  kind:
    | "text"
    | "h1"
    | "h2"
    | "h3"
    | "quote"
    | "code"
    | "bullet"
    | "number"
    | "todo"
    | "divider"
    | "table"
    | "panel"
    | "toggle"
    | "group"
    | "note";
  text?: string;
  /** El número de un elemento de lista numerada. */
  n?: number;
  checked?: boolean;
  header?: boolean;
  rows?: string[][];
  /** R-02: lo ve la persona, pero no su personaje activo. */
  unknown?: true;
  children?: CopyBlock[];
};

export type CopyFact = { section: string | null; label: string; value: string; unknown?: true };

export type CopyContent = {
  worldName: string;
  worldSlug: string;
  title: string;
  unknown?: true;
  facts: CopyFact[];
  blocks: CopyBlock[];
};

/** Lo que responde la ruta de la copia. `account` dice de quién es: el dispositivo no la guarda si no coincide. */
export type ReadingCopy = CopyContent & { account: string; id: string; version: string };

/** Lo que hace falta de un bloque (BlockNode, ya filtrado por get_page_blocks). */
export type CopySourceBlock = {
  id: string;
  type: string;
  content: Record<string, unknown>;
  knownByActive: boolean;
  children: CopySourceBlock[];
};

export type CopySourceProperty = {
  key: string;
  label: string;
  type: PropertyType;
  options: SelectOption[];
  calendar: Calendar | null;
  calendarError?: boolean;
  section: string | null;
  value: Record<string, unknown> | null;
  knownByActive: boolean;
};

const t = es.offline.copy;

const kinds: Record<string, CopyBlock["kind"]> = {
  paragraph: "text",
  heading_1: "h1",
  heading_2: "h2",
  heading_3: "h3",
  quote: "quote",
  bulleted_item: "bullet",
  numbered_item: "number",
  todo_item: "todo",
  callout: "panel",
  toggle: "toggle",
};

const str = (value: unknown) => (typeof value === "string" ? value : "");

type RichNode = ReturnType<typeof docOf>;

/** El texto de un bloque, como se lee en la página: con sus saltos de línea y «???» en lo que no se ve. */
function richText(node: RichNode): string {
  if (node.type === "hardBreak") return "\n";
  if (node.type === "mention") {
    const attrs = (node.attrs ?? {}) as Partial<MentionAttrs>;
    if (attrs.hidden || !attrs.page_id) return HIDDEN_LABEL;
    // plainText antepone «@» al título (no al alias): en la página no se ve
    return attrs.alias ? attrs.alias : plainText(node).replace(/^@/, "");
  }
  return node.content ? node.content.map(richText).join("") : plainText(node);
}

const labelled = (label: string, value: string) => (label ? `${label}: ${value}` : value);

export function flattenCopySource(blocks: readonly CopySourceBlock[]): CopySourceBlock[] {
  return blocks.flatMap((block) => [block, ...flattenCopySource(block.children)]);
}

/** ¿Tiene fórmulas? Solo entonces hace falta pedir qué variables están ocultas. */
export const usesFormulas = (blocks: readonly CopySourceBlock[]) =>
  flattenCopySource(blocks).some((block) => block.type === "formula" || block.type === "progress");

export function buildCopyContent(input: {
  worldName: string;
  worldSlug: string;
  title: string;
  knownByActive: boolean;
  blocks: CopySourceBlock[];
  properties: CopySourceProperty[];
  /** Variables que existen pero esa persona no ve (get_page_locked_variables). */
  locked: readonly string[];
}): CopyContent {
  const variables = pageVariables(flattenCopySource(input.blocks), input.properties, input.locked);
  const result = (outcome: ReturnType<typeof formulaResult>) =>
    outcome.ok ? formatResult(outcome.value) : t.noResult;

  const body = (block: CopySourceBlock, number: number | null): CopyBlock | null => {
    const { type, content } = block;
    if (isTextBlock(type)) {
      const text = richText(docOf(content));
      // Solo el desplegable dibuja lo que tiene adentro (igual que BlockView)
      const children = type === "toggle" ? list(block.children) : [];
      if (!text.trim() && children.length === 0) return null;
      return {
        kind: kinds[type] ?? "text",
        text,
        ...(number === null ? {} : { n: number }),
        ...(type === "todo_item" ? { checked: content.checked === true } : {}),
        ...(children.length ? { children } : {}),
      };
    }
    switch (type) {
      case "divider":
        return { kind: "divider" };
      case "code":
        return str(content.code) ? { kind: "code", text: str(content.code) } : null;
      case "table":
        return { kind: "table", ...tableOf(content) };
      case "panel": {
        const children = list(block.children);
        const title = str(content.title);
        return children.length || title ? { kind: "panel", text: title, children } : null;
      }
      case "columns":
      case "column": {
        const children = list(block.children);
        return children.length ? { kind: "group", children } : null;
      }
      case "counter": {
        const counter = counterOf(content);
        return { kind: "text", text: labelled(counter.label, counter.value.toLocaleString("es")) };
      }
      case "progress": {
        const progress = progressOf(content);
        const max = result(progressMax(progress, variables));
        return {
          kind: "text",
          text: labelled(progress.label, `${progress.value.toLocaleString("es")} / ${max}`),
        };
      }
      case "status_list": {
        const items = statusItemsOf(content);
        return items.length
          ? {
              kind: "text",
              text: items
                .map((item) => `${item.label}: ${item.on ? es.infobox.yes : es.infobox.no}`)
                .join("\n"),
            }
          : null;
      }
      case "formula": {
        const formula = formulaOf(content);
        return {
          kind: "text",
          text: labelled(formula.label, result(formulaResult(formula, variables))),
        };
      }
      case "image":
        return str(content.asset_id)
          ? { kind: "note", text: labelled(t.image, str(content.caption) || t.onlyOnline) }
          : null;
      case "audio":
        return str(content.asset_id)
          ? { kind: "note", text: labelled(t.audio, str(content.title) || t.onlyOnline) }
          : null;
      // Un mapa, una mazmorra o una tabla de colección: el mismo aviso para todos, sin decir qué es ni cuál
      case "map_embed":
      case "dungeon_embed":
      case "collection_view":
        return str(content.map_id) || str(content.dungeon_id) || str(content.collection_id)
          ? { kind: "note", text: t.embed }
          : null;
      default:
        return null;
    }
  };

  const list = (blocks: CopySourceBlock[]): CopyBlock[] => {
    const numbers = listNumbers(blocks.map((block) => block.type));
    return blocks.flatMap((block, index) => {
      const drawn = body(block, numbers[index] ?? null);
      if (!drawn) return [];
      return [block.knownByActive ? drawn : { ...drawn, unknown: true as const }];
    });
  };

  return {
    worldName: input.worldName,
    worldSlug: input.worldSlug,
    title: input.title,
    ...(input.knownByActive ? {} : { unknown: true as const }),
    facts: input.properties.flatMap((property) => {
      const value = valueText(
        property.type,
        property.options,
        property.value,
        [es.infobox.yes, es.infobox.no],
        property.calendarError ? undefined : property.calendar,
      );
      // Sin valor y con el valor oculto llegan igual (null): acá tampoco se distinguen
      if (value === null) return [];
      return [
        {
          section: property.section,
          label: property.label,
          value,
          ...(property.knownByActive ? {} : { unknown: true as const }),
        },
      ];
    }),
    blocks: list(input.blocks),
  };
}
