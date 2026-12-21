import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { buildDocSheet, looksLikeSheetFile } from "./build";
import { docxToMarkdown, isDocx, NotDocxError } from "./docx";

const ID = "11111111-1111-4111-8111-111111111111";

const p = (text: string, style?: string, list = false) =>
  `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ""}${list ? '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>' : ""}</w:pPr><w:r><w:t>${text}</w:t></w:r></w:p>`;
const cell = (t: string) => `<w:tc>${p(t)}</w:tc>`;
const row = (...c: string[]) => `<w:tr>${c.map(cell).join("")}</w:tr>`;

function fixtureDocx(): Uint8Array {
  const body = [
    p("Raza: Elfo de prueba"),
    p("Nivel: 7"),
    p("Vida: 40/50"),
    p("Edad: 120"),
    p("Habilidades", "Title"),
    p("Salto &amp; golpe: avanza 3 casillas"),
    p("Escudo de luz", undefined, true),
    "<w:tbl>" + row("Objeto", "Cantidad") + row("Daga", "2") + "</w:tbl>",
    p("Historia", "Heading1"),
    p("Nació en un pueblo inventado."),
  ].join("");
  const xml = `<?xml version="1.0"?><w:document><w:body>${body}</w:body></w:document>`;
  return zipSync({ "word/document.xml": strToU8(xml), "[Content_Types].xml": strToU8("<x/>") });
}

describe("docxToMarkdown", () => {
  it("pasa títulos, listas, tablas y entidades", () => {
    const md = docxToMarkdown(fixtureDocx());
    expect(md).toContain("## Habilidades");
    expect(md).toContain("Salto & golpe");
    expect(md).toContain("- Escudo de luz");
    expect(md).toContain("| Daga | 2 |");
    expect(md).toContain("## Historia");
  });
  it("reconoce y rechaza lo que no es .docx", () => {
    expect(isDocx(fixtureDocx())).toBe(true);
    expect(isDocx(zipSync({ "a.txt": strToU8("x") }))).toBe(false);
    expect(() => docxToMarkdown(strToU8("no es un zip"))).toThrow(NotDocxError);
  });
});

describe("buildDocSheet", () => {
  it("arma campos, barra de vida y una nota por título", () => {
    const { file, summary } = buildDocSheet(docxToMarkdown(fixtureDocx()), ID);
    expect(file.formato).toBe("wikirol-ficha/1");
    expect(file.ficha_id).toBe(ID);
    expect(file.valores).toMatchObject({
      raza: { text: "Elfo de prueba" },
      vida: { current: 40, max: 50 },
    });
    const titles = (file.notas as { titulo: string }[]).map((n) => n.titulo);
    expect(titles).toEqual(expect.arrayContaining(["Habilidades", "Historia"]));
    expect(summary.values).toBeGreaterThanOrEqual(3);
  });
  it("acepta texto plano sin títulos sin perder nada", () => {
    const { file } = buildDocSheet("Nombre: X\nSuerte: 3\nUna línea suelta", ID);
    expect(file.valores).toMatchObject({ suerte: { number: 3 } });
    expect(
      (file.notas as { texto: string }[]).some((n) => n.texto.includes("Una línea suelta")),
    ).toBe(true);
  });
  it("si los valores iniciales se repiten en «Stats», usa los de «Stats» y no pierde los otros", () => {
    const { file } = buildDocSheet(
      "Vel: 20\nHp: 70\nAltura: 1,80\n## Stats\nVel: 300\nHp: 1.000\nHp actual: 500\n## Arma\nVel: 5",
      ID,
    );
    expect(file.valores).toMatchObject({
      velocidad: { notation: "300" },
      vida: { current: 500, max: 1000 },
    });
    expect((file.nuevos as { nombre: string }[]).map((n) => n.nombre)).toContain("Altura");
    const inicio = (file.notas as { titulo: string; texto: string }[]).find(
      (n) => n.titulo === "Inicio",
    );
    expect(inicio?.texto).toContain("Vel: 20");
  });
  it("distingue la respuesta de una IA de un texto de ficha", () => {
    expect(looksLikeSheetFile('{"formato": "wikirol-ficha/1"}')).toBe(true);
    expect(looksLikeSheetFile("Raza: elfo")).toBe(false);
  });
});
