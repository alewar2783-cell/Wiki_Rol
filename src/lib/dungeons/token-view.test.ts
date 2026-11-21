import { describe, expect, it } from "vitest";
import type { Token } from "./tokens";
import { tokenColor } from "./tokens";
import {
  cellAtPoint,
  dropCell,
  placeMissing,
  playerRows,
  stackOffsets,
  tokenInitials,
  tokenLabel,
  tokensOnFloor,
} from "./token-view";

const token = (id: string, extra: Partial<Token> = {}): Token => ({
  id,
  participationId: null,
  label: id,
  floorId: "f1",
  col: 0,
  row: 0,
  ...extra,
});

describe("tokenInitials", () => {
  it("toma la primera letra de las dos primeras palabras, en mayúscula", () => {
    expect(tokenInitials("Lyra")).toBe("L");
    expect(tokenInitials("lyra del bosque")).toBe("LD");
    expect(tokenInitials("  Brann   Hierro ")).toBe("BH");
  });

  it("cuenta una letra con tilde o ñ como una sola y no parte emojis", () => {
    expect(tokenInitials("Óscar Ñandú")).toBe("ÓÑ");
    expect(tokenInitials("🐺 Lobo")).toBe("🐺L");
  });

  it("un texto vacío da «?»", () => {
    expect(tokenInitials("   ")).toBe("?");
  });
});

describe("tokenLabel", () => {
  it("usa el nombre tal cual si entra", () => {
    expect(tokenLabel("  Lyra ")).toBe("Lyra");
  });

  it("recorta a 40 sin partir un carácter de dos unidades", () => {
    expect(tokenLabel("a".repeat(60))).toBe("a".repeat(40));
    const cut = tokenLabel("🐺".repeat(30));
    expect(cut.length).toBeLessThanOrEqual(40);
    expect(cut).toBe("🐺".repeat(20));
  });
});

describe("cellAtPoint / dropCell", () => {
  it("da la casilla del punto, o null si cae fuera del piso", () => {
    expect(cellAtPoint(0, 0, 32, 4, 3)).toEqual({ col: 0, row: 0 });
    expect(cellAtPoint(95, 64, 32, 4, 3)).toEqual({ col: 2, row: 2 });
    expect(cellAtPoint(128, 10, 32, 4, 3)).toBeNull();
    expect(cellAtPoint(10, 96, 32, 4, 3)).toBeNull();
    expect(cellAtPoint(-1, 10, 32, 4, 3)).toBeNull();
    expect(cellAtPoint(10, -1, 32, 4, 3)).toBeNull();
    expect(cellAtPoint(Number.NaN, 10, 32, 4, 3)).toBeNull();
  });

  it("soltar fuera del piso o en la misma casilla no mueve nada", () => {
    const from = { col: 1, row: 1 };
    expect(dropCell(40, 40, 32, 4, 3, from)).toBeNull();
    expect(dropCell(500, 40, 32, 4, 3, from)).toBeNull();
    expect(dropCell(100, 40, 32, 4, 3, from)).toEqual({ col: 3, row: 1 });
  });
});

describe("tokensOnFloor", () => {
  it("deja solo las fichas del piso, en un orden estable (por id)", () => {
    const all = { b: token("b"), a: token("a"), z: token("z", { floorId: "f2" }) };
    expect(tokensOnFloor(all, "f1").map((one) => one.id)).toEqual(["a", "b"]);
  });
});

describe("stackOffsets", () => {
  it("una ficha sola no se corre", () => {
    expect(stackOffsets([token("a")])).toEqual({ a: { dx: 0, dy: 0 } });
  });

  it("dos fichas en la misma casilla se escalonan para que se vean las dos", () => {
    const offsets = stackOffsets([token("a"), token("b")]);
    expect(offsets.a).toEqual({ dx: 0, dy: 0 });
    expect(offsets.b).toEqual({ dx: 0.2, dy: 0.2 });
  });

  it("la tercera se corre hacia el otro lado, así las tres se distinguen", () => {
    const offsets = stackOffsets([token("a"), token("b"), token("c")]);
    expect(offsets.c).toEqual({ dx: -0.2, dy: -0.2 });
  });

  it("las de otras casillas no se corren, y el desplazamiento no se va de la casilla", () => {
    const many = Array.from({ length: 12 }, (_, i) => token(`t${String(i).padStart(2, "0")}`));
    const offsets = stackOffsets([...many, token("x", { col: 3 })]);
    expect(offsets.x).toEqual({ dx: 0, dy: 0 });
    for (const one of many) {
      expect(Math.abs(offsets[one.id]?.dx ?? 9)).toBeLessThanOrEqual(0.3);
      expect(Math.abs(offsets[one.id]?.dy ?? 9)).toBeLessThanOrEqual(0.3);
    }
  });
});

