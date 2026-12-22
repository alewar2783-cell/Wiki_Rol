import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { GmTools } from "./gm-tools";
import { PageHeaderTools } from "./page-header-tools";
import { shareHref } from "./share-link";

vi.mock("@/server/actions/pages", () => ({}));
vi.mock("@/server/actions/infobox", () => ({}));
vi.mock("@/server/actions/assets", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({}), usePathname: () => "/" }));

const ID = "e1d00000-0000-4000-8000-0000abcd1234";
const LYRA = { id: "p1", label: "Lyra" };

const header = (page: Partial<Parameters<typeof PageHeaderTools>[0]["page"]>, folder = false) =>
  renderToStaticMarkup(
    <PageHeaderTools
      worldId="w"
      worldSlug="eldoria"
      page={{
        id: ID,
        title: "La torre",
        kind: folder ? "folder" : "page",
        visibility: "gm",
        visibleTo: [],
        parentId: null,
        ...page,
      }}
      audiences={{ campaigns: [], playthroughs: [], characters: [LYRA], participations: [] }}
      currentPlaythrough={null}
      imageTabs={folder ? null : []}
      images={{}}
      sheetHref={null}
      moveTargets={[]}
      protectTrash={false}
    />,
  );

describe("PageHeaderTools", () => {
  test("la etiqueta es un botón que dice el estado, también cuando la ven todos", () => {
    expect(header({})).toContain('aria-label="Visibilidad: Oculta"');
    expect(header({ visibility: "all" })).toContain('aria-label="Visibilidad: Visible para todos"');
    expect(header({ visibility: "custom", visibleTo: ["p1"] })).toContain("Lyra");
  });

  test("las ventanitas arrancan cerradas y vacías", () => {
    const html = header({});
    expect(html).not.toContain("<form");
    expect(html).not.toContain('aria-expanded="true"');
  });

  test("una carpeta no tiene imagen", () => {
    expect(header({})).toContain("Imagen de la página");
    expect(header({}, true)).not.toContain("Imagen de la página");
  });
});

describe("shareHref", () => {
  test("solo lleva el título si la ven todos", () => {
    expect(shareHref("eldoria", ID, "La torre", "all")).toBe("/w/eldoria/p/la-torre-abcd1234");
    for (const visibility of ["gm", "custom", "private"] as const) {
      expect(shareHref("eldoria", ID, "La torre", visibility)).toBe("/w/eldoria/p/abcd1234");
    }
  });
});

test("las herramientas del GM arrancan cerradas", () => {
  const html = renderToStaticMarkup(<GmTools>contenido</GmTools>);
  expect(html).toMatch(/^<details(?![^>]* open)/);
});
