import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import type { SheetTemplate, WorldSheetItem } from "@/server/queries/sheets";
import { AskApplyView } from "./ask-apply-dialog";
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

const sheet = (characterName: string, outdated: boolean): WorldSheetItem => ({
  sheetId: `sheet-${characterName}`,
  templateId: "id-D&D",
  characterName,
  playthroughId: "p1",
  playthroughName: "Los Lobos",
  outdated,
});

function render(templates: SheetTemplate[], query = "") {
  return renderToStaticMarkup(
    <TemplateList
      worldSlug="eldoria"
      templates={templates}
      sheets={[sheet("Lyra", true), sheet("Tork", false)]}
      miniUse={{ "id-Compañero": 1 }}
      livePlaythroughs={[]}
      recipe={recipe}
      query={query}
    />,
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
    expect(minis).not.toContain("Aplicar a fichas");
    expect(minis).not.toContain("Usar por defecto");
    expect(characters).toContain("Aplicar D&amp;D a fichas");
  });

  test("cada tarjeta dice cuántas fichas la usan y cuántas quedaron desactualizadas", () => {
    expect(characters).toContain("La usan 2 fichas");
    expect(characters).toContain("1 desactualizada");
    expect(minis).toContain("La usa 1 ficha");
    expect(minis).toContain("Sin fichas");
  });

  test("el buscador deja solo las que coinciden", () => {
    const found = render(
      [template("D&D", "character", true), template("Compañero", "mini")],
      "COMPANERO",
    );
    expect(found).toContain('aria-label="Compañero"');
    expect(found).not.toContain('aria-label="D&amp;D"');
  });

  test("hay un formulario de molde nuevo en cada lista, el de mini-ficha parte de uno de mini-ficha", () => {
    expect(minis).toContain("Nueva plantilla de mini-ficha");
    expect(minis).toContain("Copia de Compañero");
    expect(minis).not.toContain("En blanco");
    expect(characters).toContain("En blanco");
  });
});

describe("AskApplyView", () => {
  const view = (existing: boolean, livePlaythroughs: string[] = []) =>
    renderToStaticMarkup(
      <AskApplyView
        worldSlug="eldoria"
        templateId="id-D&D"
        templateName="D&D"
        sheets={[sheet("Lyra", false), sheet("Tork", false)]}
        livePlaythroughs={livePlaythroughs}
        listsChanged={false}
        existing={existing}
        onExisting={() => {}}
        onApplied={() => {}}
        onClose={() => {}}
      />,
    );

  test("de entrada ofrece aplicar solo en lo nuevo, sin mostrar las fichas", () => {
    expect(view(false)).toContain("También en las que ya existen: 2 tarjetas");
    expect(view(false)).not.toContain("Lyra");
  });

  test("con las que ya existen, las muestra todas marcadas y pide ver qué cambia antes de aplicar", () => {
    const html = view(true);
    expect(html.match(/type="checkbox"[^>]*checked=""/g)).toHaveLength(2);
    expect(html).toContain("Ver qué cambia");
    expect(html).not.toContain("Aplicar a 2 fichas");
  });

  test("avisa si alguna está en una partida con la sesión abierta", () => {
    expect(view(true, ["p1"])).toContain("Hay una sesión abierta en Los Lobos");
    expect(view(true, ["p2"])).not.toContain("sesión abierta");
  });
});
