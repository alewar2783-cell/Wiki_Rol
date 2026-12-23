import { describe, expect, it } from "vitest";
import { cleanRows, safeHref } from "./clean";

const linked = (href: string) => ({
  rich: {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "hola",
            marks: [{ type: "bold" }, { type: "link", attrs: { href } }],
          },
        ],
      },
    ],
  },
});

describe("limpiar lo que trae un ZIP", () => {
  it("solo deja enlaces que el editor aceptaría", () => {
    for (const ok of [
      "https://x.com",
      "http://x.com:80/a",
      "mailto:a@b.c",
      "/w/eldoria",
      "#a",
      "x.com",
    ])
      expect(safeHref(ok), ok).toBe(true);
    for (const bad of [
      "javascript:alert(1)",
      " JaVa\nScript:alert(1)",
      "data:text/html,x",
      "vbscript:x",
      3,
    ])
      expect(safeHref(bad), String(bad)).toBe(false);
  });

  it("saca el enlace peligroso y deja el texto", () => {
    const row = { id: "b", type: "paragraph", content: linked("javascript:alert(1)") };
    const { rows, emptied } = cleanRows("blocks", [row]);
    expect(emptied).toBe(0);
    expect(JSON.stringify(rows)).not.toContain("javascript");
    expect(JSON.stringify(rows)).toContain('"marks":[{"type":"bold"}]');
  });

  it("un bloque bueno queda igual", () => {
    const row = { id: "b", type: "quote", content: linked("https://x.com"), position: "a0" };
    expect(cleanRows("blocks", [row])).toEqual({ rows: [row], emptied: 0 });
  });

  it("vacía el contenido que no va con su tipo y cuenta cuántos", () => {
    const { rows, emptied } = cleanRows("blocks", [
      { id: "1", type: "image", content: { asset_id: "../../x" } },
      { id: "2", type: "script", content: { code: "x" } },
      { id: "3", type: "constructor", content: {} },
    ]);
    expect(rows.map(({ type, content }) => [type, content])).toEqual([
      ["image", {}],
      ["paragraph", {}],
      ["paragraph", {}],
    ]);
    expect(emptied).toBe(3);
  });

  it("también revisa los bloques de las plantillas", () => {
    const { rows, emptied } = cleanRows("templates", [
      { id: "t", blocks: [{ type: "panel", content: { variant: "raro" } }], infobox: {} },
    ]);
    expect(rows).toEqual([{ id: "t", blocks: [{ type: "panel", content: {} }], infobox: {} }]);
    expect(emptied).toBe(1);
  });
});
