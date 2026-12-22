import { generateNKeysBetween } from "fractional-indexing";
import { FORMAT_COLORS, FORMAT_SIZES } from "@/lib/blocks/format-marks";
import {
  type BlockType,
  blockContentSchemas,
  blockTypes,
  containerTypes,
} from "@/lib/blocks/schema";
import {
  type PropertyType,
  propertyKey,
  propertyTypes,
  propertyValueSchemas,
} from "@/lib/infobox/schema";
import { isTemplateKind, type TemplateKind } from "@/lib/templates/kinds";
import { parsePageIcon } from "@/lib/theme/page-icon";
import { isRecord, type Raw, type Removed, type RemovedReason, withoutLinks } from "./clean";

// Una plantilla de página dentro del archivo. No lleva identificadores: los bloques van anidados y las opciones de una
// lista se numeran. Se rearma pieza por pieza con lo que se conoce, al salir y otra vez al entrar.

export const MAX_PAGE_NAME = 80;
export const MAX_PAGE_BLOCKS = 500;
export const MAX_PAGE_PROPERTIES = 100;
export const MAX_PAGE_IMAGES = 20;
/** Lo que acepta la base (`create_page_template`). */
export const MAX_PAGE_BYTES = 300_000;
const MAX_BLOCK_DEPTH = 12;

type Visibility = "all" | "gm";
export type FileBlock = {
  type: BlockType;
  content: Raw;
  visibility: Visibility;
  children?: FileBlock[];
};
export type FileProperty = {
  key: string;
  label: string;
  type: PropertyType;
  config: Raw;
  section: string | null;
  visibility: Visibility;
  value: Raw | null;
  valueVisibility: Visibility;
};
export type FileImage = { label: string; caption: string | null; visibility: Visibility };

export type PageTemplateFile = {
  type: "page";
  name: string;
  kind: TemplateKind;
  icon: string | null;
  description: string;
  blocks: FileBlock[];
  properties: FileProperty[];
  images: FileImage[];
};
export type PageBody = Omit<PageTemplateFile, "type" | "name">;

const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const textOf = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max).trim() : "";

/** El texto plano de un documento ya limpio. */
function docText(doc: unknown): string {
  if (!isRecord(doc)) return "";
  if (typeof doc.text === "string") return doc.text;
  return listOf(doc.content).map(docText).join("");
}

const PLAIN_MARKS = ["bold", "italic", "underline", "strike", "code"];
const TITLES: readonly BlockType[] = ["heading_1", "heading_2", "heading_3", "toggle"];
/** Lo que muestra algo de otro mundo: sin eso no queda nada para mostrar. */
const EMBEDS: readonly BlockType[] = ["map_embed", "dungeon_embed", "collection_view"];

