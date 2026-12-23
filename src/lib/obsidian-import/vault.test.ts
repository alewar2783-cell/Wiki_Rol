import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { prepareMove } from "@/lib/notion-import/batches";
import { isNotionExport } from "@/lib/notion-import/detect";
import type { Entry } from "@/lib/notion-import/types";
import { parseAiResponse } from "@/lib/sheets/import/validate";
import { leerYaml } from "./boveda.mjs";
import { buildObsidianPlan, isObsidianVault } from "./vault";

// La bóveda inventada del script (no tiene nada real). Se arma como la web: una lista de archivos.
const VAULT = path.resolve(__dirname, "../../../scripts/mudanza-obsidian/pruebas/boveda-falsa");
const encoder = new TextEncoder();

function readDir(dir: string, prefix = ""): Entry[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const abs = path.join(dir, e.name);
    const rel = prefix ? `${prefix}/${e.name}` : e.name;
    return e.isDirectory()
      ? readDir(abs, rel)
      : [{ path: rel, data: new Uint8Array(fs.readFileSync(abs)) }];
  });
}
const fake = () => readDir(VAULT);
const text = (path: string, body: string): Entry => ({ path, data: encoder.encode(body) });

describe("reconocer una bóveda de Obsidian", () => {
  it("por sus [[enlaces]] y su encabezado, sin la carpeta .obsidian", () => {
    expect(isObsidianVault(fake())).toBe(true);
    expect(isNotionExport(fake())).toBe(false);
  });
  it("por la carpeta .obsidian", () => {
    expect(isObsidianVault([text(".obsidian/app.json", "{}"), text("a.md", "hola")])).toBe(true);
  });
  it("notas sueltas sin enlaces ni encabezado no son una bóveda", () => {
    expect(isObsidianVault([text("a.md", "hola"), text("b.md", "# Título\nTexto")])).toBe(false);
  });
});

describe("armar el plan de la web", () => {
  const entries = fake();
  const built = buildObsidianPlan(entries, { sheetId: "11111111-1111-4111-8111-111111111111" });

  it("conserva la jerarquía y no pierde la nota del personaje", () => {
    const titles = built.plan.pages.map((p) => p.title);
    expect(titles).toContain("Villa Inventada");
    expect(titles).toContain("Ixia - Prueba"); // la nota principal también queda como página
    const keys = new Set(built.plan.pages.map((p) => p.key));
    expect(keys.size).toBe(built.plan.pages.length);
    for (const page of built.plan.pages)
      if (page.parentKey) expect(keys.has(page.parentKey)).toBe(true);
  });

  it("las menciones apuntan a páginas que existen y los objetos no son páginas", () => {
    const keys = new Set(built.plan.pages.map((p) => p.key));
    const json = JSON.stringify(built.plan.pages.map((p) => p.blocks));
    for (const m of json.matchAll(/"page_key":"([^"]+)"/g)) expect(keys.has(m[1]!)).toBe(true);
    expect(json).not.toContain('"page_id"');
    expect(built.items.map((i) => i.name).sort()).toEqual([
      "Anillo de chispas",
      "Frasco de prueba",
    ]);
    const anillo = built.items.find((i) => i.name === "Anillo de chispas")!;
    expect(anillo.quantity).toBeGreaterThan(0);
  });

  it("cada cosa que no entra deja una línea para revisar", () => {
    const kinds = new Set(built.plan.review.map((r) => r.kind));
    expect(kinds.has("base_de_datos")).toBe(true);
  });

  it("el lienzo se arma como tablero: tarjetas con la clave de su página y conexiones válidas", () => {
    expect(built.boards.map((b) => b.name)).toEqual(["Ixia Hub"]);
    const board = built.boards[0]!;
    const keys = new Set(built.plan.pages.map((p) => p.key));
    const ids = new Set(board.nodes.map((n) => n.id));
    for (const n of board.nodes) if (n.pageKey) expect(keys.has(n.pageKey)).toBe(true);
    for (const e of board.edges) {
      expect(ids.has(e.from)).toBe(true);
      expect(ids.has(e.to)).toBe(true);
    }
  });

  it("las tablas y el código entran como bloques reales", () => {
    const types = new Set(built.plan.pages.flatMap((p) => p.blocks.map((b) => b.type)));
    expect(types.has("table")).toBe(true);
    for (const p of built.plan.pages)
      for (const b of p.blocks)
        if (b.type === "table") {
          const rows = (b.content as { rows: string[][] }).rows;
          expect(rows.length).toBeGreaterThan(0);
          expect(new Set(rows.map((r) => r.length)).size).toBe(1);
        }
  });

  it("la ficha sale en el formato público y la pantalla de siempre la acepta", () => {
    expect(built.ficha).not.toBeNull();
    const ficha = built.ficha as { valores: Record<string, unknown>; nuevos: { ref?: string }[] };
    expect(JSON.stringify(ficha)).not.toContain("modulo");
    expect(ficha.nuevos.every((n) => n.ref?.startsWith("obsidian_"))).toBe(true);
    const parsed = parseAiResponse(JSON.stringify(ficha), {
      sheetId: "11111111-1111-4111-8111-111111111111",
      targets: [],
    });
    expect(parsed.ok).toBe(true);
  });

  it("se puede preparar para guardar por partes, con las menciones ya resueltas", () => {
    const move = prepareMove(built.plan, new Map(), "Mudanza", () => crypto.randomUUID());
    expect(move.batches.length).toBeGreaterThan(0);
    const all = JSON.stringify(move.batches);
    expect(all).not.toContain("page_key");
  });
});

