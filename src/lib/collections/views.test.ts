import { describe, expect, it } from "vitest";
import {
  configFromState,
  defaultViewState,
  parseViewConfig,
  type SavedView,
  stateFromView,
  viewChanged,
} from "./views";

const view: SavedView = {
  id: "v1",
  name: "Dragones",
  kind: "gallery",
  position: "a0",
  config: {
    filter: { columnId: "tipo", value: "dragon" },
    sort: { by: "nivel", dir: "desc" },
    cardColumns: ["nivel", "habitat"],
    cardSize: "l",
  },
};

describe("vistas guardadas", () => {
  it("una vista se convierte en lo que se ve y vuelve igual", () => {
    const state = stateFromView(view);
    expect(state.kind).toBe("gallery");
    expect(state.filter).toEqual({ columnId: "tipo", value: "dragon" });
    expect(configFromState(state)).toEqual(view.config);
    expect(viewChanged(view, state)).toBe(false);
  });

  it("detecta cambios sin guardar", () => {
    const state = { ...stateFromView(view), sort: null };
    expect(viewChanged(view, state)).toBe(true);
    expect(viewChanged(view, { ...stateFromView(view), kind: "table" })).toBe(true);
  });

  it("no guarda la búsqueda de texto ni lo que está por defecto", () => {
    expect(configFromState({ ...defaultViewState, query: "lobo" })).toEqual({});
    expect(
      configFromState({ ...defaultViewState, filter: { columnId: "tipo", value: "" } }),
    ).toEqual({});
  });

  it("de una configuración rota salva lo que se entiende", () => {
    expect(
      parseViewConfig({ sort: { by: "nivel", dir: "arriba" }, groupBy: "tipo", cardSize: "xl" }),
    ).toEqual({ groupBy: "tipo" });
    expect(parseViewConfig("nada")).toEqual({});
  });
});
