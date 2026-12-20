import { zipSync, strToU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { parseCsv } from "./csv";
import { parseName, resolveRelative } from "./names";
import { prepareMove } from "./batches";
import { describeReview, formatBytes } from "./describe";
import { isNotionExport, isZipFile, looksBinary, looksLikeZip } from "./detect";
import { buildPlan } from "./plan";
import { ExportTooBigError, readZip } from "./read";
import type { Entry } from "./types";

// Una exportación INVENTADA con la misma forma que la de Notion (nada de contenido real).
const ID_A = "a".repeat(32);
const ID_B = "b".repeat(32);
const ID_C = "c".repeat(32);
const ID_D = "d".repeat(32);
const PNG = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);

function fake(): Entry[] {
  const files: Record<string, string | Uint8Array> = {
    [`Mi Héroe ${ID_A}.md`]: [
      "# Mi Héroe",
      "",
      "Un **valiente** con *prisa* y `código`.",
      `Ver [su espada](Mi%20H%C3%A9roe%20${ID_A}/La%20Espada%20${ID_B}.md) y [la nada](Fantasma%20${"9".repeat(32)}.md).`,
      "[Un sitio](https://example.com/x)",
      "",
      "## Equipo",
      "",
      "- Casco",
      "    - Visera",
      "        - Remache",
      "- [x] Capa",
      "- [ ] Botas",
      "1. Uno",
      "",
      "> Cita larga",
      "> segunda línea",
      "",
      "---",
      "",
      "<aside>",
      "Aviso importante con [su espada](Mi%20H%C3%A9roe%20" +
        ID_A +
        "/La%20Espada%20" +
        ID_B +
        ".md)",
      "- dentro del aviso",
      "</aside>",
      "",
      "<details>",
      "<summary>Más datos</summary>",
      "",
      "Texto escondido",
      "",
      "</details>",
      "",
      "![retrato](Mi%20H%C3%A9roe%20" + ID_A + "/retrato.png)",
      '<img src="Mi%20H%C3%A9roe%20' + ID_A + '/falta.png" />',
      "![](https://example.com/foto.png)",
      "",
      "| Col | Otra |",
      "| --- | --- |",
      "| a | b |",
      "",
      "```js",
      "const x = 1;",
      "```",
      "",
      `[el pdf](Mi%20H%C3%A9roe%20${ID_A}/manual.pdf)`,
    ].join("\n"),
    [`Mi Héroe ${ID_A}/La Espada ${ID_B}.md`]: "# La Espada\n\nFilosa.\n",
    [`Mi Héroe ${ID_A}/retrato.png`]: PNG,
    [`Mi Héroe ${ID_A}/manual.pdf`]: "%PDF",
    [`Mi Héroe ${ID_A}/sin_usar.png`]: PNG,
    // Una carpeta sin página propia
    [`Archivo ${ID_C}/Nota suelta ${ID_D}.md`]: "# Nota suelta\n\nHola\n",
    // Una base de datos con su carpeta de filas y la vista «_all» repetida
    [`Objetos ${ID_C}.csv`]: '\uFEFFNombre,Cantidad\nEspada,1\n"Poción, roja","3\n(dos más)"\n',
    [`Objetos ${ID_C}_all.csv`]: '\uFEFFNombre,Cantidad\nEspada,1\n"Poción, roja","3\n(dos más)"\n',
    [`Objetos ${ID_C}/Espada ${"e".repeat(32)}.md`]:
      "# Espada\n\nTipo: Arma\nPeso: 3\n\nCuerpo suelto\n",
  };
  return Object.entries(files).map(([path, v]) => ({
    path,
    data: typeof v === "string" ? strToU8(v) : v,
  }));
}

describe("nombres", () => {
  it("separa título, id y extensión", () => {
    expect(parseName(`Mi Héroe ${ID_A}.md`)).toEqual({ title: "Mi Héroe", id: ID_A, ext: "md" });
    expect(parseName(`Cap. 1 ${ID_A}`)).toMatchObject({ title: "Cap. 1", id: ID_A, ext: "" });
    expect(parseName(`Tabla ${ID_A}_all.csv`)).toMatchObject({ title: "Tabla", id: ID_A });
    expect(parseName("sin id.md")).toMatchObject({ title: "sin id", id: null });
  });
  it("resuelve enlaces relativos", () => {
    expect(resolveRelative("A/B", "../C%20x.md")).toBe("A/C x.md");
    expect(resolveRelative("", "A/b.md")).toBe("A/b.md");
  });
});