describe("fotos y tareas", () => {
  const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0]);
  const entries: Entry[] = [
    text(".obsidian/app.json", "{}"),
    text(
      "Mapa.md",
      "---\naliases: [Mundo]\n---\nMira ![[plano.png]] y ![Otra](img/otra.png).\n\n- [x] hecho\n- [ ] falta\n\n> [!warning] Ojo\n> Cuidado con [[Torre]].",
    ),
    text("Torre.md", "---\nx: 1\n---\nLa torre. ![[no-esta.png]]"),
    { path: "plano.png", data: png },
    { path: "img/otra.png", data: png },
    { path: "sobra.png", data: png },
  ];
  const built = buildObsidianPlan(entries);

  it("las fotos de la carpeta salen como bloques de imagen y quedan listadas", () => {
    const paths = built.plan.assets.map((a) => a.path).sort();
    expect(paths).toEqual(["img/otra.png", "plano.png"]);
    const mapa = built.plan.pages.find((p) => p.title === "Mapa")!;
    expect(mapa.blocks.filter((b) => b.type === "image").map((b) => b.assetPath)).toEqual([
      "plano.png",
      "img/otra.png",
    ]);
    expect(built.plan.assets[0]!.bytes).toBe(png.byteLength);
  });

  it("lo que no se usa o no está se avisa", () => {
    const kinds = built.plan.review.map((r) => r.kind);
    expect(kinds).toContain("archivo_ignorado"); // sobra.png
    expect(kinds).toContain("imagen_faltante"); // no-esta.png
    expect(kinds).toContain("alias_perdido");
  });

  it("conserva tareas y avisos", () => {
    const mapa = built.plan.pages.find((p) => p.title === "Mapa")!;
    expect(mapa.blocks.filter((b) => b.type === "todo_item").map((b) => b.content.checked)).toEqual(
      [true, false],
    );
    expect(mapa.blocks.some((b) => b.type === "callout")).toBe(true);
  });
});

