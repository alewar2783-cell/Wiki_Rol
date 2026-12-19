import { getSchema } from "@tiptap/core";
import { renderToHTMLString } from "@tiptap/static-renderer/pm/html-string";
import { describe, expect, it } from "vitest";
import { richTextExtensions } from "./rich-text";

const extensions = richTextExtensions("eldoria");
const doc = (marks: { type: string; attrs?: Record<string, unknown> }[]) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "hola", marks }] }],
});
const html = (marks: { type: string; attrs?: Record<string, unknown> }[]) =>
  renderToHTMLString({ content: doc(marks), extensions });

describe("formatos de texto (color, resaltado, tamaño)", () => {
  it("el color se guarda como nombre y se dibuja con una clase del tema", () => {
    const out = html([{ type: "textColor", attrs: { color: "danger" } }]);
    expect(out).toContain('class="fmt-color-danger"');
    expect(out).toContain('data-text-color="danger"');
    expect(out).not.toMatch(/style=|#[0-9a-f]{3,6}/i);
  });

  it("el resaltado y el tamaño también", () => {
    expect(html([{ type: "highlight", attrs: { color: "warning" } }])).toContain("fmt-hl-warning");
    expect(html([{ type: "textSize", attrs: { size: "large" } }])).toContain("fmt-size-large");
  });

  it("un valor que no está en la lista no pinta nada raro", () => {
    const out = html([{ type: "textColor", attrs: { color: "red; background:url(x)" } }]);
    expect(out).not.toContain("fmt-color");
    expect(out).not.toContain("url(x)");
  });

  it("se combinan con negrita y subrayado sin perder ninguno", () => {
    const out = html([
      { type: "bold" },
      { type: "underline" },
      { type: "textColor", attrs: { color: "accent" } },
    ]);
    expect(out).toContain("<strong>");
    expect(out).toContain("<u>");
    expect(out).toContain("fmt-color-accent");
  });

  it("un texto viejo (sin formatos nuevos) se dibuja igual que antes", () => {
    expect(html([{ type: "bold" }])).toBe("<p><strong>hola</strong></p>");
  });

  it("el esquema del editor conoce las tres marcas y se pueden combinar", () => {
    const { marks } = getSchema(extensions);
    expect(Object.keys(marks)).toEqual(
      expect.arrayContaining(["textColor", "highlight", "textSize"]),
    );
    // la misma marca dos veces se reemplaza (no se apilan dos colores)
    expect(marks.textColor?.spec.excludes ?? undefined).toBeUndefined();
  });
});
