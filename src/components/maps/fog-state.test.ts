import { describe, expect, it } from "vitest";
import { createMask, packMask } from "@/lib/fog/mask";
import type { FogData, FogViewer } from "@/server/queries/map-fog";
import {
  acceptResponse,
  fogHiddenAlpha,
  fogPins,
  fogBounds,
  fogToMask,
  GM_FOG_ALPHA,
  mergeInitial,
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

describe("fogBounds", () => {
  it("mapa que encaja justo en la grilla: coincide con la imagen", () => {
    // 800 × 600 con celdas de 2 px: 400 × 300 celdas
    expect(fogBounds({ cols: 400, rows: 300, cell: 2 }, 600)).toEqual([
      [0, 0],
      [600, 800],
    ]);
  });

  it("mapa que no encaja (4100 × 2050, celda 9): la grilla se pasa por abajo y por la derecha", () => {
    // cols = ceil(4100 / 9) = 456 → 4104 px; rows = ceil(2050 / 9) = 228 → 2052 px
    const [[south, west], [north, east]] = fogBounds({ cols: 456, rows: 228, cell: 9 }, 2050);
    // el borde de arriba y el de la izquierda quedan en el de la imagen (el eje Y va invertido)
    expect(north).toBe(2050);
    expect(west).toBe(0);
    // y la grilla se pasa por la derecha (4104) y por abajo (lat -2 = 2 px bajo la imagen)
    expect(east).toBe(4104);
    expect(south).toBe(-2);
  });

  it("una celda mide `cell` píxeles del mapa en pantalla", () => {
    const [[south, west], [north, east]] = fogBounds({ cols: 456, rows: 228, cell: 9 }, 2050);
    expect((east - west) / 456).toBe(9);
    expect((north - south) / 228).toBe(9);
  });
});

describe("mergeInitial", () => {
  const old = fogOf(false, { updatedAt: "2026-11-12T10:00:00.000Z" });
  const fresh = fogOf(true, { updatedAt: "2026-11-12T11:00:00.000Z" });
  const current = viewOf(fresh, { editable: { playthroughId: "pt-1", playthroughName: "A" } });

  it("un initial con failed no pisa la vista actual", () => {
    expect(mergeInitial(current, viewOf(null, { failed: true }))).toBe(current);
  });

  it("un initial más viejo (misma partida) no pisa a uno más nuevo llegado en tiempo real", () => {
    const merged = mergeInitial(current, viewOf(old));
    expect(merged.fog).toBe(fresh);
  });

  it("un initial más viejo trae igualmente lo suyo que no es la niebla", () => {
    const merged = mergeInitial(current, viewOf(old, { reason: "view-as" }));
    expect(merged.fog).toBe(fresh);
    expect(merged.reason).toBe("view-as");
    expect(merged.editable).toBeNull();
  });

  it("un initial más nuevo reemplaza", () => {
    const next = viewOf(fogOf(false, { updatedAt: "2026-11-12T12:00:00.000Z" }));
    expect(mergeInitial(current, next)).toBe(next);
  });

  it("compara las fechas como instantes, no como texto", () => {
    const sameInstant = viewOf(fogOf(true, { updatedAt: "2026-11-12T13:00:00+02:00" }));
    // 13:00+02:00 = 11:00Z = igual que `fresh`: no es más viejo, manda el del servidor
    expect(mergeInitial(current, sameInstant)).toBe(sameInstant);
    const older = viewOf(fogOf(true, { updatedAt: "2026-11-12T12:30:00+02:00" }));
    expect(mergeInitial(current, older).fog).toBe(fresh);
  });

  it("de otra partida (o de otro modo) manda el initial aunque sea más viejo", () => {
    const other = viewOf(fogOf(true, { playthroughId: "pt-2", updatedAt: "2026-11-01T00:00:00Z" }));
    expect(mergeInitial(current, other)).toBe(other);
  });

  it("de otro modo (GM / jugador) manda el initial aunque sea más viejo", () => {
    const asGm = viewOf(fogOf(true, { mode: "gm", updatedAt: "2026-11-01T00:00:00Z" }));
    expect(mergeInitial(current, asGm)).toBe(asGm);
  });

  it("un initial correcto sin niebla quita la niebla", () => {
    const empty = viewOf(null);
    expect(mergeInitial(current, empty)).toBe(empty);
  });

  it("sin niebla actual, el initial manda", () => {
    const next = viewOf(old);
    expect(mergeInitial(viewOf(null), next)).toBe(next);
  });
});
