import { describe, expect, it } from "vitest";
import {
  closeTab,
  DEFAULT_TABS,
  DETAIL_TAB,
  onlyAvailable,
  openTab,
  readTabs,
  splitTab,
  type SheetTabsState,
  tabsStorageKey,
  unsplit,
  withoutDetail,
} from "./tabs";

const state2: SheetTabsState = { open: ["stats", "notas"], panes: ["stats"] };

describe("readTabs", () => {
  it("vuelve a Stats si lo guardado no se entiende", () => {
    expect(readTabs(null)).toEqual(DEFAULT_TABS);
    expect(readTabs("{roto")).toEqual(DEFAULT_TABS);
    expect(readTabs('{"open":["otra"],"panes":["otra"]}')).toEqual(DEFAULT_TABS);
    expect(readTabs('{"open":[],"panes":[]}')).toEqual(DEFAULT_TABS);
  });

  it("no acepta un panel que no esté abierto", () => {
    expect(readTabs('{"open":["stats"],"panes":["notas"]}')).toEqual(DEFAULT_TABS);
  });

  it("habilidades es una pestaña", () => {
    const saved: SheetTabsState = { open: ["stats", "habilidades"], panes: ["habilidades"] };
    expect(readTabs(JSON.stringify(saved))).toEqual(saved);
  });

  it("inventario es una pestaña, y lo guardado sin ella sigue valiendo", () => {
    const saved: SheetTabsState = { open: ["stats", "inventario"], panes: ["inventario"] };
    expect(readTabs(JSON.stringify(saved))).toEqual(saved);
    expect(readTabs('{"open":["notas"],"panes":["notas"]}')).toEqual({
      open: ["notas"],
      panes: ["notas"],
    });
  });

  it("si la ficha no ofrece inventario, se ignora", () => {
    const saved: SheetTabsState = { open: ["stats", "inventario"], panes: ["inventario"] };
    expect(onlyAvailable(saved, ["stats", "notas"])).toEqual(DEFAULT_TABS);
    const split: SheetTabsState = { open: ["stats", "inventario"], panes: ["stats", "inventario"] };
    expect(onlyAvailable(split, ["stats"])).toEqual({ open: ["stats"], panes: ["stats"] });
  });

  it("recupera lo guardado", () => {
    const saved: SheetTabsState = { open: ["stats", "notas"], panes: ["stats", "notas"] };
    expect(readTabs(JSON.stringify(saved))).toEqual(saved);
  });
});

describe("openTab", () => {
  it("agrega la pestaña una sola vez y la muestra", () => {
    const opened = openTab(DEFAULT_TABS, "notas");
    expect(opened.open).toEqual(["resumen", "notas"]);
    expect(opened.panes).toEqual(["notas"]);
    expect(openTab(opened, "notas").open).toHaveLength(2);
  });

  it("con dos paneles, cambia el segundo", () => {
    const split: SheetTabsState = {
      open: ["stats", "notas", "trasfondo"],
      panes: ["stats", "notas"],
    };
    expect(openTab(split, "trasfondo").panes).toEqual(["stats", "trasfondo"]);
  });

  it("no toca los paneles si la pestaña ya se ve", () => {
    const split: SheetTabsState = { open: ["stats", "notas"], panes: ["stats", "notas"] };
    expect(openTab(split, "stats").panes).toEqual(["stats", "notas"]);
  });
});

describe("closeTab", () => {
  it("muestra otra pestaña si cierra la que se veía", () => {
    expect(closeTab(state2, "stats").panes).toEqual(["notas"]);
    expect(closeTab(state2, "stats").open).toEqual(["notas"]);
  });

  it("no cierra la última", () => {
    expect(closeTab({ open: ["stats"], panes: ["stats"] }, "stats").open).toEqual(["stats"]);
  });

  it("con dos paneles, deja el otro", () => {
    const split: SheetTabsState = { open: ["stats", "notas"], panes: ["stats", "notas"] };
    expect(closeTab(split, "stats").panes).toEqual(["notas"]);
  });
});

describe("dividir", () => {
  it("pone la pestaña al lado y se puede deshacer", () => {
    expect(splitTab(state2, "notas").panes).toEqual(["stats", "notas"]);
    expect(unsplit(splitTab(state2, "notas")).panes).toEqual(["notas"]);
  });

  it("no pone una pestaña al lado de sí misma", () => {
    expect(splitTab(state2, "stats").panes).toEqual(["stats"]);
  });
});

describe("onlyAvailable", () => {
  it("saca lo que quien mira no tiene, y siempre deja algo", () => {
    expect(onlyAvailable(state2, ["stats"])).toEqual({ open: ["stats"], panes: ["stats"] });
    expect(onlyAvailable({ open: ["notas"], panes: ["notas"] }, ["stats"])).toEqual(DEFAULT_TABS);
    expect(onlyAvailable(state2, ["stats", "notas"])).toEqual(state2);
  });
});

it("cada ficha guarda sus pestañas", () => {
  expect(tabsStorageKey("a")).not.toEqual(tabsStorageKey("b"));
});

describe("pestañas propias en las guardadas", () => {
  it("acepta una pestaña custom con id y rechaza una inventada", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const saved = { open: ["stats", `custom:${id}`], panes: [`custom:${id}`] };
    expect(readTabs(JSON.stringify(saved))).toEqual(saved);
    const fake = { open: ["stats", "custom:x"], panes: ["stats"] };
    expect(readTabs(JSON.stringify(fake))).toEqual(DEFAULT_TABS);
  });
});

describe("la habilidad u objeto abierto", () => {
  const before: SheetTabsState = { open: ["stats", "notas"], panes: ["notas"] };

  it("nunca se guarda: al cerrarla queda lo que había antes", () => {
    const shown = openTab(before, DETAIL_TAB);
    expect(shown.panes).toEqual([DETAIL_TAB]);
    expect(withoutDetail(shown, before)).toEqual(before);
    expect(readTabs(JSON.stringify(shown))).toEqual(DEFAULT_TABS);
  });

  it("elegir otra pestaña se guarda, y al lado queda la otra", () => {
    const shown = openTab(before, DETAIL_TAB);
    expect(withoutDetail(openTab(shown, "stats"), before).panes).toEqual(["stats"]);
    expect(withoutDetail(splitTab(before, DETAIL_TAB), before).panes).toEqual(["notas"]);
  });
});