describe("playerRows", () => {
  const roster = [
    { participationId: "p1", name: "Lyra" },
    { participationId: "p2", name: "Brann" },
    { participationId: "p3", name: "Cael" },
  ];
  const floors = [
    { id: "f1", name: "Sótano" },
    { id: "f2", name: "Cripta" },
  ];

  it("cada jugador lleva el color de su orden en la lista y dónde está su ficha", () => {
    const tokens = {
      t1: token("t1", { participationId: "p1", floorId: "f1" }),
      t2: token("t2", { participationId: "p2", floorId: "f2" }),
    };
    const rows = playerRows(roster, tokens, "f1", floors);
    expect(rows.map((row) => row.color)).toEqual([tokenColor(0), tokenColor(1), tokenColor(2)]);
    expect(rows.map((row) => row.place)).toEqual(["here", "other", "none"]);
    expect(rows[1]?.floorName).toBe("Cripta");
    expect(rows[0]?.token?.id).toBe("t1");
    expect(rows[2]?.token).toBeNull();
  });

  it("las fichas de quien no está en la lista (inactivo) o sin jugador salen al final, para poder quitarlas", () => {
    const tokens = {
      t1: token("t1", { participationId: "p1" }),
      tz: token("tz", { participationId: "gone", label: "Zed" }),
      ta: token("ta", { participationId: null, label: "Trampa" }),
    };
    const rows = playerRows(roster, tokens, "f1", floors);
    expect(rows).toHaveLength(5);
    expect(rows.slice(3).map((row) => [row.place, row.name, row.token?.id])).toEqual([
      ["loose", "Trampa", "ta"],
      ["inactive", "Zed", "tz"],
    ]);
    expect(rows[3]?.participationId).toBeNull();
    expect(rows[4]?.participationId).toBe("gone");
  });

  it("una ficha de un piso que ya no existe se cuenta como de otro piso, sin nombre", () => {
    const tokens = { t1: token("t1", { participationId: "p1", floorId: "gone" }) };
    const row = playerRows(roster, tokens, "f1", floors)[0];
    expect(row?.place).toBe("other");
    expect(row?.floorName).toBe("");
  });
});

describe("placeMissing", () => {
  const roster = [
    { participationId: "p1", name: "Lyra" },
    { participationId: "p2", name: "Brann" },
    { participationId: "p3", name: "Cael" },
  ];
  const room = { x: 1, y: 1, w: 2, h: 1 };

  it("pone a los que no tienen ficha, cada uno en una casilla libre distinta, cerca de la sala", () => {
    const tokens = [token("t1", { participationId: "p1", col: 1, row: 1 })];
    const result = placeMissing(roster, tokens, "f1", [room], 5, 5, room);
    expect(result.full).toBe(false);
    expect(result.placements).toEqual([
      { participationId: "p2", name: "Brann", col: 2, row: 1 },
      { participationId: "p3", name: "Cael", col: 0, row: 0 },
    ]);
  });

  it("si el piso se llena, pone los que entran y avisa", () => {
    const result = placeMissing(roster, [], "f1", [], 2, 1, null);
    expect(result.placements.map((one) => one.participationId)).toEqual(["p1", "p2"]);
    expect(result.full).toBe(true);
  });

  it("sin faltantes no pone nada ni avisa", () => {
    const tokens = roster.map((one, i) => token(`t${i}`, { participationId: one.participationId }));
    expect(placeMissing(roster, tokens, "f1", [], 5, 5, null)).toEqual({
      placements: [],
      full: false,
    });
  });
});
