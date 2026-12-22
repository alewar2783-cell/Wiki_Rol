import { describe, expect, test } from "vitest";
import {
  buildTemplateFile,
  readTemplateFile,
  TEMPLATE_FILE_FORMAT,
  TEMPLATE_FILE_VERSION,
} from "./format";
import { MAX_PAGE_BLOCKS, pageContent, pageFromRow, type PageTemplateFile } from "./page";

const uuid = (digit: number) => `${digit}1111111-1111-4111-8111-111111111111`;
const rich = (...content: unknown[]) => ({
  rich: { type: "doc", content: [{ type: "paragraph", content }] },
});
const words = (text: string, marks?: unknown[]) => ({
  type: "text",
  text,
  ...(marks ? { marks } : {}),
});
const mention = { type: "mention", attrs: { page_id: uuid(7), title: "El farero" } };

const block = (id: number, type: string, content: object, extra: object = {}) => ({
  id: uuid(id),
  parent_block_id: null,
  type,
  content,
  props: {},
  position: "a0",
  visibility: "all",
  visible_to: [],
  ...extra,
});
const property = (key: string, label: string, type: string, extra: object = {}) => ({
  key,
  label,
  type,
  config: {},
  section: null,
  position: "a0",
  visibility: "all",
  visible_to: [],
  value: null,
  value_visibility: null,
  value_visible_to: null,
  ...extra,
});

// «Lugar», tal como lo guarda la base: con todo lo que no puede viajar
const row = {
  kind: "place",
  icon: `asset:${uuid(9)}`,
  description: "Para los pueblos de la costa",
  blocks: [
    block(1, "heading_2", rich(words("Rumores"))),
    block(2, "bulleted_item", rich(words("El faro miente. "), mention)),
    block(3, "bulleted_item", rich(words("Falta un barco"))),
    block(4, "panel", { title: "Secretos" }, { visibility: "custom", visible_to: [uuid(5)] }),
    block(5, "image", { asset_id: uuid(9), caption: "El puerto" }),
    block(6, "map_embed", { map_id: uuid(8) }),
    block(
      8,
      "paragraph",
      rich(
        words("Leer", [{ type: "link", attrs: { href: "https://wiki.test/w/costa-gris/p/1" } }]),
      ),
      { parent_block_id: uuid(4), visibility: "gm" },
    ),
  ],
  infobox: {
    properties: [
      property("clima", "Clima", "select", {
        config: { options: [{ id: uuid(3), label: "Niebla" }] },
        value: { option_id: uuid(3) },
        value_visibility: "custom",
      }),
      property("manda", "Quién manda", "relation", {
        config: { collection_id: uuid(2), multiple: false },
        value: { page_ids: [uuid(7)] },
        value_visibility: "all",
      }),
      property("fundado", "Fundado", "date", {
        config: { calendar_id: uuid(6) },
        value: { day: 40, precision: "day" },
        value_visibility: "all",
      }),
    ],
    images: [{ label: "De día", caption: "Con sol", position: "a0", visibility: "all" }],
    cells: { gremio: { text: "Los del ancla" } },
  },
};

function travel(texts: boolean) {
  const built = buildTemplateFile([{ name: "Lugar", page: pageFromRow(row) }], { texts });
  const read = readTemplateFile(built.text);
  const entry = read.ok ? read.entries[0] : null;
  if (!entry?.ok || entry.template.type !== "page") throw new Error("no se leyó");
  return { text: built.text, removed: built.removed[0]!, page: entry.template, again: entry };
}
const read = (page: object) => {
  const result = readTemplateFile(
    JSON.stringify({
      format: TEMPLATE_FILE_FORMAT,
      version: TEMPLATE_FILE_VERSION,
      templates: [{ type: "page", name: "Lugar", ...page }],
    }),
  );
  if (!result.ok) throw new Error(result.problem);
  return result.entries[0]!;
};

