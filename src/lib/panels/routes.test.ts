import { describe, expect, it } from "vitest";
import { sheetImportPath, sheetPath } from "@/lib/sheet-path";
import { parsePanelHref, samePanel } from "./routes";

const ID = "d03cf18b-de26-46b7-8089-fbdaf5270756";
const sheet = (href: string) => parsePanelHref("eldoria", href);

describe("parsePanelHref: fichas", () => {
  it("entiende el código, con su consulta y su ancla", () => {
    expect(sheet(`${sheetPath("eldoria", ID)}?objeto=x#b-1`)).toMatchObject({
      kind: "sheet",
      id: ID,
      query: { objeto: "x" },
      href: `/w/eldoria/fichas/${ID}?objeto=x#b-1`,
    });
  });

  it("entiende la dirección linda: partida y nombre", () => {
    expect(sheet(sheetPath("eldoria", "los-lobos/lyra"))).toMatchObject({
      kind: "sheet",
      id: null,
      named: ["los-lobos", "lyra"],
    });
  });

  it("no confunde la pantalla de importar con un personaje", () => {
    expect(sheet(sheetImportPath("eldoria", ID))).toBeNull();
    expect(sheet(sheetImportPath("eldoria", ID, true))).toBeNull();
    expect(sheet("/w/eldoria/fichas/los-lobos/lyra/otra")).toBeNull();
  });

  it("los demás apartados siguen aceptando un solo tramo", () => {
    expect(sheet(`/w/eldoria/mapas/${ID}/algo`)).toBeNull();
    expect(sheet("/w/eldoria/fichas")).toMatchObject({ kind: "sheets" });
  });

  it("dos direcciones de la misma ficha son el mismo panel", () => {
    expect(samePanel("eldoria", sheetPath("eldoria", ID), `${sheetPath("eldoria", ID)}?t=1`)).toBe(
      true,
    );
  });
});
