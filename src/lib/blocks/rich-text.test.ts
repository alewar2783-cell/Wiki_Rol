import { renderToHTMLString } from "@tiptap/static-renderer/pm/html-string";
import { describe, expect, it } from "vitest";
import { richTextExtensions } from "./rich-text";

const docWith = (attrs: Record<string, unknown>) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "mention", attrs }] }],
});

const html = (attrs: Record<string, unknown>) =>
  renderToHTMLString({ content: docWith(attrs), extensions: richTextExtensions("eldoria") });

describe("mención", () => {
  it("una página que se ve: enlace con su título", () => {
    expect(html({ page_id: "p1", title: "Puerto Niebla" })).toContain(
      'href="/w/eldoria/p/p1" data-mention-id="p1" data-mention-title="Puerto Niebla"',
    );
  });

  it("con un ícono de la galería lleva su dibujo; con una clave desconocida, solo el título", () => {
    const known = html({ page_id: "p1", title: "Puerto Niebla", icon: "icon:puerto" });
    expect(known).toMatch(/<svg[^>]*class="mention-icon"/);
    expect(known).toMatch(/<use href="\/iconos-pagina\.svg\?v=[0-9a-f]+#puerto"/);
    const unknown = html({ page_id: "p1", title: "Puerto Niebla", icon: "icon:nada" });
    expect(unknown).toContain(">Puerto Niebla<");
    expect(unknown).not.toContain("icon:");
  });

  it("una mención a un bloque enlaza a ese bloque: «Aldric › Trasfondo» (F6.5)", () => {
    const out = html({ page_id: "p1", title: "Aldric", block_id: "b1", block_label: "Trasfondo" });
    expect(out).toContain('href="/w/eldoria/p/p1#b-b1"');
    expect(out).toContain(">Aldric › Trasfondo<");
  });

  it("un ??? lleva su firma opaca para no perderse al copiar y guardar (F6.2)", () => {
    const out = html({ hidden: true, ref: "b1:abc" });
    expect(out).toContain('data-mention-hidden="" data-mention-ref="b1:abc"');
    expect(out).toContain(">???<");
    expect(out).not.toContain("href");
  });

  it("un ??? sin firma, igual que antes", () => {
    expect(html({ hidden: true })).not.toContain("data-mention-ref");
  });

  it("con un emoji de ícono sigue siendo «🏰 Título»", () => {
    expect(html({ page_id: "p1", title: "Puerto Niebla", icon: "🏰" })).toContain(
      ">🏰 Puerto Niebla<",
    );
  });

  it("con una imagen de ícono, un <img> dentro del enlace antes del título", () => {
    const id = "e1d00000-0000-4000-8000-000000000f77";
    const out = html({ page_id: "p1", title: "Puerto Niebla", icon: `asset:${id}` });
    expect(out).toContain("<img ");
    expect(out).toContain(`src="/w/eldoria/imagen/${id}?t=thumb"`);
    expect(out).toContain('alt=""');
    expect(out.indexOf("<img")).toBeLessThan(out.indexOf("Puerto Niebla<"));
    expect(out).not.toContain("asset:");
  });

  it("un ??? no lleva ícono ni imagen aunque el dato llegue", () => {
    const out = html({ hidden: true, icon: "asset:e1d00000-0000-4000-8000-000000000f77" });
    expect(out).not.toContain("<img");
    expect(out).not.toContain("asset:");
    expect(out).toContain(">???<");
  });
});
