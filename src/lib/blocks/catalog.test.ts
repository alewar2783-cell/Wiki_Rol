import { describe, expect, it } from "vitest";
import { blockCatalog, filterCatalog } from "./catalog";

const types = (query: string) => filterCatalog(query).map((item) => item.type);

describe("filterCatalog", () => {
  it("sin nada escrito muestra todos los bloques", () => {
    expect(filterCatalog("")).toHaveLength(blockCatalog.length);
  });

  it("encuentra sin importar tildes ni mayúsculas", () => {
    expect(types("TITULO")).toEqual(["heading_1", "heading_2", "heading_3"]);
    expect(types("viñ")).toEqual(["bulleted_item"]);
  });

  it("también busca por palabras clave", () => {
    expect(types("h2")).toEqual(["heading_2"]);
    expect(types("check")).toEqual(["todo_item"]);
  });

  it("pone primero lo que empieza igual", () => {
    expect(types("2")[0]).toBe("columns");
    expect(types("colum")).toEqual(["columns", "columns"]);
    expect(types("colec")).toEqual(["collection_view"]);
  });

  it("encuentra los bloques de ficha", () => {
    expect(types("vida")).toEqual(["progress"]);
    expect(types("ficha")).toEqual(["counter", "progress", "status_list", "formula"]);
    expect(types("fórmula")[0]).toBe("formula");
  });

  it("si nada coincide, la lista queda vacía", () => {
    expect(types("dragon")).toEqual([]);
  });
});

describe("los bloques que se esperan de un editor como Notion", () => {
  it.each([
    ["título", "heading_1"],
    ["viñetas", "bulleted_item"],
    ["numerada", "numbered_item"],
    ["tarea", "todo_item"],
    ["cita", "quote"],
    ["aviso", "callout"],
    ["separador", "divider"],
    ["plegable", "toggle"],
    ["código", "code"],
    ["tabla", "table"],
  ])("«/%s» encuentra %s", (query, type) => {
    expect(types(query)).toContain(type);
  });
});