/** Limpia una plantilla de página. `texts` en falso: solo títulos, nombres de campos y casillas vacías. */
export function cleanPage(
  raw: Raw,
  { texts }: { texts: boolean },
): PageBody & { removed: Removed[] } {
  const removed: Removed[] = [];
  const note = (where: string, reason: RemovedReason) => {
    if (!removed.some((one) => one.where === where && one.reason === reason))
      removed.push({ where, reason });
  };
  /** Lo que no era para todos llega solo para el GM. También lo que no lo dice. */
  const visibility = (from: Raw, where: string, prefix = ""): Visibility => {
    const value = from[`${prefix}visibility`];
    if (value === "all") return "all";
    if (value !== "gm") note(where, "audience");
    return "gm";
  };
  const known = (from: Raw, keys: readonly string[], where: string) => {
    if (Object.keys(from).some((key) => !keys.includes(key))) note(where, "unknown");
  };

  // --- Bloques ---
  let section = "";

  const cleanMark = (mark: unknown): Raw[] => {
    if (!isRecord(mark)) return [];
    const attrs = isRecord(mark.attrs) ? mark.attrs : {};
    if (PLAIN_MARKS.includes(mark.type as string)) return [{ type: mark.type }];
    if (mark.type === "textColor" || mark.type === "highlight")
      return (FORMAT_COLORS as readonly unknown[]).includes(attrs.color)
        ? [{ type: mark.type, attrs: { color: attrs.color } }]
        : [];
    if (mark.type === "textSize")
      return (FORMAT_SIZES as readonly unknown[]).includes(attrs.size)
        ? [{ type: mark.type, attrs: { size: attrs.size } }]
        : [];
    if (mark.type === "link" && typeof attrs.href === "string") {
      const { href } = attrs;
      if (/^https?:\/\/\S+$/i.test(href) && withoutLinks(href) === href)
        return [{ type: "link", attrs: { href } }];
      note(section, "links");
      return [];
    }
    note(section, "unknown");
    return [];
  };
  const cleanInline = (node: unknown): Raw[] => {
    if (!isRecord(node)) return [];
    if (node.type === "hardBreak") return [{ type: "hardBreak" }];
    if (node.type === "mention") {
      note(section, "mentions");
      return [];
    }
    if (node.type === "dice_button" && isRecord(node.attrs)) {
      const label = textOf(node.attrs.label, 100);
      const formula = textOf(node.attrs.formula, 500);
      return label && formula ? [{ type: "dice_button", attrs: { label, formula } }] : [];
    }
    if (node.type === "text" && typeof node.text === "string") {
      const text = withoutLinks(node.text);
      if (text !== node.text) note(section, "links");
      if (!text) return [];
      const marks = listOf(node.marks).flatMap(cleanMark);
      return [{ type: "text", text, ...(marks.length > 0 ? { marks } : {}) }];
    }
    note(section, "unknown");
    return [];
  };
  /** Un único párrafo, como lo guarda el editor. */
  const cleanDoc = (doc: unknown): Raw | null => {
    if (!isRecord(doc)) return null;
    const content = listOf(doc.content).flatMap((paragraph) =>
      isRecord(paragraph) ? listOf(paragraph.content).flatMap(cleanInline) : [],
    );
    return content.length > 0 ? { type: "doc", content: [{ type: "paragraph", content }] } : null;
  };

  const cleanContent = (type: BlockType, from: Raw): Raw => {
    const content = { ...from };
    if (type === "image" || type === "audio") {
      if (content.asset_id || content.cover_asset_id) note(section, "media");
      delete content.asset_id;
      delete content.cover_asset_id;
    }
    if ("rich" in content) {
      const rich = cleanDoc(content.rich);
      const kept = texts || TITLES.includes(type) ? rich : null;
      if (rich && !kept) note(section, "text");
      delete content.rich;
      if (kept) content.rich = kept;
    }
    if (type === "toggle" || TITLES.includes(type)) return content;

    // Textos sueltos: los títulos y nombres se quedan; lo escrito, solo si se pidió
    const free = { code: ["code"], image: ["caption"], audio: ["title"] }[type as string] ?? [];
    for (const key of free) {
      if (typeof content[key] !== "string" || !content[key]) continue;
      const text = texts ? withoutLinks(content[key]) : "";
      if (text !== content[key]) note(section, texts ? "links" : "text");
      if (text) content[key] = text;
      else delete content[key];
    }
    if (type === "table" && Array.isArray(content.rows)) {
      content.rows = content.rows.map((row: unknown, index) =>
        listOf(row).map((cell) => {
          if (typeof cell !== "string") return cell;
          const text = texts || (content.header === true && index === 0) ? withoutLinks(cell) : "";
          if (text !== cell) note(section, texts ? "links" : "text");
          return text;
        }),
      );
    }
    if (!texts) {
      if (type === "todo_item") delete content.checked;
      if (type === "counter" || type === "progress") delete content.value;
      if (type === "status_list") {
        content.items = listOf(content.items).map((item) =>
          isRecord(item) ? { ...item, on: false } : item,
        );
      }
    }
    return content;
  };

  const cleanBlocks = (list: unknown, parent: BlockType | null, depth: number): FileBlock[] => {
    const result: FileBlock[] = [];
    for (const block of listOf(list)) {
      const type = isRecord(block) ? blockTypes.find((one) => one === block.type) : undefined;
      if (
        !isRecord(block) ||
        !type ||
        depth > MAX_BLOCK_DEPTH ||
        (type === "column") !== (parent === "columns")
      ) {
        note(section, "unknown");
        continue;
      }
      if (EMBEDS.includes(type)) {
        note(section, "embeds");
        continue;
      }
      known(block, ["type", "content", "visibility", "children"], section);
      const source = isRecord(block.content) ? block.content : {};
      known(source, Object.keys(blockContentSchemas[type].shape), section);
      const cleaned = cleanContent(type, source);
      const title = TITLES.includes(type)
        ? docText(cleaned.rich)
        : type === "panel"
          ? textOf(cleaned.title, 200)
          : "";
      if (title) section = title.slice(0, 60);
      const content = blockContentSchemas[type].safeParse(cleaned);
      if (!content.success) note(section, "default");
      const next: FileBlock = {
        type,
        content: content.success ? (content.data as Raw) : {},
        visibility: visibility(block, section),
      };
      if (containerTypes.has(type)) {
        const children = cleanBlocks(block.children, type, depth + 1);
        if (children.length > 0) next.children = children;
      } else if (listOf(block.children).length > 0) note(section, "unknown");

      // Diez rumores sin su texto son diez viñetas vacías: queda una
      const last = result.at(-1);
      const empty = (one: FileBlock) =>
        "rich" in blockContentSchemas[one.type].shape && !one.content.rich && !one.children;
      if (
        !texts &&
        last?.type === type &&
        last.visibility === next.visibility &&
        empty(last) &&
        empty(next)
      )
        continue;
      result.push(next);
    }
    return result;
  };
  const blocks = cleanBlocks(raw.blocks, null, 1);

  // --- Datos ---
  const keys: string[] = [];
  const properties = listOf(raw.properties).flatMap((property): FileProperty[] => {
    const type = isRecord(property)
      ? propertyTypes.find((one) => one === property.type)
      : undefined;
    const label = isRecord(property) ? textOf(property.label, 80) : "";
    if (!isRecord(property) || !type || !label) {
      note(label, "unknown");
      return [];
    }
    known(
      property,
      ["key", "label", "type", "config", "section", "visibility", "value", "valueVisibility"],
      label,
    );
    const wanted = typeof property.key === "string" ? property.key : "";
    const key =
      /^[a-z][a-z0-9_]{0,39}$/.test(wanted) && !keys.includes(wanted)
        ? wanted
        : propertyKey(label, keys);
    keys.push(key);

    const source = isRecord(property.config) ? property.config : {};
    const config: Raw = {};
    const optionIds = new Map<unknown, string>();
    if (type === "select" || type === "multi_select") {
      config.options = listOf(source.options)
        .slice(0, 50)
        .flatMap((option) => {
          const name = isRecord(option) ? textOf(option.label, 60) : "";
          if (!isRecord(option) || !name) return [];
          const id = `o${optionIds.size + 1}`;
          if (optionIds.has(option.id)) return [];
          optionIds.set(option.id, id);
          return [{ id, label: name }];
        });
    }
    if (type === "relation" && source.multiple === false) config.multiple = false;
    if (source.collection_id) note(label, "relations");
    if (source.calendar_id) note(label, "dates");

    let value: Raw | null = null;
    if (isRecord(property.value)) {
      const parsed = propertyValueSchemas[type].safeParse(property.value);
      if (!parsed.success) note(label, "default");
      else {
        const data = parsed.data as Raw;
        if (type === "relation") {
          if (listOf(data.page_ids).length > 0) note(label, "relations");
        } else if (type === "date") {
          if (data.day !== null) note(label, "dates");
        } else if (type === "image" || type === "audio") {
          if (data.asset_id) note(label, "media");
        } else if (type === "select") {
          const id = optionIds.get(data.option_id);
          if (id) value = { option_id: id };
        } else if (type === "multi_select") {
          const ids = listOf(data.option_ids).flatMap((id) => optionIds.get(id) ?? []);
          if (ids.length > 0) value = { option_ids: ids };
        } else if (type === "text") {
          const text = withoutLinks(data.text as string);
          if (texts && text !== data.text) note(label, "links");
          if (text.trim()) value = { text };
        } else if (type !== "number" || data.number !== null) value = data;
      }
    }
    if (value && !texts) {
      note(label, "text");
      value = null;
    }
    return [
      {
        key,
        label,
        type,
        config,
        section: textOf(property.section, 80) || null,
        visibility: visibility(property, label),
        value,
        // Sin valor no hay nada que esconder
        valueVisibility:
          property.valueVisibility === undefined && !value
            ? "gm"
            : visibility({ visibility: property.valueVisibility }, label),
      },
    ];
  });

  const images = listOf(raw.images).flatMap((image): FileImage[] => {
    const label = isRecord(image) ? textOf(image.label, 40) : "";
    if (!isRecord(image) || !label) return [];
    known(image, ["label", "caption", "visibility"], label);
    const original = textOf(image.caption, 200);
    const caption = texts ? withoutLinks(original) : "";
    if (caption !== original) note(label, texts ? "links" : "text");
    return [{ label, caption: caption || null, visibility: visibility(image, label) }];
  });

  const icon = parsePageIcon(typeof raw.icon === "string" ? raw.icon : null);
  if (icon.kind === "image") note("", "media");
  const originalDescription = textOf(raw.description, 300);
  const description = texts ? withoutLinks(originalDescription) : "";
  if (description !== originalDescription) note("", texts ? "links" : "text");

  return {
    kind: isTemplateKind(raw.kind) ? raw.kind : "other",
    icon: icon.kind === "emoji" ? icon.text : icon.kind === "gallery" ? `icon:${icon.key}` : null,
    description,
    blocks,
    properties,
    images,
    removed,
  };
}

