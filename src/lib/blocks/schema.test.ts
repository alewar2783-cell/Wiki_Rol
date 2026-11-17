import { describe, expect, it } from "vitest";
import { blockContentSchemas, parseBlockOps } from "./schema";

const A = "00000000-0000-4000-8000-0000000000a1";
const B = "00000000-0000-4000-8000-0000000000a2";

describe("parseBlockOps", () => {
  it("acepta una tanda válida de operaciones", () => {
    const result = parseBlockOps([
      {
        op: "insert",
        id: A,
        type: "paragraph",
        content: { rich: { type: "doc" } },
        position: "a0",
      },
      {
        op: "insert",
        id: B,
        parent_id: null,
        type: "panel",
        content: { title: "Trasfondo" },
        position: "a1",
      },
      { op: "move", id: A, parent_id: B, position: "a0" },
      { op: "setVisibility", id: B, visibility: "gm", visible_to: [] },
      { op: "delete", id: A },
    ]);
    expect(result.ok).toBe(true);
  });

  it("rechaza tipos de bloque desconocidos", () => {
    const result = parseBlockOps([{ op: "insert", id: A, type: "script", position: "a0" }]);
    expect(result.ok).toBe(false);
  });

  it("rechaza contenido que no corresponde al tipo", () => {
    const result = parseBlockOps([
      { op: "insert", id: A, type: "panel", content: { variant: "rosa" }, position: "a0" },
    ]);
    expect(result).toMatchObject({ ok: false });
  });

  it("acepta bloques privados (diario, F6.2; la base los limita) pero no ids inventados", () => {
    expect(
      parseBlockOps([{ op: "setVisibility", id: A, visibility: "private", visible_to: [] }]).ok,
    ).toBe(true);
    expect(
      parseBlockOps([{ op: "setVisibility", id: A, visibility: "secret", visible_to: [] }]).ok,
    ).toBe(false);
    expect(parseBlockOps([{ op: "delete", id: "1; drop table blocks" }]).ok).toBe(false);
  });

  it("rechaza tandas vacías", () => {
    expect(parseBlockOps([]).ok).toBe(false);
  });
});

describe("bloque map_embed", () => {
  it("acepta un mapa por id (o ninguno todavía)", () => {
    expect(blockContentSchemas.map_embed.safeParse({ map_id: A }).success).toBe(true);
    expect(blockContentSchemas.map_embed.safeParse({}).success).toBe(true);
  });

  it("rechaza un map_id que no es un uuid", () => {
    expect(blockContentSchemas.map_embed.safeParse({ map_id: "x" }).success).toBe(false);
  });

  it("pasa por parseBlockOps como cualquier otro tipo", () => {
    expect(
      parseBlockOps([
        { op: "insert", id: A, type: "map_embed", content: { map_id: B }, position: "a0" },
      ]).ok,
    ).toBe(true);
    expect(
      parseBlockOps([
        { op: "insert", id: A, type: "map_embed", content: { map_id: "x" }, position: "a0" },
      ]).ok,
    ).toBe(false);
  });
});

describe("bloque dungeon_embed", () => {
  it("acepta una mazmorra por id (o ninguna todavía)", () => {
    expect(blockContentSchemas.dungeon_embed.safeParse({ dungeon_id: A }).success).toBe(true);
    expect(blockContentSchemas.dungeon_embed.safeParse({}).success).toBe(true);
  });

  it("rechaza un dungeon_id que no es un uuid", () => {
    expect(blockContentSchemas.dungeon_embed.safeParse({ dungeon_id: "x" }).success).toBe(false);
  });

  it("pasa por parseBlockOps como cualquier otro tipo", () => {
    expect(
      parseBlockOps([
        { op: "insert", id: A, type: "dungeon_embed", content: { dungeon_id: B }, position: "a0" },
      ]).ok,
    ).toBe(true);
    expect(
      parseBlockOps([
        {
          op: "insert",
          id: A,
          type: "dungeon_embed",
          content: { dungeon_id: "x" },
          position: "a0",
        },
      ]).ok,
    ).toBe(false);
  });
});

describe("bloque audio", () => {
  const ID = "00000000-0000-4000-8000-0000000000a3";
  it("valida asset, titulo, portada y bucle", () => {
    const ok = blockContentSchemas.audio.safeParse({
      asset_id: ID,
      title: "Taberna",
      cover_asset_id: ID,
      loop: true,
    });
    expect(ok.success).toBe(true);
  });

  it("rechaza un titulo de mas de 200 letras y un bucle que no es booleano", () => {
    expect(blockContentSchemas.audio.safeParse({ title: "x".repeat(201) }).success).toBe(false);
    expect(blockContentSchemas.audio.safeParse({ loop: "si" }).success).toBe(false);
  });
});