describe("csv", () => {
  it("lee BOM, comillas y saltos de línea dentro de una celda", () => {
    const table = parseCsv('\uFEFFA,B\r\n"x, y","l1\nl2"\r\nz,"q""r"');
    expect(table.columns).toEqual(["A", "B"]);
    expect(table.rows).toEqual([
      ["x, y", "l1\nl2"],
      ["z", 'q"r'],
    ]);
  });
});

describe("buildPlan", () => {
  const plan = buildPlan(fake());
  const byTitle = (title: string) => plan.pages.find((p) => p.title === title)!;

  it("arma la jerarquía: subpágina bajo su página, carpeta sin página, filas bajo su base", () => {
    const hero = byTitle("Mi Héroe");
    expect(hero.parentKey).toBeNull();
    expect(byTitle("La Espada").parentKey).toBe(hero.key);
    const folder = byTitle("Archivo");
    expect(folder.kind).toBe("folder");
    expect(byTitle("Nota suelta").parentKey).toBe(folder.key);
    const db = plan.pages.find((p) => p.key.endsWith("c_all.csv"))!;
    expect(byTitle("Espada").parentKey).toBe(`Objetos ${ID_C}_all.csv`);
    expect(db.title).toBe("Objetos");
    // padres antes que hijos
    const index = (p: { key: string }) => plan.pages.findIndex((x) => x.key === p.key);
    for (const page of plan.pages) {
      if (page.parentKey) expect(index({ key: page.parentKey })).toBeLessThan(index(page));
    }
  });

  it("no repite el título como bloque y convierte el texto en línea", () => {
    const blocks = byTitle("Mi Héroe").blocks;
    expect(blocks.some((b) => b.type === "heading_1")).toBe(false);
    const first = blocks[0]!;
    const content = (first.content.rich as { content: { content: unknown[] }[] }).content[0]!
      .content as {
      text?: string;
      marks?: { type: string }[];
      type: string;
      attrs?: Record<string, unknown>;
    }[];
    expect(content.find((n) => n.text === "valiente")?.marks?.[0]?.type).toBe("bold");
    expect(content.find((n) => n.text === "prisa")?.marks?.[0]?.type).toBe("italic");
    expect(content.find((n) => n.text === "código")?.marks?.[0]?.type).toBe("code");
    const mention = content.find((n) => n.type === "mention");
    expect(mention?.attrs?.page_key).toBe(byTitle("La Espada").key);
    const link = content.find((n) => n.marks?.[0]?.type === "link");
    expect(link?.text).toBe("Un sitio");
  });

  it("anida listas por sangría y reconoce tareas, citas, avisos y desplegables", () => {
    const blocks = byTitle("Mi Héroe").blocks;
    const types = blocks.map((b) => b.type);
    expect(types).toContain("heading_2");
    const casco = blocks.find((b) => b.type === "bulleted_item")!;
    const visera = blocks.find((b) => b.parentTempId === casco.tempId)!;
    const remache = blocks.find((b) => b.parentTempId === visera.tempId);
    expect(remache).toBeTruthy();
    expect(blocks.filter((b) => b.type === "todo_item").map((b) => b.content.checked)).toEqual([
      true,
      false,
    ]);
    expect(types).toContain("numbered_item");
    expect(types).toContain("quote");
    expect(types).toContain("divider");
    const callout = blocks.find((b) => b.type === "callout")!;
    expect(
      blocks.some((b) => b.parentTempId === callout.tempId && b.type === "bulleted_item"),
    ).toBe(true);
    const toggle = blocks.find((b) => b.type === "toggle")!;
    expect(blocks.some((b) => b.parentTempId === toggle.tempId && b.type === "paragraph")).toBe(
      true,
    );
    expect(blocks.find((b) => b.type === "code" && b.content.language === "js")).toBeTruthy();
  });

  it("deja las imágenes como referencias y cuenta solo las usadas", () => {
    expect(plan.assets).toHaveLength(1);
    expect(plan.assets[0]).toMatchObject({ bytes: PNG.byteLength, mime: "image/png" });
    const image = byTitle("Mi Héroe").blocks.find((b) => b.type === "image")!;
    expect(image.assetPath).toBe(plan.assets[0]!.path);
  });

  it("todo lo que no entra queda en «Para revisar», nada en silencio", () => {
    const kinds = plan.review.map((r) => r.kind);
    expect(kinds).toEqual(
      expect.arrayContaining([
        "enlace_sin_destino",
        "enlace_a_archivo",
        "imagen_faltante",
        "imagen_externa",
        "base_de_datos",
        "csv_repetido",
        "archivo_ignorado",
      ]),
    );
    // los textos de las páginas no viajan en el aviso, solo un dato corto
    expect(JSON.stringify(plan.review)).not.toContain("Filosa");
  });

  it("la cuenta cierra: archivos = páginas + tablas + imágenes usadas + ignorados", () => {
    const { files, pages, tables, assets, ignored } = plan.stats;
    expect(files).toBe(pages + tables + assets + ignored);
    expect(ignored).toBe(2); // el pdf y la imagen sin usar
  });

  it("la tabla de la base entra como tabla de verdad, de la versión completa, una sola vez", () => {
    expect(plan.pages.filter((p) => p.title === "Objetos")).toHaveLength(1);
    const db = plan.pages.find((p) => p.key === `Objetos ${ID_C}_all.csv`)!;
    const rows = db.blocks[0]!.content.rows as string[][];
    expect(db.blocks[0]!.type).toBe("table");
    expect(rows[0]).toEqual(["Nombre", "Cantidad"]);
    expect(rows[2]![0]).toBe("Poción, roja");
    expect(plan.tables.find((t) => t.path === db.key)?.rows).toHaveLength(2);
  });

  it("una tabla de Markdown pasa a tabla del editor, sin las marcas de negrita", () => {
    const hero = plan.pages.find((p) => p.title === "Mi Héroe")!;
    const table = hero.blocks.find((b) => b.type === "table")!;
    expect(table.content.rows).toEqual([
      ["Col", "Otra"],
      ["a", "b"],
    ]);
    expect(hero.blocks.some((b) => b.type === "code" && b.content.language === "markdown")).toBe(
      false,
    );
  });

  it("lee las propiedades de una fila de base de datos", () => {
    expect(byTitle("Espada").properties).toEqual([
      { key: "Tipo", value: "Arma" },
      { key: "Peso", value: "3" },
    ]);
  });

  it("es determinista y no depende del orden de los archivos", () => {
    const shuffled = buildPlan([...fake()].reverse());
    expect(shuffled.pages.map((p) => p.key)).toEqual(plan.pages.map((p) => p.key));
  });
});