/** Lo que guarda la base (`templates`) con la forma del archivo: bloques anidados y sin identificadores. */
export function pageFromRow(row: {
  kind: string;
  icon: string | null;
  description: string;
  blocks: unknown;
  infobox: unknown;
}): Raw {
  const byParent = new Map<unknown, Raw[]>();
  for (const block of listOf(row.blocks)) {
    if (!isRecord(block)) continue;
    const parent = block.parent_block_id ?? null;
    byParent.set(parent, [...(byParent.get(parent) ?? []), block]);
  }
  // (un bloque se entrega una sola vez: ni un ciclo ni un id repetido lo hacen girar)
  const nest = (parent: unknown): Raw[] => {
    const list = byParent.get(parent) ?? [];
    byParent.delete(parent);
    return list.map((block) => ({
      type: block.type,
      content: block.content ?? {},
      visibility: block.visibility,
      children: nest(block.id),
    }));
  };
  const infobox = isRecord(row.infobox) ? row.infobox : {};
  return {
    kind: row.kind,
    icon: row.icon,
    description: row.description,
    blocks: nest(null),
    properties: listOf(infobox.properties).flatMap((one) =>
      isRecord(one)
        ? [
            {
              key: one.key,
              label: one.label,
              type: one.type,
              config: one.config,
              section: one.section,
              visibility: one.visibility,
              value: one.value,
              ...(one.value_visibility ? { valueVisibility: one.value_visibility } : {}),
            },
          ]
        : [],
    ),
    images: listOf(infobox.images).flatMap((one) =>
      isRecord(one) ? [{ label: one.label, caption: one.caption, visibility: one.visibility }] : [],
    ),
  };
}

