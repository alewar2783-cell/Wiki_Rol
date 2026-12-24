import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SheetTabs } from "./sheet-tabs";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

describe("SheetTabs", () => {
  it("muestra el Resumen y nada para cerrar: lo que se abre va en otro panel", () => {
    const panels = { resumen: <p>Resumen de prueba</p>, stats: <p>Números</p> };
    const html = renderToStaticMarkup(<SheetTabs sheetId="s" panels={panels} />);
    expect(html).toContain("Resumen de prueba");
    expect(html).not.toContain("Cerrar");
  });
});
