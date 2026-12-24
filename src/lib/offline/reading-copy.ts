import { es } from "@/i18n/es";
import { offlineText } from "@/i18n/offline";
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
import { isPlainDoc, type LineType } from "./journal-text";
import type { CopyBlock, CopyContent } from "./reading-copy-shape";

// La copia de lectura de una página (T4, NFR-04c): el título y el texto que esa persona ve, como DATOS y nunca como HTML.
// Función pura: recibe lo que la base ya filtró y pasa SOLO lo que la página dibuja. Nada de ids de otras páginas,
// mapas ni mazmorras: lo que no está escrito acá abajo no viaja. La dibuja la app sin conexión (src/sin-conexion), todo como
// texto. Van los ids de las imágenes que esa persona ve, porque se pueden guardar achicadas (T6e); y en el diario propio, el
// de los párrafos que se pueden cambiar sin conexión (T6b).

/** Lo que hace falta de un bloque (BlockNode, ya filtrado por get_page_blocks). */
export type CopySourceBlock = {
  id: string;
  type: string;
  content: Record<string, unknown>;
  knownByActive: boolean;
  children: CopySourceBlock[];
  /** Solo hacen falta en el diario propio y, la visibilidad, en la copia del GM. */
  updatedAt?: string;
  visibility?: string | null;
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
  visibility?: string | null;
};

export type CopySourcePicture = {
  assetId: string | null;
  label: string;
  caption: string | null;
  knownByActive: boolean;
  visibility?: string | null;
};

export type { CopyBlock, CopyContent, CopyFact, ReadingCopy } from "./reading-copy-shape";

const t = offlineText.copy;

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

/** Qué se puede cambiar sin conexión: texto, títulos y listas. */
const editableTypes: ReadonlySet<string> = new Set<LineType>([
  "paragraph",
  "heading_1",
  "heading_2",
  "heading_3",
  "quote",
  "bulleted_item",
  "numbered_item",
  "todo_item",
]);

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
  // (una nota rápida es un solo bloque con un párrafo por línea)
  return node.content
    ? node.content.map(richText).join(node.type === "doc" ? "\n" : "")
    : plainText(node);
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
  /** Las imágenes de la ficha de datos. */
  pictures?: readonly CopySourcePicture[];
  /** Es la copia del GM: se marca lo que no ven todos. `visibility`: la de la página. */
  gm?: boolean;
  visibility?: string | null;
  /** Variables que existen pero esa persona no ve (get_page_locked_variables). */
  locked: readonly string[];
  /** Mi diario: los textos que se pueden cambiar sin conexión llevan su id y su versión (T6b). */
  editable?: boolean;
  /** Las variables ya resueltas, si no son las de la página (las notas de una ficha usan las de la ficha). */
  variables?: ReturnType<typeof pageVariables>;
}): CopyContent {
  const variables =
    input.variables ??
    pageVariables(flattenCopySource(input.blocks), input.properties, input.locked);
  const secret = (visibility: string | null | undefined) =>
    input.gm && visibility && visibility !== "all" ? { secret: true as const } : {};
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
        ...(input.editable &&
        block.updatedAt &&
        editableTypes.has(type) &&
        isPlainDoc(docOf(content))
          ? {
              edit: {
                id: block.id,
                seen: block.updatedAt,
                ...(block.visibility === "private" ? { closed: true as const } : {}),
              },
            }
          : {}),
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
          ? { kind: "image", asset: str(content.asset_id), text: str(content.caption) }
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
      return [
        {
          ...drawn,
          ...(block.knownByActive ? {} : { unknown: true as const }),
          ...secret(block.visibility),
        },
      ];
    });
  };

  const marks = (one: { knownByActive: boolean; visibility?: string | null }) => ({
    ...(one.knownByActive ? {} : { unknown: true as const }),
    ...secret(one.visibility),
  });
  const pictures = [
    ...(input.pictures ?? []).flatMap((one) =>
      one.assetId ? [{ asset: one.assetId, text: one.caption || one.label, ...marks(one) }] : [],
    ),
    ...input.properties.flatMap((one) => {
      const asset = one.type === "image" ? str(one.value?.asset_id) : "";
      return asset ? [{ asset, text: one.label, ...marks(one) }] : [];
    }),
  ];

  return {
    worldName: input.worldName,
    worldSlug: input.worldSlug,
    title: input.title,
    ...(input.knownByActive ? {} : { unknown: true as const }),
    ...secret(input.visibility),
    ...(pictures.length > 0 ? { pictures } : {}),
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
          ...secret(property.visibility),
        },
      ];
    }),
    blocks: list(input.blocks),
  };
}