describe("imágenes que están en otra carpeta y el árbol ordenado", () => {
  // 1×1 px: solo importa que sean bytes de una imagen
  const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const base = (): Entry[] => [
    text(".obsidian/app.json", "{}"),
    text(
      "Rol/Heroe/Heroe.md",
      "---\ntipo: p\n---\nVa con ![[Retrato.png]] y ![[Otra.jpg]]. Ver [[Torre]].",
    ),
    text("Rol/Heroe/Torre.md", "---\ntipo: l\n---\nUna torre."),
    text("Rol/Solo/Unica.md", "---\ntipo: l\n---\nSola en su carpeta. Ver [[Torre]]."),
    text("Rol/Otra/Dos.md", "---\ntipo: l\n---\nUno."),
    text("Rol/Otra/Tres.md", "---\ntipo: l\n---\nDos."),
    { path: "Recursos/Retrato.png", data: png },
    { path: "Recursos/Otra.jpg", data: png },
    { path: "Recursos/Sobra.png", data: png },
  ];

  it("avisa qué imágenes faltan, y con la carpeta de adjuntos las encuentra y trae solo las usadas", () => {
    const entries = base().filter((e) => !e.path.startsWith("Recursos/"));
    const sin = buildObsidianPlan(entries);
    expect(sin.missingImages.sort()).toEqual(["Otra.jpg", "Retrato.png"]);
    expect(sin.plan.assets).toHaveLength(0);

    const adjuntos = base().filter((e) => e.path.startsWith("Recursos/"));
    const con = buildObsidianPlan(entries, { attachments: adjuntos });
    expect(con.missingImages).toEqual([]);
    expect(con.plan.assets.map((a) => a.path).sort()).toEqual([
      "adjuntos/Otra.jpg",
      "adjuntos/Retrato.png",
    ]);
    expect(con.bytes.get("adjuntos/Retrato.png")).toBe(adjuntos[0]!.data);
    // Para sumarlas a una importación ya hecha: la página y sus imágenes de afuera
    expect(con.imagePatches).toHaveLength(1);
    expect(con.imagePatches[0]).toMatchObject({ title: "Heroe", total: 2 });
    expect(con.imagePatches[0]!.blocks).toHaveLength(2);
  });

  it("con la bóveda entera elige la subcarpeta y busca las imágenes en el resto", () => {
    const all = buildObsidianPlan(base());
    expect(all.folders).toEqual(["Rol"]);
    expect(
      buildObsidianPlan(base().filter((e) => !e.path.startsWith(".obsidian"))).folders,
    ).toEqual([]);
    const only = buildObsidianPlan(base(), { only: "Rol/Heroe" });
    expect(only.plan.pages.map((p) => p.title).sort()).toEqual(["Heroe", "Torre"]);
    expect(only.missingImages).toEqual([]);
    expect(only.plan.assets.map((a) => a.path).sort()).toEqual([
      "Recursos/Otra.jpg",
      "Recursos/Retrato.png",
    ]);
  });

  it("no crea carpetas que solo guardan una página ni repite la raíz", () => {
    const plan = buildObsidianPlan(base()).plan;
    const unica = plan.pages.find((p) => p.title === "Unica")!;
    expect(unica.parentKey).toBeNull();
    expect(plan.pages.some((p) => p.kind === "folder" && p.title === "Solo")).toBe(false);
    const otra = plan.pages.find((p) => p.title === "Otra" && p.kind === "folder");
    expect(otra).toBeDefined();
    expect(plan.pages.filter((p) => p.parentKey === otra!.key)).toHaveLength(2);
  });

  it("deja en «Original de Obsidian» el aviso para traer las imágenes que faltan (y no si no falta ninguna)", () => {
    const href = "/w/x/fichas/y/importar?imagenes=1";
    const conOriginal = (list: Entry[]) => [
      ...list,
      text("Informacion/Estadisticas.md", "---\ntipo: e\n---\nFuerza: 3\n"),
    ];
    const faltan = buildObsidianPlan(
      conOriginal(base().filter((e) => !e.path.startsWith("Recursos/"))),
      { imagesHref: href },
    );
    const aviso = faltan.plan.pages.find((p) => p.title === "Original de Obsidian");
    expect(aviso?.blocks).toHaveLength(1);
    expect(JSON.stringify(aviso?.blocks[0]?.content)).toContain(href);
    const completo = buildObsidianPlan(conOriginal(base()), { imagesHref: href });
    expect(
      completo.plan.pages.find((p) => p.title === "Original de Obsidian")?.blocks ?? [],
    ).toHaveLength(0);
  });
});

