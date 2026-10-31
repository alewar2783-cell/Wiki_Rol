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

  it("un ??? lleva su firma opaca para no perderse al copiar y guardar (F6.2)", () => {
    const out = html({ hidden: true, ref: "b1:abc" });
    expect(out).toContain('data-mention-hidden="" data-mention-ref="b1:abc"');
    expect(out).toContain(">???<");
    expect(out).not.toContain("href");
  });

  it("un ??? sin firma, igual que antes", () => {
    expect(html({ hidden: true })).not.toContain("data-mention-ref");
  });
});
