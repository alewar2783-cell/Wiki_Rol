import { strToU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { parseAiResponse } from "@/lib/sheets/import/validate";
import { pickSheetImages, type SubpageImage } from "@/lib/sheets/sheet-images";
import { buildPlan } from "./plan";
import { buildNotionSheetPlan } from "./sheet";
import type { Entry } from "./types";

// Una descarga INVENTADA hecha sin «Crear carpetas para las subpáginas»: todos los archivos sueltos en la
// misma carpeta. Quién está dentro de quién solo lo dicen los enlaces y las listas (.csv). Además trae las
// formas de una ficha real que se leían mal: valor base y actual, recuadros sueltos, etiquetas subrayadas.
const id = (n: number) => n.toString(16).padStart(32, "0");
const link = (title: string, file: string) => `[${title}](${encodeURIComponent(file)})`;
const box = (text: string) =>
  `<aside>\n<img src="https://app.notion.com/icons/x_gray.svg" alt="x" width="40px" />\n\n${text}\n\n</aside>`;

const F = {
  hero: `Kira - Mundo ${id(1)}.md`,
  info: `Información ${id(2)}.csv`,
  more: `Información ${id(3)}.csv`,
  stats: `Estadísticas ${id(4)}.md`,
  personal: `Información Personal ${id(5)}.md`,
  skills: `Habilidades y Rasgos ${id(6)}.md`,
  magic: `Magia ${id(7)}.md`,
  inventory: `Inventario ${id(8)}.md`,
  items: `Inventario ${id(9)}.csv`,
  view: `Sin título ${id(10)}.csv`,
  people: `Personajes ${id(11)}.md`,
  peopleList: `Personajes ${id(12)}.csv`,
  ruka: `Ruka ${id(13)}.md`,
  dawnNpc: `Alba ${id(14)}.md`,
  dawnItem: `Alba ${id(15)}.md`,
  shield: `Escudo viejo ${id(16)}.md`,
  template: `Nuevo Objeto ${id(17)}.md`,
  blank: ` ${id(18)}.md`,
};

const files: Record<string, string> = {
  [F.hero]: [
    "# Kira - Mundo",
    "",
    "![Retrato](foto_(1).jpeg)",
    "",
    "<u>**NOMBRE:</u>** Kira | ",
    "",
    "<u>**RAZA:</u>** Elfa | ",
    "",
    "<u>**NIVEL:**</u> 3 | ",
    "",
    "<u>**TITULO:**</u> “La Primera” | ",
    "",
    link("Información", F.info),
    "",
    "![paisaje.jpg](paisaje.jpg)",
    "",
    link("Información", F.more),
    "",
    "> Efectos de estado actuales",
    "> ",
    "",
    box("**-**Cansancio: 2. "),
    "",
    box("**-**Le teme al fuego hasta el día 8."),
    "",
    "> Vida actual",
    "> ",
    "",
    box("**41/88**"),
    "",
    "> **Estadísticas**",
    "> ",
    "",
    box(" **D6**"),
    "",
    "> Mana actual",
    "> ",
    "",
    box("**12/30**"),
    "",
  ].join("\n"),
  [F.info]:
    "\uFEFFName\nInventario\nEstadísticas\nHabilidades y Rasgos\nInformación Personal\nMagia\n",
  [F.more]: "\uFEFFName\nPersonajes\n",
  [F.stats]: [
    "# Estadísticas",
    "",
    "| **VIDA MAX** | 60 (Base) | 88 |",
    "| --- | --- | --- |",
    "| **MANÁ MAX** | 20 (Base) | 30 |",
    "",
    "| **Velocidad** | D20 (Base) | D12 |",
    "| --- | --- | --- |",
    "| **Fuerza** | D8 (Base) | D10 |",
    "",
    "| **Suerte** | 30 | 25 |",
    "| --- | --- | --- |",
    "| **Talento** | 60 | 70 |",
    "",
    "| **Manejo de Lanza** | -30 (Nefasto) |",
    "| --- | --- |",
    "| **Manejo de Arco** | +28 (Bueno) |",
    "",
  ].join("\n"),
  [F.personal]: [
    "# Información Personal",
    "",
    "**Edad:** 20",
    "",
    "**Aspecto Físico:** ",
    "",
    "![cuerpo](foto_(2).jpeg)",
    "",
    "> Alta y de pelo corto.",
    "> ",
    "",
    "---",
    "",
    "## Personalidad:",
    "",
    "- Curiosa.",
    "",
    "---",
    "",
  ].join("\n"),
  [F.skills]: [
    "# Habilidades y Rasgos",
    "",
    "# Habilidades Principales",
    "",
    "## Salto alto",
    "",
    "**Efecto:** Salta **3** metros.",
    "",
    "**Costo:** Ninguno.",
    "",
    "---",
    "",
    box(`Más habilidades en ${link("Inventario", F.inventory)} `),
    "",
  ].join("\n"),
  [F.magic]: [
    "# Magia",
    "",
    "# Hechizos aprendidos",
    "",
    "## Chispa (Nv.1)",
    "",
    "**Efecto:** Enciende una vela.",
    "",
    "**Costo:** 1.",
    "",
  ].join("\n"),
  [F.inventory]: [
    "# Inventario",
    "",
    "> Oro",
    "> ",
    "",
    box("7"),
    "",
    "> Plata",
    "> ",
    "",
    box(""),
    "",
    link("Sin título", F.view),
    "",
    link("Habilidades y Rasgos", F.skills),
    "",
    link("Inventario", F.items),
    "",
  ].join("\n"),
  [F.items]:
    "\uFEFFObjeto,Cantidad,Descripción,Equipado,Usos\nEscudo viejo,1,Cruje,Yes,30/50\nAlba,1,,Yes,\nGema,2,,No,180/180\n",
  [F.view]: "\uFEFFObjeto\nAlba\nEscudo viejo\n",
  [F.people]: `# Personajes\n\n${link("Personajes", F.peopleList)}`,
  [F.peopleList]: "\uFEFFNombre\nRuka\nAlba\n???\n",
  [F.ruka]: "# Ruka\n\n**Nombre:** Ruka.\n\n![Ruka (3)](foto_(3).jpeg)\n",
  [F.dawnNpc]: "# Alba\n\n**Nombre:** Alba.\n\nUna guardiana.\n",
  [F.dawnItem]: "# Alba\n\nCantidad: 1\nEquipado: Yes\n",
  [F.shield]: "# Escudo viejo\n\nCantidad: 1\nEquipado: Yes\nUsos: 30/50\n",
  [F.template]: "# Nuevo Objeto\n\nCantidad: 1\nEquipado: No\n\n# Nombre del objeto\n",
  [F.blank]: "# ???\n\n**Nombre:** \n",
};
const PHOTOS = ["foto_(1).jpeg", "foto_(2).jpeg", "foto_(3).jpeg", "paisaje.jpg"];
const toEntries = (source: Record<string, string>, prefix = ""): Entry[] => [
  ...Object.entries(source).map(([path, text]) => ({ path: prefix + path, data: strToU8(text) })),
  ...PHOTOS.map((path) => ({ path: prefix + path, data: new Uint8Array([1, 2, 3]) })),
];
const SHEET = "11111111-1111-4111-8111-111111111111";

describe("una descarga sin carpetas recupera el orden que tenía en Notion", () => {
  const plan = buildPlan(toEntries(files));
  const parentOf = (key: string) => plan.pages.find((p) => p.key === key)?.parentKey;

  it("las secciones cuelgan del personaje y las otras personas, de «Personajes»", () => {
    expect(parentOf(F.hero)).toBeNull();
    for (const key of [F.stats, F.personal, F.skills, F.magic, F.inventory, F.people])
      expect(parentOf(key)).toBe(F.hero);
    for (const key of [F.ruka, F.dawnNpc, F.blank]) expect(parentOf(key)).toBe(F.people);
  });

  it("dos páginas con el mismo título van cada una a su lista", () => {
    expect(parentOf(F.items)).toBe(F.inventory);
    expect(parentOf(F.dawnItem)).toBe(F.items);
    expect(parentOf(F.shield)).toBe(F.items);
    expect(parentOf(F.dawnNpc)).toBe(F.people);
  });

  it("la plantilla suelta de una tabla se reconoce y no se trae", () => {
    expect(plan.pages.some((p) => p.key === F.template)).toBe(false);
    expect(plan.review).toContainEqual({ kind: "plantilla", detail: "Nuevo Objeto" });
  });

  it("no se pierde ni se repite ninguna otra página, y no hay vueltas", () => {
    const pages = Object.keys(files).filter((f) => f.endsWith(".md") && f !== F.template);
    const keys = plan.pages.map((p) => p.key).filter((k) => k.endsWith(".md"));
    expect([...keys].sort()).toEqual([...pages].map((p) => p.replace(/^\/+/, "")).sort());
    const seen = new Set<string>();
    for (const page of plan.pages) {
      if (page.parentKey !== null) expect(seen.has(page.parentKey)).toBe(true);
      seen.add(page.key);
    }
  });

  it("vale igual si todo vino dentro de una carpeta, y no depende del orden de los archivos", () => {
    const shape = (entries: Entry[], prefix = "") =>
      buildPlan(entries)
        .pages.filter((p) => p.kind === "page")
        .map((p) => [p.key, p.parentKey].map((k) => k?.replace(prefix, "") ?? null));
    expect(shape([...toEntries(files)].reverse())).toEqual(shape(toEntries(files)));
    const inside = buildPlan(toEntries(files, "Descarga/"));
    expect(inside.pages.find((p) => p.key === `Descarga/${F.ruka}`)!.parentKey).toBe(
      `Descarga/${F.people}`,
    );
  });

  it("páginas que se enlazan en círculo quedan sueltas, no se pierden", () => {
    const a = `Uno ${id(31)}.md`;
    const b = `Dos ${id(32)}.md`;
    const c = `Tres ${id(33)}.md`;
    const loop = buildPlan(
      toEntries({ [a]: link("Dos", b), [b]: link("Uno", a), [c]: "Texto suelto" }),
    );
    expect(loop.pages.map((p) => [p.title, p.parentKey])).toEqual([
      ["Dos", null],
      ["Tres", null],
      ["Uno", null],
    ]);
  });

  it("las fotos con paréntesis en el nombre son fotos, no un renglón de texto", () => {
    expect(plan.assets.map((a) => a.path).sort()).toEqual([...PHOTOS].sort());
    const ruka = plan.pages.find((p) => p.key === F.ruka)!;
    expect(ruka.blocks.at(-1)).toMatchObject({ type: "image", assetPath: "foto_(3).jpeg" });
    expect(JSON.stringify(plan.pages.map((p) => p.blocks))).not.toContain("jpeg)");
  });

  it("las tarjetas de la ficha no muestran fotos de otras personas", () => {
    const { pages } = buildNotionSheetPlan(plan, SHEET).plan;
    const pathOf = (key: string | null): string[] => {
      const page = pages.find((p) => p.key === key);
      return page ? [...pathOf(page.parentKey), page.title] : ["Original de Notion"];
    };
    const images = pages.flatMap((page) =>
      page.blocks.flatMap((b): SubpageImage[] =>
        b.assetPath
          ? [
              {
                assetId: b.assetPath,
                caption: "",
                path: pathOf(page.key),
                heading: "",
                width: 300,
                height: 400,
              },
            ]
          : [],
      ),
    );
    const pick = pickSheetImages(images, null);
    expect(images.map((i) => i.assetId)).toContain("foto_(3).jpeg");
    expect([pick.portraitId, pick.coverId, ...Object.values(pick.sections)]).not.toContain(
      "foto_(3).jpeg",
    );
    expect(pick.portraitId).toBe("foto_(1).jpeg");
  });
});

describe("los datos de la ficha en las formas que usa Notion", () => {
  const sheet = buildNotionSheetPlan(buildPlan(toEntries(files)), SHEET);
  const ficha = sheet.ficha as {
    valores: Record<string, unknown>;
    nuevos: { nombre: string; valor: unknown }[];
    notas: { texto: string }[];
  };

  it("con valor base y actual, usa el actual", () => {
    expect(ficha.valores).toMatchObject({
      velocidad: { notation: "1d12" },
      fuerza: { notation: "1d10" },
      suerte: { number: 25 },
      talento: { number: 70 },
    });
  });

  it("los recuadros de vida, maná y estados llegan a la ficha", () => {
    expect(ficha.valores).toMatchObject({
      vida: { current: 41, max: 88 },
      mana: { current: 12, max: 30 },
      cansancio: { number: 2 },
      oro: { number: 7 },
    });
    expect(ficha.valores).not.toHaveProperty("plata");
    expect(sheet.reminders).toContain("Le teme al fuego hasta el día 8.");
  });

  it("las etiquetas subrayadas de la portada se leen, sin las comillas del título", () => {
    expect(ficha.valores).toMatchObject({
      raza: { text: "Elfa" },
      nivel: { number: 3 },
      titulo: { text: "La Primera" },
    });
  });

  it("«Información Personal» es la información básica, sin la foto ni las rayas", () => {
    expect(ficha.valores).toMatchObject({
      apariencia: { text: "Alta y de pelo corto." },
      personalidad: { text: "- Curiosa." },
    });
    expect(ficha.nuevos).toContainEqual(expect.objectContaining({ nombre: "Edad" }));
  });

  it("los manejos que el molde no tiene entran como campo nuevo, no se pierden en una nota", () => {
    expect(ficha.nuevos).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ nombre: "Manejo de Lanza", valor: { number: -30 } }),
        expect.objectContaining({ nombre: "Manejo de Arco", valor: { number: 28 } }),
      ]),
    );
    expect(sheet.reminders).toContain("Manejo de Lanza: -30 (Nefasto)");
  });

  it("las habilidades incluyen las de «Magia», como texto limpio", () => {
    expect(sheet.abilities).toEqual([
      {
        name: "Salto alto",
        category: "Habilidades Principales",
        description: "Efecto: Salta 3 metros.\n\nCosto: Ninguno.",
      },
      {
        name: "Chispa (Nv.1)",
        category: "Hechizos aprendidos",
        description: "Efecto: Enciende una vela.\n\nCosto: 1.",
      },
    ]);
  });

  it("los usos «30/50» son los que quedan", () => {
    expect(sheet.items.map((i) => [i.name, i.uses])).toEqual([
      ["Escudo viejo", 30],
      ["Alba", null],
      ["Gema", 180],
    ]);
  });

  it("el archivo lo acepta la pantalla de siempre", () => {
    const parsed = parseAiResponse(JSON.stringify(sheet.ficha), { sheetId: SHEET, targets: [] });
    expect(parsed.ok).toBe(true);
  });
});

