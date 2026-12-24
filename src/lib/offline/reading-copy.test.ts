import { describe, expect, it } from "vitest";
import {
  buildCopyContent,
  type CopySourceBlock,
  type CopySourceProperty,
  usesFormulas,
} from "./reading-copy";

const block = (
  type: string,
  content: Record<string, unknown> = {},
  over: Partial<CopySourceBlock> = {},
): CopySourceBlock => ({
  id: `id-${type}`,
  type,
  content,
  knownByActive: true,
  children: [],
  ...over,
});
const rich = (...content: object[]) => ({
  rich: { type: "doc", content: [{ type: "paragraph", content }] },
});
const text = (value: string) => ({ type: "text", text: value });
const property = (over: Partial<CopySourceProperty>): CopySourceProperty => ({
  key: "k",
  label: "Rango",
  type: "text",
  options: [],
  calendar: null,
  section: null,
  value: null,
  knownByActive: true,
  ...over,
});
const build = (blocks: CopySourceBlock[], properties: CopySourceProperty[] = [], locked = [""]) =>
  buildCopyContent({
    worldName: "Eldoria",
    worldSlug: "eldoria",
    title: "La cueva",
    knownByActive: true,
    blocks,
    properties,
    locked: locked.filter(Boolean),
  });

describe("buildCopyContent", () => {
  it("pasa el texto como datos: marcas, saltos de línea, menciones y HTML escrito a mano", () => {
    const { blocks } = build([
      block("heading_1", rich(text("Título"))),
      block(
        "paragraph",
        rich(
          text("Con "),
          { type: "mention", attrs: { page_id: "secreto-id", title: "Aldric" } },
          { type: "hardBreak" },
          { type: "mention", attrs: { hidden: true, ref: "firma" } },
          text(" <img src=x onerror=alert(1)>"),
        ),
      ),
      block("numbered_item", rich(text("uno"))),
      block("numbered_item", rich(text("dos"))),
      block("paragraph"),
    ]);
    expect(blocks).toEqual([
      { kind: "h1", text: "Título" },
      { kind: "text", text: "Con Aldric\n??? <img src=x onerror=alert(1)>" },
      { kind: "number", text: "uno", n: 1 },
      { kind: "number", text: "dos", n: 2 },
    ]);
  });

  it("no lleva ids de audios, mapas, mazmorras ni páginas, ni la firma de un «???»", () => {
    const copy = JSON.stringify(
      build(
        [
          block("audio", { asset_id: "XX-audio" }),
          block("map_embed", { map_id: "XX-mapa" }),
          block("dungeon_embed", { dungeon_id: "XX-mazmorra" }),
          block("collection_view", { collection_id: "XX-coleccion" }),
          block("paragraph", rich({ type: "mention", attrs: { hidden: true, ref: "XX-firma" } })),
          block("tipo_nuevo", { dato: "XX-desconocido" }),
        ],
        [
          property({
            type: "relation",
            label: "Aliados",
            value: { pages: [{ id: "XX-pagina", title: "Aldric" }, { hidden: true }] },
          }),
        ],
      ),
    );
    expect(copy).not.toContain("XX-");
    expect(copy).toContain("Aldric, ???");
  });

  it("lleva las imágenes que se ven, con su pie, y nada de la que no (llega sin archivo)", () => {
    const picture = { assetId: "a", label: "Retrato", caption: null, knownByActive: true };
    const copy = buildCopyContent({
      worldName: "",
      worldSlug: "",
      title: "",
      knownByActive: true,
      locked: [],
      blocks: [block("image", { asset_id: "b", caption: "El puerto" }), block("image", {})],
      properties: [
        property({ type: "image", label: "Escudo", value: { asset_id: "c" } }),
        property({ type: "image", label: "Oculta", value: null }),
      ],
      pictures: [picture, { ...picture, assetId: null, label: "Oculta" }],
    });
    expect(copy.blocks).toEqual([{ kind: "image", asset: "b", text: "El puerto" }]);
    expect(copy.pictures).toEqual([
      { asset: "a", text: "Retrato" },
      { asset: "c", text: "Escudo" },
    ]);
    expect(JSON.stringify(copy)).not.toContain("Oculta");
    expect(build([], [])).not.toHaveProperty("pictures");
  });

  it("un valor vacío y uno oculto (los dos llegan sin valor) no se distinguen: no aparecen", () => {
    expect(build([], [property({ value: null })]).facts).toEqual([]);
    expect(build([], [property({ value: { text: "Capitana" }, section: "Datos" })]).facts).toEqual([
      { section: "Datos", label: "Rango", value: "Capitana" },
    ]);
  });

  it("calcula las fórmulas con lo que se ve y no revela las que usan algo oculto", () => {
    const blocks = [
      block("counter", { key: "fuerza", label: "Fuerza", value: 3 }),
      block("formula", { label: "Ataque", expression: "@fuerza + 1" }),
      block("formula", { label: "Magia", expression: "@corrupcion + 1" }),
    ];
    expect(usesFormulas(blocks)).toBe(true);
    expect(build(blocks, [], ["corrupcion"]).blocks.map((one) => one.text)).toEqual([
      "Fuerza: 3",
      "Ataque: 4",
      "Magia: oculto",
    ]);
  });

  it("conserva lo de adentro de paneles, columnas y desplegables, y marca lo que el personaje no sabe", () => {
    const inside = block("paragraph", rich(text("adentro")), { knownByActive: false });
    const { blocks } = build([
      block("columns", {}, { children: [block("column", {}, { children: [inside] })] }),
      block("toggle", rich(text("Abrir")), { children: [inside] }),
      block("panel", {}),
    ]);
    const drawn = { kind: "text", text: "adentro", unknown: true };
    expect(blocks).toEqual([
      { kind: "group", children: [{ kind: "group", children: [drawn] }] },
      { kind: "toggle", text: "Abrir", children: [drawn] },
    ]);
  });

  it("solo mi diario lleva el id y la versión de lo que se puede cambiar sin conexión", () => {
    const own = { updatedAt: "2026-12-23T21:40:00.123456+00:00", visibility: "private" };
    const blocks = [
      block("paragraph", rich(text("Texto")), own),
      block("paragraph", rich({ type: "mention", attrs: { hidden: true } }), own),
      block("callout", rich(text("Aviso")), own),
      block("divider", {}, own),
    ];
    expect(JSON.stringify(build(blocks))).not.toMatch(/id-|2026-12-23/);
    const editable = buildCopyContent({
      worldName: "",
      worldSlug: "",
      title: "",
      knownByActive: true,
      blocks,
      properties: [],
      locked: [],
      editable: true,
    });
    expect(editable.blocks.map((one) => one.edit)).toEqual([
      { id: "id-paragraph", seen: own.updatedAt, closed: true },
      undefined,
      undefined,
      undefined,
    ]);
  });

  it("una nota rápida, con un párrafo por línea, conserva sus líneas", () => {
    const line = (value: string) => ({ type: "paragraph", content: [text(value)] });
    const { blocks } = build([
      block("paragraph", { rich: { type: "doc", content: [line("Uno"), line("Dos")] } }),
    ]);
    expect(blocks[0]?.text).toBe("Uno\nDos");
  });
});

describe("la copia del GM", () => {
  const input = {
    worldName: "Eldoria",
    worldSlug: "eldoria",
    title: "La cueva",
    knownByActive: true,
    blocks: [
      block("paragraph", rich(text("A la vista")), { visibility: "all" }),
      block("paragraph", rich(text("Un secreto")), { visibility: "gm" }),
    ],
    properties: [property({ value: { text: "Reina" }, visibility: "custom" })],
    locked: [],
    visibility: "gm",
  };

  it("marca lo que no ven todos: la página, sus bloques y sus datos", () => {
    const copy = buildCopyContent({ ...input, gm: true });
    expect(copy.secret).toBe(true);
    expect(copy.blocks.map((one) => one.secret)).toEqual([undefined, true]);
    expect(copy.facts.map((one) => one.secret)).toEqual([true]);
  });

  it("la de un jugador no lleva la marca: diría que a otros se les oculta", () => {
    expect(JSON.stringify(buildCopyContent(input))).not.toContain('"secret"');
  });
});
