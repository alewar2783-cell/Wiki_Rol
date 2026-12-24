import { describe, expect, it } from "vitest";
import { pageAddressHref, pageHref } from "@/lib/page-path";
import { sheetAbilityPath, sheetImportPath, sheetItemPath, sheetPath } from "@/lib/sheet-path";
import { besideSlot, parsePanelHref, samePanel } from "./routes";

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

describe("los objetos y las habilidades de una ficha, en su panel", () => {
  const item = (id: string, owner = ID) => sheetItemPath("eldoria", owner, id);
  const own = sheetPath("eldoria", ID);

  it("cada uno es un panel distinto del de la ficha", () => {
    expect(sheet(item("a"))).toMatchObject({ kind: "item", id: ID, part: "a" });
    expect(sheet(sheetAbilityPath("eldoria", ID, "b"))).toMatchObject({
      kind: "ability",
      id: ID,
      part: "b",
    });
    expect(samePanel("eldoria", own, item("a"))).toBe(false);
    expect(samePanel("eldoria", item("a"), item("b"))).toBe(false);
  });

  it("el primero va al lado, y el siguiente de la misma ficha toma su lugar", () => {
    const slot = (panels: string[], from: number, href: string) =>
      besideSlot("eldoria", panels, from, href, 2);
    expect(slot([own], 0, item("a"))).toBe("beside");
    expect(slot([own, item("a")], 0, item("b"))).toBe(1);
    expect(slot([own, item("a", "00000000-0000-4000-8000-000000000001")], 0, item("b"))).toBe(
      "beside",
    );
  });

  it("con todo ocupado no tapa la ficha desde donde se tocó", () => {
    const panels = ["/w/eldoria/wiki", "/w/eldoria/mapas", own];
    expect(besideSlot("eldoria", panels, 2, item("a"), 2)).toBe(1);
  });
});
