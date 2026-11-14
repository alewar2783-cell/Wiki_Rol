import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { es } from "@/i18n/es";
import { pageHref } from "@/lib/page-path";
import type { PagePreview } from "@/server/actions/links";
import { PagePreviewCardView } from "./page-preview-card-view";

const ID = "e1d00000-0000-4000-8000-000000000a01";

const preview = (overrides: Partial<PagePreview> = {}): PagePreview => ({
  id: ID,
  title: "Castillo de Eldoria",
  icon: null,
  crumbs: [],
  summary: null,
  knownByActive: true,
  imageUrl: null,
  properties: [],
  ...overrides,
});

describe("PagePreviewCardView", () => {
  test("«loading» muestra el texto de carga", () => {
    const html = renderToStaticMarkup(
      <PagePreviewCardView preview="loading" worldSlug="eldoria" />,
    );
    expect(html).toContain(es.mentions.previewLoading);
    expect(html).not.toContain(es.mentions.previewUnavailable);
  });

  test("null muestra que no hay vista previa", () => {
    const html = renderToStaticMarkup(<PagePreviewCardView preview={null} worldSlug="eldoria" />);
    expect(html).toContain(es.mentions.previewUnavailable);
    expect(html).not.toContain(es.mentions.previewLoading);
  });

  test("una página que el personaje no conoce muestra el aviso", () => {
    const unknown = renderToStaticMarkup(
      <PagePreviewCardView preview={preview({ knownByActive: false })} worldSlug="eldoria" />,
    );
    expect(unknown).toContain(es.pages.unknownBanner);
    const known = renderToStaticMarkup(
      <PagePreviewCardView preview={preview()} worldSlug="eldoria" />,
    );
    expect(known).not.toContain(es.pages.unknownBanner);
  });

  test("lista las propiedades, el resumen y la imagen", () => {
    const html = renderToStaticMarkup(
      <PagePreviewCardView
        preview={preview({
          summary: "Una fortaleza antigua.",
          imageUrl: "https://example.test/img.png",
          properties: [
            { label: "Región", value: "Norte" },
            { label: "Población", value: "1200" },
          ],
        })}
        worldSlug="eldoria"
      />,
    );
    expect(html).toContain("Una fortaleza antigua.");
    expect(html).toContain('src="https://example.test/img.png"');
    expect(html).toContain("Región");
    expect(html).toContain("Norte");
    expect(html).toContain("Población");
    expect(html).toContain("1200");
  });

  test("sin propiedades no dibuja la lista", () => {
    const html = renderToStaticMarkup(
      <PagePreviewCardView preview={preview()} worldSlug="eldoria" />,
    );
    expect(html).not.toContain("<dl");
  });

  test("el enlace «Abrir» apunta a la página", () => {
    const html = renderToStaticMarkup(
      <PagePreviewCardView preview={preview()} worldSlug="eldoria" />,
    );
    const href = pageHref("eldoria", ID, "Castillo de Eldoria");
    expect(html).toContain(`href="${href}"`);
    expect(html).toContain(`${es.mentions.previewOpen} →`);
  });
});
