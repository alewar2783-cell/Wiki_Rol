import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SparkleIcon } from "@/components/icons/sparkle";
import { es } from "@/i18n/es";
import { SheetTabs } from "./sheet-tabs";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

const panels = { resumen: <p>Resumen de prueba</p>, stats: <p>Números</p> };

describe("SheetTabs con algo abierto", () => {
  it("lo abierto es una pestaña más, elegida y con su X", () => {
    const html = renderToStaticMarkup(
      <SheetTabs
        sheetId="s"
        panels={panels}
        detail={{
          id: "a1",
          label: "Destello",
          icon: SparkleIcon,
          href: "/f?habilidad=a1",
          closeHref: "/f",
          content: <p>Contenido abierto</p>,
        }}
      />,
    );
    expect(html).toContain("Contenido abierto");
    expect(html).toContain('role="tabpanel" aria-label="Destello"');
    expect(html).toContain(`aria-label="${es.sheets.tabs.closeNamed("Destello")}"`);
    // Ocupa el lugar de la que estaba a la vista, que sigue montada pero escondida
    expect(html).toContain('data-sheet-pane="resumen" hidden=""');
  });

  it("sin nada abierto no hay pestaña de más", () => {
    const html = renderToStaticMarkup(<SheetTabs sheetId="s" panels={panels} />);
    expect(html).toContain("Resumen de prueba");
    expect(html).not.toContain("Cerrar");
  });
});