describe("lo que ya se leía bien sigue igual", () => {
  const read = (stats: string, extra: Record<string, string> = {}) =>
    buildNotionSheetPlan(
      buildPlan(toEntries({ [`Estadísticas ${id(41)}.md`]: stats, ...extra })),
      SHEET,
    );
  const values = (stats: string) =>
    (read(stats).ficha as { valores: Record<string, unknown> }).valores;

  it("con encabezado manda la columna que dice «Actual»; una columna aparte no pisa el valor", () => {
    const row = (head: string, cells: string) =>
      `| Dato | ${head} |\n| --- | --- | --- |\n| Suerte | ${cells} |\n| Karma | 1 | 2 |`;
    expect(values(row("Base | Actual", "30 | 25")).suerte).toEqual({ number: 25 });
    expect(values(row("Actual | Base", "25 | 30")).suerte).toEqual({ number: 25 });
    expect(values(row("Valor | Bono", "30 | +1")).suerte).toEqual({ number: 30 });
  });

  it("una aclaración en la tercera columna no reemplaza al número", () => {
    const text = "| Suerte | 30 | 2 usos por día |\n| --- | --- | --- |\n| Karma | 5 | bajo |";
    expect(values(text)).toMatchObject({ suerte: { number: 30 }, karma: { number: 5 } });
  });

  it("una página «Magia» que solo cuenta historia no se vuelve habilidades", () => {
    const lore = "# Magia\n\n## Origen\n\nNació de una estrella.\n";
    expect(read("| Suerte | 30 |", { [`Magia ${id(42)}.md`]: lore }).abilities).toEqual([]);
  });
});