describe("habilidades de una bóveda", () => {
  it("la nota de habilidades y las de su carpeta van al módulo de habilidades, con categoría", () => {
    const { abilities } = buildObsidianPlan([
      text(
        "Información/Habilidades y Rasgos.md",
        "# Habilidades Principales\n## Eco\nRepite lo que oye.\n## Sin texto\n",
      ),
      text("Información/Habilidades y Rasgos/Hechizos.md", "# Hechizos\n## Chispa\nUna chispa.\n"),
      text("Otra nota.md", "# Otra\n## Nada\nNo cuenta.\n"),
    ]);
    expect(abilities).toEqual([
      { name: "Eco", category: "Habilidades Principales", description: "Repite lo que oye." },
      { name: "Chispa", category: "Hechizos", description: "Una chispa." },
    ]);
  });
});

describe("encabezado de una nota", () => {
  it("lee los textos de varios renglones (|- y >) sin comerse la clave que sigue", () => {
    const fm = leerYaml(
      "Equipado: true\nDescripción: |-\n  • Suma 1.\n  • Nota: dura 5 turnos.\nCantidad: 2\nResumen: >\n  uno\n  dos\nTipo:\n  - Arma",
    );
    expect(fm).toEqual({
      Equipado: true,
      Descripción: "• Suma 1.\n• Nota: dura 5 turnos.",
      Cantidad: 2,
      Resumen: "uno dos",
      Tipo: ["Arma"],
    });
  });
});

describe("lo que lee la ficha", () => {
  const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const files = (notes: string): Entry[] => [
    text(".obsidian/app.json", "{}"),
    text("Lyra.md", `**Nivel:** 3\n**Oro:** 96 (Bolsa mágica)\n\n## Notas\n${notes}`),
    text(
      "Información/Estadísticas.md",
      '---\nPortada: "[[Escudo.png]]"\n---\nPeleó con un [[Mímicos|mímico]] y otros [[Mímicos]].',
    ),
    text("Wiki/Mímicos.md", '---\nPortada: "[[Falta.png]]"\n---\nCofres.'),
    text("Wiki/Villa.md", '---\nPortada: "[[Escudo.png]]"\n---\n![[Escudo.png]]'),
    { path: "Recursos/Escudo.png", data: png },
  ];
  const built = buildObsidianPlan(files("- [ ] 3 tiradas gratis\n- ==Devolver el anillo=="));
  const page = (title: string) => built.plan.pages.find((p) => p.title === title)!;

  it("la portada de la nota es su primera imagen, sin repetirla", () => {
    expect(page("Estadísticas").blocks[0]).toMatchObject({
      type: "image",
      assetPath: "Recursos/Escudo.png",
    });
    expect(page("Villa").blocks.filter((b) => b.type === "image")).toHaveLength(1);
    expect(built.missingImages).toEqual(["Falta.png"]);
  });

  it("los enlaces conservan su alias hasta guardarse", () => {
    const move = prepareMove(built.plan, new Map(), "Mudanza", () => crypto.randomUUID());
    const json = JSON.stringify(move.batches);
    expect(json).toContain('"alias":"mímico"');
    expect(json.match(/"alias":/g)).toHaveLength(1);
  });

  it("los renglones de «Notas» y las aclaraciones son recordatorios, no notas", () => {
    expect(built.reminders).toEqual([
      "3 tiradas gratis",
      "Devolver el anillo",
      "Oro: 96 (Bolsa mágica)",
    ]);
    expect((built.ficha as { notas: unknown[] }).notas).toEqual([]);
  });

  it("un texto largo sigue siendo una nota", () => {
    const long = buildObsidianPlan(files("Había una vez ".repeat(30)));
    expect(long.reminders).toEqual(["Oro: 96 (Bolsa mágica)"]);
    expect((long.ficha as { notas: { titulo: string }[] }).notas[0]!.titulo).toBe("Notas");
  });
});
