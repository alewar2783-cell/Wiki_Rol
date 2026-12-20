import { strToU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { parseAiResponse } from "@/lib/sheets/import/validate";
import { buildPlan } from "./plan";
import { buildNotionSheetPlan, buildSheetPlan } from "./sheet";
import type { Entry } from "./types";

// Una exportación de Notion INVENTADA con la forma de una ficha de rol: estadísticas en tablas, dinero en
// recuadros, un inventario como base de datos (con su plantilla vacía, repetido en «_all»), habilidades.
const id = (n: number) => n.toString(16).padStart(32, "0");
const ROOT = id(1);
const INFO = id(2);
const STATS = id(3);
const BASIC = id(4);
const INV = id(5);
const SKILLS = id(6);
const INVDB = id(7);

const files: Record<string, string> = {
  [`Heroína ${ROOT}.md`]: [
    "# Heroína",
    "",
    "**NOMBRE:** Heroína | ",
    "",
    "**RAZA:** Elfa | ",
    "",
    "**TITULO:** ",
    "”La Primera Llama”",
    "",
    "Una aventurera.",
    "",
  ].join("\n"),
  [`Heroína ${ROOT}/Información ${INFO}.md`]: "# Información\n",
  [`Heroína ${ROOT}/Información ${INFO}/Estadísticas ${STATS}.md`]: [
    "# Estadísticas",
    "",
    "# Estadísticas Principales",
    "",
    "| **VIDA MAX** | 50 |",
    "| --- | --- |",
    "| **MANÁ MAX** | 20 |",
    "",
    "| **Velocidad** | 20 |",
    "| --- | --- |",
    "| **Precisión** | 15 |",
    "| **Fuerza** | 3 |",
    "| **Daño** | 2 |",
    "",
    "## Estadísticas Secundarias",
    "",
    "| **Voluntad** | 40 |",
    "| --- | --- |",
    "| **Suerte** | 30 |",
    "",
  ].join("\n"),
  [`Heroína ${ROOT}/Información ${INFO}/Información Básica ${BASIC}.md`]: [
    "# Información Básica",
    "",
    "## Sobre la heroína",
    "",
    "Edad: 20",
    "",
    "Altura: 1,69",
    "",
  ].join("\n"),
  [`Heroína ${ROOT}/Información ${INFO}/Inventario ${INV}.md`]: [
    "# Inventario",
    "",
    "# Economía",
    "",
    "> Oro",
    "> ",
    "",
    "<aside>",
    '<img src="https://app.notion.com/icons/token_gray.svg" alt="x" width="40px" />',
    "",
    "125",
    "",
    "</aside>",
    "",
  ].join("\n"),
  [`Heroína ${ROOT}/Información ${INFO}/Habilidades y Rasgos ${SKILLS}.md`]: [
    "# Habilidades y Rasgos",
    "",
    "# Habilidades Principales",
    "",
    "## **Semi Elfo**",
    "",
    "Vive unos 300 años.",
    "",
    "## Meditación",
    "",
    "Recupera maná al descansar.",
    "",
  ].join("\n"),
  // La base del inventario: dos copias (la corta y la completa), con la fila de plantilla
  [`Heroína ${ROOT}/Información ${INFO}/Inventario ${INVDB}.csv`]:
    '\uFEFFObjeto,Cantidad,Tipo,Equipado,Rareza,Usos,Descripción\nNuevo Objeto,1,,No,,,\nEspada corta,1,"Arma, Espada",Sí,Raro,,Filosa\nPoción,3,Consumible,No,Común,2,Cura 10\n',
  [`Heroína ${ROOT}/Información ${INFO}/Inventario ${INVDB}_all.csv`]:
    '\uFEFFObjeto,Cantidad,Descripción,Equipado,Rareza,Tipo,Usos\nNuevo Objeto,1,,No,,,\nEspada corta,1,Filosa,Sí,Raro,"Arma, Espada",\nPoción,3,Cura 10,No,Común,Consumible,2\n',
  [`Heroína ${ROOT}/Información ${INFO}/Inventario ${INVDB}/Nuevo Objeto ${id(8)}.md`]:
    "# Nuevo Objeto\n\nCantidad: 1\nEquipado: No\n\n# Nombre del objeto\n\nDescripción",
  // Una lista de nombres (la «vista» de una base) y una página sin título
  [`Heroína ${ROOT}/Información ${INFO}.csv`]: "\uFEFFName\nEstadísticas\nInventario\n",
  [`Heroína ${ROOT}/Información ${INFO}_all.csv`]:
    "\uFEFFName\nEstadísticas\nInventario\nHabilidades\n",
  [`Heroína ${ROOT}/Sin título ${id(9)}.md`]: "",
};
const entries: Entry[] = Object.entries(files).map(([path, text]) => ({
  path,
  data: strToU8(text),
}));
const SHEET = "11111111-1111-4111-8111-111111111111";

describe("la ficha sale de Notion sin IA", () => {
  const plan = buildPlan(entries);
  const sheet = buildSheetPlan(plan, SHEET);

  it("las tablas de Markdown son tablas del editor, no código", () => {
    const stats = plan.pages.find((p) => p.title === "Estadísticas")!;
    const tables = stats.blocks.filter((b) => b.type === "table");
    expect(tables).toHaveLength(3);
    expect(tables[0]!.content.rows).toEqual([
      ["VIDA MAX", "50"],
      ["MANÁ MAX", "20"],
    ]);
    expect(stats.blocks.some((b) => b.type === "code")).toBe(false);
  });

  it("las estadísticas, el dinero y los datos básicos llegan a sus campos", () => {
    const values = (sheet.file as { valores: Record<string, unknown> }).valores;
    expect(values.vida).toMatchObject({ max: 50 });
    expect(values.mana).toMatchObject({ max: 20 });
    expect(values.velocidad).toBeDefined();
    expect(values.fuerza).toBeDefined();
    expect(values.oro).toBeDefined();
    expect(sheet.summary!.values).toBeGreaterThan(6);
  });

  it("el archivo de la ficha lo acepta la pantalla de siempre", () => {
    const parsed = parseAiResponse(JSON.stringify(sheet.file), { sheetId: SHEET, targets: [] });
    expect(parsed.ok).toBe(true);
  });

  it("las habilidades van al módulo de habilidades, con su categoría, y no a las notas", () => {
    expect(sheet.abilities).toEqual([
      {
        name: "Semi Elfo",
        category: "Habilidades Principales",
        description: "Vive unos 300 años.",
      },
      {
        name: "Meditación",
        category: "Habilidades Principales",
        description: "Recupera maná al descansar.",
      },
    ]);
    const notes = (sheet.file as { notas: { titulo: string }[] }).notas.map((n) => n.titulo);
    expect(notes.some((t) => t.startsWith("Habilidad:"))).toBe(false);
  });

  it("el inventario sale de la versión completa, una vez, sin la plantilla", () => {
    expect(plan.tables).toHaveLength(1);
    expect(
      plan.pages.filter((p) => p.title === "Inventario" && p.blocks[0]?.type === "table"),
    ).toHaveLength(1);
    expect(sheet.items).toEqual([
      {
        name: "Espada corta",
        quantity: 1,
        types: ["Arma", "Espada"],
        rarity: "Raro",
        equipped: true,
        uses: null,
        description: "Filosa",
      },
      {
        name: "Poción",
        quantity: 3,
        types: ["Consumible"],
        rarity: "Común",
        equipped: false,
        uses: 2,
        description: "Cura 10",
      },
    ]);
    expect(sheet.templateRows).toBe(1);
  });

  it("las plantillas vacías y las listas de nombres no se traen, y se avisa", () => {
    const titles = plan.pages.map((p) => p.title);
    expect(titles).not.toContain("Nuevo Objeto");
    expect(titles).not.toContain("Sin título");
    const kinds = plan.review.map((r) => r.kind);
    expect(kinds).toContain("plantilla");
    expect(kinds).toContain("indice_omitido");
    expect(JSON.stringify(plan.review)).not.toContain("Filosa");
  });

  it("el título de la portada, escrito en la línea de abajo y entre comillas, llega al campo", () => {
    const built = buildSheetPlan(buildPlan(entries), SHEET);
    const valores = (built.file as { valores: Record<string, unknown> }).valores;
    expect(valores.titulo).toEqual({ text: "La Primera Llama" });
    expect(valores.raza).toEqual({ text: "Elfa" });
  });
});

describe("el árbol no repite la carpeta de la mudanza", () => {
  const flat = buildNotionSheetPlan(buildPlan(entries), SHEET).plan;
  const byTitle = (title: string) => flat.pages.find((p) => p.title === title)!;

  it("las páginas de la raíz y de la carpeta «Información» cuelgan directo de la carpeta de la mudanza", () => {
    for (const title of ["Estadísticas", "Inventario", "Habilidades y Rasgos"]) {
      expect(byTitle(title).parentKey).toBeNull();
    }
    expect(flat.pages.some((p) => p.kind === "folder" && p.parentKey === null)).toBe(false);
  });

  it("la raíz se queda como página suelta solo si trae texto y sin hijos", () => {
    const root = flat.pages.find((p) => p.title === "Heroína");
    if (root) {
      expect(root.blocks.length).toBeGreaterThan(0);
      expect(flat.pages.some((p) => p.parentKey === root.key)).toBe(false);
    }
  });

  it("padres antes que hijos", () => {
    const at = (key: string) => flat.pages.findIndex((p) => p.key === key);
    for (const page of flat.pages)
      if (page.parentKey) expect(at(page.parentKey)).toBeLessThan(at(page.key));
  });
});

describe("carpetas sin id en el nombre (así vino una descarga real)", () => {
  const A = id(21);
  const B = id(22);
  const C = id(23);
  const mk = (files: Record<string, string>): Entry[] =>
    Object.entries(files).map(([path, text]) => ({ path, data: strToU8(text) }));
  const flat = buildNotionSheetPlan(
    buildPlan(
      mk({
        [`Mundo ${A}.md`]: "Texto de la portada",
        [`Mundo/Bestiario ${B}.md`]: "Bestias",
        [`Mundo/Bestiario/Criaturas ${C}.csv`]: "\uFEFFNombre\nZombie\nLobo\n",
        [`Mundo/Bestiario/Criaturas/Zombie ${id(24)}.md`]: "Lento",
        [`Mundo/Bestiario/Criaturas/Lobo ${id(25)}.md`]: "Rápido",
      }),
    ),
    SHEET,
  ).plan;

  it("la página es la carpeta: sus subpáginas cuelgan directo de la carpeta de la mudanza", () => {
    expect(flat.pages.some((p) => p.kind === "folder")).toBe(false);
    for (const title of ["Bestiario", "Zombie", "Lobo"]) {
      const page = flat.pages.find((p) => p.title === title)!;
      expect(page).toBeDefined();
    }
    const bestiario = flat.pages.find((p) => p.title === "Bestiario")!;
    expect(bestiario.parentKey).toBeNull();
    for (const title of ["Zombie", "Lobo"]) {
      expect(flat.pages.find((p) => p.title === title)!.parentKey).toBe(bestiario.key);
    }
  });
});
