import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { parseAiResponse } from "@/lib/sheets/import/validate";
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

describe("tarjetas de un documento", () => {
  type Obj = Record<string, unknown> & { nombre: string };
  const objects = (file: Record<string, unknown>) => (file.objetos ?? []) as Obj[];

  it("cada habilidad con su categoría y su nivel; los rótulos de adentro no cortan", () => {
    const { abilities, file } = buildDocSheet(
      "## Habilidades\nSalto largo: avanza 3 casillas\n\nCalma (LVL 4)\nRecupera 4 de maná.\n\nPuntos:\n\nPiel de roca\n\nReduce el daño.\n## Rasgos\nTerco: no cambia de idea",
      ID,
    );
    expect(abilities).toEqual([
      {
        name: "Salto largo",
        category: "Habilidades",
        level: null,
        description: "avanza 3 casillas",
      },
      {
        name: "Calma",
        category: "Habilidades",
        level: 4,
        description: "Recupera 4 de maná.\n\nPuntos:",
      },
      {
        name: "Piel de roca",
        category: "Habilidades",
        level: null,
        description: "Reduce el daño.",
      },
      { name: "Terco", category: "Rasgos", level: null, description: "no cambia de idea" },
    ]);
    expect(file.notas).toEqual([]);
    expect(file.objetos).toBeUndefined();
  });

  it("sin renglones en blanco, cada «Nombre: texto» es una; un título adentro también", () => {
    const { abilities } = buildDocSheet(
      "## Habilidades\nUno: a\nDos: b\nsigue\n### Tercera\ntexto\n## Historia\nNació lejos.",
      ID,
    );
    expect(abilities.map((a) => [a.name, a.description])).toEqual([
      ["Uno", "a"],
      ["Dos", "b\nsigue"],
      ["Tercera", "texto"],
    ]);
  });

  it("reliquias, armas y objetos sueltos, con nivel, rareza, usos, cantidad y si está equipado", () => {
    const { file } = buildDocSheet(
      "## Reliquias\n2 personales\n\nTalismán(LVL 3):\nEquipado de forma normal\nDa suerte.\n\nPotencia:\nayuda a otro\n\nCapa gris:\nSin equipar\nAbriga.\n## Armas\nEspada curva:\nMítica\n\n-Filo: corta\n\nUsos: 50\n\n🔒\nBruma:\n\nLanza de niebla:\nÉpica\n\nArma mítica:\nMazo del trueno\n## Objetos\n-mapa\n-flores x5",
      ID,
    );
    expect(objects(file)).toMatchObject([
      { nombre: "Talismán", tipos: ["Reliquia"], rareza: "3", equipado: true },
      { nombre: "Capa gris", equipado: false },
      { nombre: "Espada curva", tipos: ["Arma"], rareza: "Mítico", usos: 50 },
      { nombre: "Bruma", rareza: "Épico" },
      { nombre: "Mazo del trueno" },
      { nombre: "mapa", cantidad: 1 },
      { nombre: "flores", cantidad: 5 },
    ]);
    expect(objects(file)[0]!.efectos).toContain("ayuda a otro");
    // Lo que no es un objeto queda en una nota
    expect(file.notas).toEqual([{ titulo: "Reliquias", texto: "2 personales" }]);
    const parsed = parseAiResponse(JSON.stringify(file), { sheetId: ID, targets: [] });
    expect(parsed.ok && !parsed.value.hasErrors && parsed.value.objects).toHaveLength(7);
  });

  it("dos objetos con el mismo nombre no comparten ref, y un texto larguísimo va además a una nota", () => {
    const { file, abilities } = buildDocSheet(
      `## Armas\nDaga:\nRara\n\nDaga:\nComún\n## Habilidades\nLarga:\n${"x".repeat(2500)}`,
      ID,
    );
    expect(objects(file).map((o) => o.ref)).toEqual(["doc_daga", "doc_daga_2"]);
    expect(abilities[0]!.description).toHaveLength(2000);
    expect((file.notas as { texto: string }[])[0]!.texto).toHaveLength(2500);
  });
});