/** El contenido con la forma que pide `create_page_template`: cada contenedor antes que lo de adentro. */
export function pageContent(page: PageBody): { blocks: Raw[]; infobox: Raw } {
  const blocks: Raw[] = [];
  let count = 0;
  const flatten = (list: readonly FileBlock[], parent: string | null) => {
    const positions = generateNKeysBetween(null, null, list.length);
    list.forEach((block, index) => {
      count += 1;
      const id = `b${count}`;
      blocks.push({
        id,
        parent_block_id: parent,
        type: block.type,
        content: block.content,
        props: {},
        position: positions[index],
        visibility: block.visibility,
      });
      flatten(block.children ?? [], id);
    });
  };
  flatten(page.blocks, null);
  const places = (length: number) => generateNKeysBetween(null, null, length);
  const propertyPlaces = places(page.properties.length);
  const imagePlaces = places(page.images.length);
  return {
    blocks,
    infobox: {
      properties: page.properties.map(({ valueVisibility, ...property }, index) => ({
        ...property,
        position: propertyPlaces[index],
        value_visibility: valueVisibility,
      })),
      images: page.images.map((image, index) => ({ ...image, position: imagePlaces[index] })),
    },
  };
}

const flat = (blocks: readonly FileBlock[]): FileBlock[] =>
  blocks.flatMap((block) => [block, ...flat(block.children ?? [])]);

export const pageSections = (page: PageBody) =>
  flat(page.blocks).filter((block) => block.type === "panel" || block.type.startsWith("heading_"))
    .length;

export function pageTooLarge(page: PageBody): boolean {
  return (
    flat(page.blocks).length > MAX_PAGE_BLOCKS ||
    page.properties.length > MAX_PAGE_PROPERTIES ||
    page.images.length > MAX_PAGE_IMAGES ||
    // (la base mide el JSON con espacios: se deja margen)
    new TextEncoder().encode(JSON.stringify(pageContent(page), null, 1)).length > MAX_PAGE_BYTES
  );
}

/** Los datos que ya traen algo puesto, y si los bloques traen textos además de los títulos. */
export function pageWritten(page: PageBody): { fields: string[]; blocks: boolean } {
  return {
    fields: page.properties.filter((one) => one.value).map((one) => one.label),
    blocks: flat(page.blocks).some(
      ({ type, content }) =>
        (!TITLES.includes(type) && (content.rich || content.code)) ||
        (type === "table" &&
          listOf(content.rows)
            .slice(content.header ? 1 : 0)
            .some((row) => listOf(row).some(Boolean))),
    ),
  };
}
