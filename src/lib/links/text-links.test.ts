import { describe, expect, it } from "vitest";
import { resolveTextLinks, textLinkPieces, withoutLinkMarks } from "./text-links";

type Page = { id: string; title: string; children: Page[] };
const page = (id: string, title: string, children: Page[] = []): Page => ({
  id,
  title,
  children,
});

describe("textLinkPieces", () => {
  it("separa los enlaces con su alias y tira los incrustados", () => {
    expect(textLinkPieces("Invoca un [[Mímicos|mímico]] ![[foto.png]]y ya")).toEqual([
      { text: "Invoca un " },
      { target: "Mímicos", label: "mímico" },
      { text: " " },
      { text: "y ya" },
    ]);
  });
  it("entiende rutas, títulos y la barra escapada", () => {
    expect(textLinkPieces("[[Wiki/Bestiario/Mímicos#Cofre\\|cofre]]")).toEqual([
      { target: "Mímicos", label: "cofre" },
    ]);
    expect(textLinkPieces("[[Mímicos]]")).toEqual([{ target: "Mímicos", label: "Mímicos" }]);
    expect(textLinkPieces("[[#Reglas]]")).toEqual([{ text: "Reglas" }]);
  });
});

it("withoutLinkMarks deja solo lo que se lee", () => {
  expect(withoutLinkMarks("Un [[Mímicos|mímico]] y [[Torre]]")).toBe("Un mímico y Torre");
  expect(withoutLinkMarks("sin enlaces")).toBe("sin enlaces");
});

it("resolveTextLinks prefiere las páginas del personaje y omite lo que no se ve", () => {
  const tree = [page("mundo", "Mímicos"), page("ficha", "Lyra", [page("propia", "mimicos")])];
  expect(resolveTextLinks(["[[Mímicos|x]] [[Oculta]]"], tree, "ficha")).toEqual({
    mimicos: { id: "propia", title: "mimicos" },
  });
  expect(resolveTextLinks(["nada"], tree, "ficha")).toEqual({});
});
