import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { IconGallery, searchGallery } from "./icon-gallery";
import { PageIconView } from "./page-icon-view";

const found = (query: string) => searchGallery(query).flatMap((entry) => entry.icons);

describe("el buscador de íconos", () => {
  test("sin escribir nada están todos", () => {
    expect(found("  ")).toHaveLength(60);
  });

  test("encuentra sin tildes, por otras palabras y por grupo", () => {
    expect(found("MONTANA")).toEqual(["montana"]);
    expect(found("taberna")).toEqual(["jarra"]);
    expect(found("criaturas")).toContain("fantasma");
    expect(found("zzz")).toEqual([]);
  });
});

test("la grilla: cada ícono con su nombre, uno marcado y una sola parada de Tab", () => {
  const html = renderToStaticMarkup(
    <IconGallery current="espada" disabled={false} onPick={() => undefined} />,
  );
  expect(html.match(/<button/g)).toHaveLength(60);
  expect(html).toContain('aria-label="Espada"');
  expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
  expect(html.match(/tabindex="0"/gi)).toHaveLength(1);
});

test("una clave desconocida no dibuja nada, y nunca el texto crudo", () => {
  expect(renderToStaticMarkup(<PageIconView icon="icon:nada" worldSlug="eldoria" />)).toBe("");
  expect(renderToStaticMarkup(<PageIconView icon="icon:faro" worldSlug="eldoria" />)).toContain(
    "#faro",
  );
});
