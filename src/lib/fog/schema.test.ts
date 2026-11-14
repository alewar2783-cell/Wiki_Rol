import { describe, expect, it } from "vitest";
import { createMask, gridFor, packMask, packedLength } from "./mask";
import { fogMatchesMap, saveFogInput } from "./schema";

const MAP_ID = "0b6f7a0e-3c1d-4f6a-9d2e-5a8c1e4b7f90";
const PLAYTHROUGH_ID = "7d3c9b52-18aa-4e0f-b6c4-2f5d8a9e1c33";

/** Entrada válida para un mapa de 8000×4000 (grilla 500×250, celda 16). */
function validInput() {
  const grid = gridFor(8000, 4000);
  return {
    mapId: MAP_ID,
    playthroughId: PLAYTHROUGH_ID,
    ...grid,
    mask: packMask(createMask(grid, false)),
  };
}

describe("saveFogInput", () => {
  it("usa la grilla esperada para 8000×4000", () => {
    expect(gridFor(8000, 4000)).toEqual({ cols: 500, rows: 250, cell: 16 });
  });

  it("acepta una entrada válida de un mapa de 8000×4000", () => {
    const input = validInput();
    const parsed = saveFogInput.safeParse(input);
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data).toEqual(input);
  });

  it("acepta una grilla llena de 512 celdas por lado (8192×4096)", () => {
    const grid = gridFor(8192, 4096);
    expect(grid).toEqual({ cols: 512, rows: 256, cell: 16 });
    const input = {
      mapId: MAP_ID,
      playthroughId: PLAYTHROUGH_ID,
      ...grid,
      mask: packMask(createMask(grid, true)),
    };
    expect(saveFogInput.safeParse(input).success).toBe(true);
  });

  it("rechaza una máscara un carácter más corta o más larga", () => {
    const input = validInput();
    expect(saveFogInput.safeParse({ ...input, mask: input.mask.slice(0, -1) }).success).toBe(false);
    expect(saveFogInput.safeParse({ ...input, mask: input.mask + "A" }).success).toBe(false);
    expect(packedLength(input.cols, input.rows)).toBe(input.mask.length);
  });

  it("rechaza caracteres que no son base64 aunque la longitud sea la justa", () => {
    const input = validInput();
    expect(saveFogInput.safeParse({ ...input, mask: "*" + input.mask.slice(1) }).success).toBe(
      false,
    );
    expect(saveFogInput.safeParse({ ...input, mask: "-" + input.mask.slice(1) }).success).toBe(
      false,
    );
  });

  it("rechaza cols o rows fuera de 1..512 y no enteros", () => {
    const input = validInput();
    const grid = (cols: number, rows: number) => ({
      ...input,
      cols,
      rows,
      mask: "A".repeat(packedLength(cols, rows)),
    });
    expect(saveFogInput.safeParse(grid(513, 4)).success).toBe(false);
    expect(saveFogInput.safeParse(grid(4, 513)).success).toBe(false);
    expect(saveFogInput.safeParse(grid(0, 4)).success).toBe(false);
    expect(saveFogInput.safeParse(grid(4, 0)).success).toBe(false);
    expect(saveFogInput.safeParse(grid(512, 512)).success).toBe(true);
    expect(saveFogInput.safeParse({ ...input, cols: 2.5 }).success).toBe(false);
  });

  it("rechaza cell fuera de 1..8000 y no entero", () => {
    const input = validInput();
    expect(saveFogInput.safeParse({ ...input, cell: 0 }).success).toBe(false);
    expect(saveFogInput.safeParse({ ...input, cell: -1 }).success).toBe(false);
    expect(saveFogInput.safeParse({ ...input, cell: 8001 }).success).toBe(false);
    expect(saveFogInput.safeParse({ ...input, cell: 1.5 }).success).toBe(false);
    expect(saveFogInput.safeParse({ ...input, cell: 8000 }).success).toBe(true);
    expect(saveFogInput.safeParse({ ...input, cell: 1 }).success).toBe(true);
  });

  it("rechaza uuid mal formados", () => {
    const input = validInput();
    expect(saveFogInput.safeParse({ ...input, mapId: "no-es-un-uuid" }).success).toBe(false);
    expect(saveFogInput.safeParse({ ...input, playthroughId: "" }).success).toBe(false);
  });

  it("rechaza si falta un campo o la máscara no es texto", () => {
    const withoutMap: Record<string, unknown> = { ...validInput() };
    delete withoutMap.mapId;
    expect(saveFogInput.safeParse(withoutMap).success).toBe(false);
    expect(saveFogInput.safeParse({ ...validInput(), mask: 42 }).success).toBe(false);
  });
});

describe("fogMatchesMap", () => {
  it("true cuando la grilla corresponde a las medidas del mapa", () => {
    expect(fogMatchesMap({ cols: 500, rows: 250, cell: 16 }, { width: 8000, height: 4000 })).toBe(
      true,
    );
    expect(fogMatchesMap({ cols: 150, rows: 100, cell: 2 }, { width: 300, height: 200 })).toBe(
      true,
    );
  });

  it("redondea hacia arriba cuando la celda no divide exacto", () => {
    expect(fogMatchesMap({ cols: 34, rows: 20, cell: 3 }, { width: 100, height: 60 })).toBe(true);
    expect(fogMatchesMap({ cols: 33, rows: 20, cell: 3 }, { width: 100, height: 60 })).toBe(false);
  });

  it("false si la celda no corresponde", () => {
    expect(fogMatchesMap({ cols: 150, rows: 100, cell: 1 }, { width: 300, height: 200 })).toBe(
      false,
    );
  });

  it("false si las medidas del mapa no corresponden", () => {
    expect(fogMatchesMap({ cols: 150, rows: 100, cell: 2 }, { width: 400, height: 200 })).toBe(
      false,
    );
    expect(fogMatchesMap({ cols: 150, rows: 100, cell: 2 }, { width: 300, height: 300 })).toBe(
      false,
    );
  });
});
