import { describe, expect, it } from "vitest";
import { createMask, packMask } from "@/lib/fog/mask";
import type { FogData, FogViewer } from "@/server/queries/map-fog";
import {
  acceptResponse,
  fogHiddenAlpha,
  fogPins,
  fogToMask,
  GM_FOG_ALPHA,
  nextView,
  shouldKeepPrevious,
} from "./fog-state";

const grid = { cols: 4, rows: 2, cell: 10 };

function fogOf(revealed: boolean, overrides: Partial<FogData> = {}): FogData {
  return {
    playthroughId: "pt-1",
    ...grid,
    mask: packMask(createMask(grid, revealed)),
    updatedAt: "2026-11-12T10:00:00.000Z",
    mode: "player",
    ...overrides,
  };
}

const viewOf = (fog: FogData | null, extra: Partial<FogViewer> = {}): FogViewer => ({
  fog,
  editable: null,
  reason: null,
  ...extra,
});

describe("fogToMask", () => {
  it("sin niebla no hay máscara", () => {
    expect(fogToMask(null)).toBeNull();
  });

  it("una máscara válida se lee con su grilla", () => {
    const mask = fogToMask(fogOf(true));
    expect(mask).not.toBeNull();
    expect(mask?.cols).toBe(4);
    expect(mask?.rows).toBe(2);
    expect(mask?.cell).toBe(10);
  });

  it("una máscara de longitud mala da null (no tapa nada)", () => {
    expect(fogToMask(fogOf(true, { mask: "AAAA" }))).toBeNull();
  });

  it("una máscara con caracteres que no son base64 da null", () => {
    const good = fogOf(true).mask;
    expect(fogToMask(fogOf(true, { mask: "!".repeat(good.length) }))).toBeNull();
  });
});

describe("fogHiddenAlpha", () => {
  it.each([
    ["player", false, 255],
    ["player", true, 255],
    ["gm", true, 255],
    ["gm", false, GM_FOG_ALPHA],
  ] as const)("modo %s, ver como jugador %s → %i", (mode, asPlayer, expected) => {
    expect(fogHiddenAlpha(mode, asPlayer)).toBe(expected);
  });

  it("la niebla del GM es translúcida", () => {
    expect(GM_FOG_ALPHA).toBe(140);
  });
});

describe("shouldKeepPrevious", () => {
  const prev = fogOf(false);
  const next = fogOf(true, { updatedAt: "2026-11-12T11:00:00.000Z" });

  it("si la consulta falló conserva la anterior", () => {
    expect(shouldKeepPrevious(prev, "error")).toBe(prev);
  });

  it("si la consulta falló y no había nada, sigue sin haber nada", () => {
    expect(shouldKeepPrevious(null, "error")).toBeNull();
  });

  it("un null explícito quita la niebla", () => {
    expect(shouldKeepPrevious(prev, null)).toBeNull();
  });

  it("un dato nuevo reemplaza al anterior", () => {
    expect(shouldKeepPrevious(prev, next)).toBe(next);
    expect(shouldKeepPrevious(null, next)).toBe(next);
  });
});

describe("nextView", () => {
  const prev = viewOf(fogOf(false), { editable: { playthroughId: "pt-1", playthroughName: "A" } });

  it("si fetchFog falló (rechazó) se conserva la vista anterior", () => {
    expect(nextView(prev, "error")).toBe(prev);
  });

  it("si la respuesta trae failed, se conserva la vista anterior", () => {
    expect(nextView(prev, viewOf(null, { failed: true }))).toBe(prev);
  });

  it("una respuesta sin niebla y sin failed quita la niebla", () => {
    const empty = viewOf(null);
    expect(nextView(prev, empty)).toBe(empty);
  });

  it("una respuesta con niebla nueva reemplaza a la anterior", () => {
    const fresh = viewOf(fogOf(true));
    expect(nextView(prev, fresh)).toBe(fresh);
  });
});

describe("acceptResponse", () => {
  it("acepta solo la respuesta de la última petición", () => {
    expect(acceptResponse(3, 3)).toBe(true);
    expect(acceptResponse(3, 2)).toBe(false);
    expect(acceptResponse(3, 1)).toBe(false);
  });

  it("una petición posterior invalida a las anteriores aunque lleguen tarde", () => {
    // pedido 1, pedido 2; llega primero la 2 y después la 1
    expect(acceptResponse(2, 2)).toBe(true);
    expect(acceptResponse(2, 1)).toBe(false);
  });
});

describe("fogPins", () => {
  // celdas de 10 px, 4 × 2: se revela solo la primera
  const mask = createMask(grid, false);
  mask.bits[0] = 0b0000_0001;
  const pins = [
    { id: "a", x: 5, y: 5 }, // revelada
    { id: "b", x: 25, y: 5 }, // oculta
  ];

  it("sin niebla todos los pines", () => {
    expect(fogPins(pins, undefined)).toBe(pins);
  });

  it("sin máscara (inválida) todos los pines", () => {
    expect(fogPins(pins, { mask: null, alpha: 255 })).toBe(pins);
  });

  it("vista de jugador (alfa 255): quita los pines bajo celdas ocultas", () => {
    expect(fogPins(pins, { mask, alpha: 255 }).map((pin) => pin.id)).toEqual(["a"]);
  });

  it("vista del GM (translúcida): ve todos los pines", () => {
    expect(fogPins(pins, { mask, alpha: GM_FOG_ALPHA })).toBe(pins);
  });
});
