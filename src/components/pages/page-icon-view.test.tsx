import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { PageIconView } from "./page-icon-view";

const ID = "e1d00000-0000-4000-8000-000000000f77";

describe("PageIconView", () => {
  test("un emoji sale como texto escondido de los lectores de pantalla", () => {
    const html = renderToStaticMarkup(<PageIconView icon="🏰" worldSlug="eldoria" />);
    expect(html).toContain("🏰");
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain("<img");
  });

  test("una imagen sale como <img> con alt vacío y la ruta estable de la miniatura", () => {
    const html = renderToStaticMarkup(<PageIconView icon={`asset:${ID}`} worldSlug="eldoria" />);
    expect(html).toContain("<img");
    expect(html).toContain('alt=""');
    expect(html).toContain(`src="/w/eldoria/imagen/${ID}?t=thumb"`);
    expect(html).toContain('loading="lazy"');
  });

  test("sin ícono no dibuja nada", () => {
    expect(renderToStaticMarkup(<PageIconView icon={null} worldSlug="eldoria" />)).toBe("");
    expect(renderToStaticMarkup(<PageIconView icon="asset:xyz" worldSlug="eldoria" />)).toBe("");
  });
});