describe("readZip", () => {
  it("lee un zip, abre uno anidado y salta lo de Mac", () => {
    const inner = zipSync({ [`A ${ID_A}.md`]: strToU8("# A\n") });
    const zip = zipSync({
      "Export-1.zip": inner,
      "__MACOSX/._x": strToU8("x"),
      [`B ${ID_B}.md`]: strToU8("# B\n"),
    });
    const entries = readZip(zip);
    expect(entries.map((e) => e.path).sort()).toEqual([`A ${ID_A}.md`, `B ${ID_B}.md`]);
  });
  it("avisa antes de leer si pasa el tope", () => {
    expect(() => readZip(new Uint8Array(101 * 1024 * 1024))).toThrow(ExportTooBigError);
  });
});

describe("prepareMove", () => {
  const plan = buildPlan(fake());
  let counter = 0;
  const newId = () => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`;
  const assets = new Map(plan.assets.map((a) => [a.path, "99999999-0000-4000-8000-000000000001"]));
  const move = prepareMove(plan, assets, "Mudanza", newId);

  it("primero las páginas sin bloques y después los bloques", () => {
    const first = move.batches[0]!;
    expect(first.title).toBe("Mudanza");
    expect(first.planned).toHaveLength(plan.pages.length);
    expect(first.pages.every((p) => p.blocks === undefined)).toBe(true);
    const later = move.batches.slice(1);
    expect(later.length).toBeGreaterThan(0);
    expect(later.every((b) => b.pages.every((p) => p.title === undefined))).toBe(true);
    expect(move.batches.map((b) => b.seq)).toEqual(move.batches.map((_, i) => i));
  });

  it("las menciones apuntan a ids reales y las fotos a su archivo ya subido", () => {
    const json = JSON.stringify(move.batches);
    expect(json).not.toContain("page_key");
    expect(json).toContain('"asset_id":"99999999-0000-4000-8000-000000000001"');
    const heroId = move.pageIds.get(`Mi Héroe ${ID_A}.md`)!;
    expect(json).toContain(
      `"page_id":"${move.pageIds.get(`Mi Héroe ${ID_A}/La Espada ${ID_B}.md`)}"`,
    );
    expect(heroId).toBeTruthy();
  });

  it("respeta los topes por pedazo y deja padres antes que hijos entre bloques", () => {
    for (const batch of move.batches) {
      expect(batch.pages.length).toBeLessThanOrEqual(30);
      expect(batch.pages.reduce((n, p) => n + (p.blocks?.length ?? 0), 0)).toBeLessThanOrEqual(400);
      for (const page of batch.pages) {
        const seen = new Set<string>();
        for (const block of page.blocks ?? []) {
          if (block.parent_id) expect(seen.has(block.parent_id)).toBe(true);
          seen.add(block.id);
        }
      }
    }
  });

  it("una foto que no se pudo subir pasa a texto y se avisa", () => {
    const sin = prepareMove(plan, new Map(), "Mudanza", newId);
    expect(sin.review.some((r) => r.kind === "imagen_faltante")).toBe(true);
    expect(JSON.stringify(sin.batches)).toContain("imagen no traída");
  });

  it("parte una página de más de 400 bloques en varios pedazos", () => {
    const blocks = Array.from({ length: 450 }, (_, i) => ({
      tempId: i,
      parentTempId: null,
      type: "paragraph",
      content: { rich: { type: "doc", content: [{ type: "paragraph" }] } },
    }));
    const big = {
      ...plan,
      pages: [{ ...plan.pages[0]!, kind: "page" as const, parentKey: null, blocks }],
    };
    const prepared = prepareMove(big, new Map(), "Mudanza", newId);
    expect(prepared.batches.slice(1).map((b) => b.pages[0]!.blocks!.length)).toEqual([400, 50]);
  });
});

describe("detect", () => {
  it("reconoce la exportación de Notion y un zip", () => {
    expect(isNotionExport(fake())).toBe(true);
    expect(isNotionExport([{ path: "ficha.json", data: new Uint8Array() }])).toBe(false);
    expect(looksLikeZip(new Uint8Array([0x50, 0x4b, 3, 4, 0]))).toBe(true);
    expect(looksLikeZip(strToU8('{"formato"'))).toBe(false);
  });
});

describe("un zip nunca es texto", () => {
  it("se reconoce por nombre, tipo o bytes", () => {
    const head = new Uint8Array([1, 2, 3, 4]);
    expect(isZipFile({ name: "Export-Part-1.zip", type: "" }, head)).toBe(true);
    expect(isZipFile({ name: "x", type: "application/x-zip-compressed" }, head)).toBe(true);
    expect(isZipFile({ name: "x", type: "" }, new Uint8Array([0x50, 0x4b, 3, 4]))).toBe(true);
    expect(isZipFile({ name: "ficha.json", type: "application/json" }, head)).toBe(false);
    expect(looksBinary("PK\u0003\u0004abc")).toBe(true);
    expect(looksBinary('{"formato": "x"}')).toBe(false);
  });
  it("abre un zip dentro de otro zip dentro de otro", () => {
    const deep = zipSync({ [`Hondo ${ID_A}.md`]: strToU8("# Hondo\n") });
    const mid = zipSync({ "Parte-2.zip": deep });
    const entries = readZip(zipSync({ "Parte-1.zip": mid }));
    expect(entries.map((e) => e.path)).toEqual([`Hondo ${ID_A}.md`]);
  });
});

describe("describeReview", () => {
  it("dice en palabras comunes qué pasó, sin jerga", () => {
    const lines = describeReview(buildPlan(fake()).review);
    const text = lines.map((l) => l.text).join(" ");
    expect(text).toMatch(/enlace/);
    expect(text).not.toMatch(/csv|json|markdown|tanda|ref\b/i);
    expect(lines.every((l) => l.text.length > 0)).toBe(true);
    expect(formatBytes(12.4 * 1024 * 1024)).toBe("12,4 MB");
  });
});
