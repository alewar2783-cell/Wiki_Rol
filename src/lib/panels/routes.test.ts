import { describe, expect, it } from "vitest";
import { pageAddressHref, pageHref } from "@/lib/page-path";
import { sheetImportPath, sheetPath } from "@/lib/sheet-path";
import { parsePanelHref, samePanel } from "./routes";

const ID = "d03cf18b-de26-46b7-8089-fbdaf5270756";
const sheet = (href: string) => parsePanelHref("eldoria", href);
const page = sheet;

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

describe("parsePanelHref: páginas", () => {
  it("primero el código, con o sin título", () => {
    expect(page(pageHref("eldoria", ID, "La cueva"))).toMatchObject({
      kind: "page",
      key: "p/f5270756",
      id: "la-cueva-f5270756",
    });
    expect(samePanel("eldoria", pageHref("eldoria", ID, "La cueva"), `/w/eldoria/p/${ID}`)).toBe(
      true,
    );
  });

  it("si no es un código, es un título: solo, o con su campaña o partida", () => {
    expect(page(pageAddressHref("eldoria", "la-cueva"))).toMatchObject({
      kind: "page",
      id: null,
      named: ["la-cueva"],
    });
    expect(page(pageAddressHref("eldoria", "los-lobos/la-cueva"))).toMatchObject({
      kind: "page",
      id: null,
      named: ["los-lobos", "la-cueva"],
    });
    expect(page("/w/eldoria/p/los-lobos/la-cueva/otra")).toBeNull();
  });
});
