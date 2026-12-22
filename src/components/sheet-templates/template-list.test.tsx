import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import type { SheetTemplate } from "@/server/queries/sheets";
import { TemplateList } from "./template-list";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));
vi.mock("@/server/actions/sheet-templates", () => ({
  createSheetTemplate: vi.fn(),
  deleteSheetTemplate: vi.fn(),
  saveSheetTemplate: vi.fn(),
  setDefaultSheetTemplate: vi.fn(),
}));
vi.mock("@/server/actions/template-files", () => ({}));

const template = (name: string, kind: SheetTemplate["kind"], isDefault = false): SheetTemplate => ({
  id: `id-${name}`,
  name,
  preset: null,
  kind,
  version: 1,
  isDefault,
  definition: { modules: [] } as unknown as SheetTemplate["definition"],
});

const recipe = { targets: [], types: [] } as never;

function render(templates: SheetTemplate[]) {
  return renderToStaticMarkup(
    <TemplateList worldSlug="eldoria" templates={templates} sheets={[]} recipe={recipe} />,
  );
}

describe("TemplateList", () => {
  const html = render([
    template("D&D", "character", true),
    template("Compañero", "mini"),
    template("Invocación", "mini"),
  ]);
  const characters = html.slice(
    html.indexOf('aria-label="Personajes"'),
    html.indexOf('aria-label="Mini-fichas"'),
  );
  const minis = html.slice(html.indexOf('aria-label="Mini-fichas"'));

  test("separa los moldes de personaje de los de mini-ficha", () => {
    expect(characters).toContain("D&amp;D");
    expect(characters).not.toContain("Compañero");
    expect(minis).toContain("Compañero");
    expect(minis).toContain("Invocación");
    expect(minis).not.toContain("D&amp;D");
  });

  test("un molde de mini-ficha no se aplica a fichas ni es el predeterminado", () => {
    expect(minis).not.toContain("Aplicar");
    expect(minis).not.toContain("Usar por defecto");
    expect(characters).toContain("Aplicar D&amp;D a fichas");
  });

  test("hay un formulario de molde nuevo en cada lista, el de mini-ficha parte de uno de mini-ficha", () => {
    expect(minis).toContain("Nueva plantilla de mini-ficha");
    expect(minis).toContain("Copia de Compañero");
    expect(minis).not.toContain("En blanco");
    expect(characters).toContain("En blanco");
  });
});