describe("exportar una plantilla de página", () => {
  test("solo la estructura: títulos, nombres y casillas vacías", () => {
    const { text, page, removed, again } = travel(false);
    expect(text).not.toMatch(/faro|barco|puerto|sol|ancla|farero|costa|1111/i);
    expect(page.blocks.map((one) => [one.type, one.visibility])).toEqual([
      ["heading_2", "all"],
      ["bulleted_item", "all"], // las dos viñetas vacías quedan en una
      ["panel", "gm"],
      ["image", "all"],
    ]);
    expect(page.blocks[2]?.children).toEqual([
      { type: "paragraph", content: {}, visibility: "gm" },
    ]);
    expect(page.properties.map((one) => [one.label, one.config, one.value])).toEqual([
      ["Clima", { options: [{ id: "o1", label: "Niebla" }] }, null],
      ["Quién manda", { multiple: false }, null],
      ["Fundado", {}, null],
    ]);
    expect(page.icon).toBeNull();
    const reasons = (where: string) =>
      removed.filter((one) => one.where === where).map((one) => one.reason);
    expect(reasons("Rumores").sort()).toEqual(["mentions", "text"]);
    expect(reasons("Secretos").sort()).toEqual(["audience", "embeds", "links", "media", "text"]);
    expect(reasons("Quién manda")).toEqual(["relations"]);
    expect(reasons("Fundado")).toEqual(["dates"]);
    // Lo que sale limpio entra sin más avisos
    expect(again.removed).toEqual([]);
  });

  test("con textos: van, pero sin menciones, enlaces al mundo ni identificadores", () => {
    const { text, page } = travel(true);
    expect(text).toContain("El faro miente");
    expect(text).toContain("Falta un barco");
    expect(text).not.toMatch(/1111|costa-gris|El farero/);
    expect(page.properties[0]).toMatchObject({
      value: { option_id: "o1" },
      valueVisibility: "gm", // era para algunos jugadores
    });
    expect(page.description).toBe("Para los pueblos de la costa");
  });
});

describe("importar una plantilla de página ajena", () => {
  test("lo que no dice para quién es, o lo dice mal, llega solo para el GM", () => {
    const entry = read({
      blocks: [{ type: "paragraph" }, { type: "paragraph", visibility: "custom" }],
      properties: [{ key: "a", label: "Clima", type: "text" }],
    });
    if (!entry.ok || entry.template.type !== "page") throw new Error("no entró");
    expect(entry.template.blocks.map((one) => one.visibility)).toEqual(["gm", "gm"]);
    expect(entry.template.properties[0]?.visibility).toBe("gm");
  });

  test("lo desconocido no entra, y un enlace peligroso tampoco", () => {
    const entry = read({
      kind: "dragón",
      blocks: [
        { type: "script", content: {}, visibility: "all" },
        { type: "column", visibility: "all" },
        {
          type: "paragraph",
          visibility: "all",
          content: {
            ...rich(
              words("hola", [
                { type: "link", attrs: { href: "javascript:alert(1)" } },
                { type: "x" },
              ]),
              { type: "iframe" },
            ),
            html: "<b>",
          },
        },
      ],
      properties: [
        { key: "MAL", label: "Clima", type: "text", visibility: "all" },
        { key: "clima", label: "Clima", type: "text", visibility: "all", value: { text: 3 } },
        { label: "Otro", type: "hechizo" },
      ],
    });
    if (!entry.ok || entry.template.type !== "page") throw new Error("no entró");
    expect(entry.template.kind).toBe("other");
    expect(entry.template.blocks).toEqual([
      { type: "paragraph", visibility: "all", content: rich(words("hola")) },
    ]);
    expect(entry.template.properties.map((one) => one.key)).toEqual(["clima", "clima_2"]);
    expect(entry.removed).toContainEqual({ where: "Otro", reason: "unknown" });
  });

  test("tope de bloques y nombre válido", () => {
    const blocks = Array(MAX_PAGE_BLOCKS + 1).fill({ type: "divider", visibility: "all" });
    expect(read({ blocks })).toMatchObject({ ok: false, reason: "tooLarge" });
    expect(read({ name: "a".repeat(81) })).toMatchObject({ ok: false, reason: "invalid" });
  });

  test("para la base: cada contenedor antes que lo de adentro, en orden", () => {
    const text = { type: "paragraph" as const, content: {}, visibility: "all" as const };
    const page: Omit<PageTemplateFile, "type" | "name"> = {
      kind: "place",
      icon: null,
      description: "",
      blocks: [{ type: "panel", content: {}, visibility: "gm", children: [text, text] }, text],
      properties: [],
      images: [],
    };
    const { blocks } = pageContent(page);
    expect(blocks.map((one) => [one.id, one.parent_block_id])).toEqual([
      ["b1", null],
      ["b2", "b1"],
      ["b3", "b1"],
      ["b4", null],
    ]);
    expect(String(blocks[1]?.position) < String(blocks[2]?.position)).toBe(true);
  });
});
