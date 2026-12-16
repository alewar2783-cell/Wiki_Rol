import { describe, expect, it } from "vitest";
import { pageToMarkdown } from "./markdown";

type Input = Parameters<typeof pageToMarkdown>[0];
type Block = Input["blocks"][number];

const rich = (...content: unknown[]) => ({
  rich: { type: "doc", content: [{ type: "paragraph", content }] },
});
const txt = (text: string, marks?: { type: string; attrs?: Record<string, unknown> }[]) => ({
  type: "text",
  text,
  ...(marks ? { marks } : {}),
});
let n = 0;
const block = (
  type: string,
  content: Record<string, unknown>,
  parent: string | null = null,
  position = String(++n).padStart(4, "0"),
  id = `b${n}`,
): Block => ({ id, parent_block_id: parent, type, content, position });

const base = (blocks: Block[], extra: Partial<Input> = {}): Input => ({
  page: { id: "p1", title: "Aldric", icon: null, kind: "page", visibility: "gm_only" },
  collectionTitle: null,
  properties: [],
  blocks,
  pageTitleById: new Map(),
  assetFileById: new Map(),
  ...extra,
});

describe("pageToMarkdown", () => {
  it("escribe el frontmatter con título, colección, visibilidad y propiedades", () => {
    const md = pageToMarkdown(
      base([], {
        collectionTitle: "Personajes",
        properties: [
          { label: "Nivel", value: 3 },
          { label: "Clase", value: "Mago" },
        ],
      }),
    );
    expect(md.startsWith("---\n")).toBe(true);
    expect(md).toContain('title: "Aldric"');
    expect(md).toContain('collection: "Personajes"');
    expect(md).toContain("visibility: gm_only");
    expect(md).toContain("Nivel: 3");
    expect(md).toContain('Clase: "Mago"');
  });

  it("convierte los tipos de texto simples", () => {
    const md = pageToMarkdown(
      base([
        block("heading_2", rich(txt("Título"))),
        block("bulleted_item", rich(txt("uno"))),
        block("numbered_item", rich(txt("dos"))),
        block("todo_item", { ...rich(txt("a")), checked: false }),
        block("todo_item", { ...rich(txt("b")), checked: true }),
        block("quote", rich(txt("cita"))),
        block("divider", {}),
        block("paragraph", rich(txt("hola"))),
      ]),
    );
    expect(md).toContain("## Título");
    expect(md).toContain("- uno");
    expect(md).toContain("1. dos");
    expect(md).toContain("- [ ] a");
    expect(md).toContain("- [x] b");
    expect(md).toContain("> cita");
    expect(md).toContain("\n---\n");
    expect(md).toContain("\nhola");
  });

  it("aplica las marcas y los saltos de línea", () => {
    const md = pageToMarkdown(
      base([
        block(
          "paragraph",
          rich(
            txt("fuerte", [{ type: "bold" }]),
            txt(" "),
            txt("itálica", [{ type: "italic" }]),
            txt(" "),
            txt("cod", [{ type: "code" }]),
            txt(" "),
            txt("web", [{ type: "link", attrs: { href: "https://a.b" } }]),
            { type: "hardBreak" },
            txt("fin"),
          ),
        ),
      ]),
    );
    expect(md).toContain("**fuerte** *itálica* `cod` [web](https://a.b)");
    expect(md).toContain("  \nfin");
  });

  it("convierte el código con su lenguaje", () => {
    const md = pageToMarkdown(base([block("code", { code: "let a = 1;", language: "ts" })]));
    expect(md).toContain("```ts\nlet a = 1;\n```");
  });

  it("resuelve las menciones", () => {
    const md = pageToMarkdown(
      base(
        [
          block(
            "paragraph",
            rich(
              { type: "mention", attrs: { page_id: "p2", title: "viejo" } },
              txt(" / "),
              { type: "mention", attrs: { page_id: "zz", title: "Perdida" } },
              txt(" / "),
              { type: "mention", attrs: { page_id: null, title: null, hidden: true } },
            ),
          ),
        ],
        { pageTitleById: new Map([["p2", "Lunaria"]]) },
      ),
    );
    expect(md).toContain("[[Lunaria]] / Perdida / ???");
  });

  it("enlaza imágenes y audios con ruta relativa según la profundidad", () => {
    const blocks = [
      block("image", { asset_id: "a1", caption: "pie" }),
      block("audio", { asset_id: "a2", title: "Tema" }),
    ];
    const assetFileById = new Map([
      ["a1", "a1-mapa.png"],
      ["a2", "a2-tema.mp3"],
    ]);
    const d0 = pageToMarkdown(base(blocks, { assetFileById, depth: 0 }));
    expect(d0).toContain("![pie](../archivos/a1-mapa.png)");
    expect(d0).toContain("> [Audio: Tema](../archivos/a2-tema.mp3)");
    const d2 = pageToMarkdown(base(blocks, { assetFileById, depth: 2 }));
    expect(d2).toContain("![pie](../../../archivos/a1-mapa.png)");
    expect(d2).toContain("> [Audio: Tema](../../../archivos/a2-tema.mp3)");
  });

  it("una imagen sin archivo conocido queda como texto", () => {
    const md = pageToMarkdown(base([block("image", { asset_id: "nope", caption: "pie" })]));
    expect(md).not.toContain("](");
    expect(md).toContain("pie");
  });

  it("marca mapas y tipos desconocidos", () => {
    const md = pageToMarkdown(
      base([block("map_embed", { map_id: "m1" }), block("callout", rich(txt("x")))]),
    );
    expect(md).toContain("> [Mapa]");
    expect(md).toContain("> [Bloque callout: ver datos/blocks.json]");
  });

  it("anida los hijos por posición con sangría de 2 espacios", () => {
    const md = pageToMarkdown(
      base([
        block("bulleted_item", rich(txt("hijo B")), "padre", "0002", "h2"),
        block("bulleted_item", rich(txt("hijo A")), "padre", "0001", "h1"),
        block("bulleted_item", rich(txt("padre")), null, "0001", "padre"),
        block("bulleted_item", rich(txt("nieto")), "h1", "0001", "n1"),
      ]),
    );
    expect(md).toContain("- padre\n  - hijo A\n    - nieto\n  - hijo B");
  });

  it("anida una lista numerada con 3 espacios", () => {
    const md = pageToMarkdown(
      base([
        block("numbered_item", rich(txt("a")), null, "0001", "x1"),
        block("numbered_item", rich(txt("b")), "x1", "0001", "x2"),
      ]),
    );
    expect(md.endsWith("\n\n1. a\n   1. b\n")).toBe(true);
  });

  it("un hijo de un párrafo va al mismo nivel tras una línea en blanco", () => {
    const md = pageToMarkdown(
      base([
        block("paragraph", rich(txt("p")), null, "0001", "y1"),
        block("bulleted_item", rich(txt("c")), "y1", "0001", "y2"),
      ]),
    );
    expect(md.endsWith("\n\np\n\n- c\n")).toBe(true);
  });

  it("los hijos de un toggle no se sangran", () => {
    const md = pageToMarkdown(
      base([
        block("toggle", rich(txt("t")), null, "0001", "z1"),
        block("paragraph", rich(txt("dentro")), "z1", "0001", "z2"),
      ]),
    );
    expect(md.endsWith("\n\n> [Bloque toggle: ver datos/blocks.json]\n\ndentro\n")).toBe(true);
  });

  it("usa una cerca más larga si el código tiene tres comillas invertidas", () => {
    const md = pageToMarkdown(base([block("code", { code: "a ``` b", language: "md" })]));
    expect(md).toContain("````md\na ``` b\n````");
  });

  it("arma un documento completo", () => {
    const md = pageToMarkdown(
      base([block("heading_1", rich(txt("Hola"))), block("paragraph", rich(txt("texto")))], {
        properties: [{ label: "Nivel", value: 3 }],
      }),
    );
    expect(md).toBe(
      '---\ntitle: "Aldric"\nvisibility: gm_only\nNivel: 3\n---\n\n# Hola\n\ntexto\n',
    );
  });
});
