import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import { FACTORY_THEME } from "@/lib/theme/defaults";
import type { Theme } from "@/lib/theme/schema";
import { ContrastWarnings } from "./contrast-warnings";
import { ThemeEditor } from "./theme-editor";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/server/actions/theme", () => ({
  saveTheme: vi.fn(),
  resetCampaignTheme: vi.fn(),
}));
vi.mock("@/server/actions/assets", () => ({ uploadImage: vi.fn() }));

const world: Theme = {
  ...FACTORY_THEME,
  colors: { ...FACTORY_THEME.colors, accent: "#c9a24a" },
};
const campaigns = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    name: "La guerra del norte",
    diff: { colors: { accent: "#b04a4a" } },
  },
  { id: "22222222-2222-4222-8222-222222222222", name: "El desierto", diff: {} },
];

function render(initialTab?: string | null) {
  return renderToStaticMarkup(
    <ThemeEditor
      worldId="w"
      worldSlug="eldoria"
      base={world}
      campaigns={campaigns}
      {...(initialTab !== undefined ? { initialTab } : {})}
    />,
  );
}

describe("ThemeEditor", () => {
  test("una pestaña «Mundo» y una por campaña", () => {
    const html = render();
    expect(html).toContain(es.theme.tabs.world);
    expect(html).toContain("La guerra del norte");
    expect(html).toContain("El desierto");
  });

  test("en el mundo no hay marcas de herencia", () => {
    const html = render(null);
    expect(html).not.toContain(es.theme.inherited);
    expect(html).not.toContain(es.theme.inheritAgain);
  });

  test("en una campaña, lo no tocado dice «heredado» y lo cambiado, «cambiado» con su botón", () => {
    const html = render(campaigns[0]?.id);
    expect(html).toContain(es.theme.inherited);
    expect(html).toContain(es.theme.changed);
    expect(html).toContain(es.theme.inheritAgain);
    // el acento es lo único cambiado en esa campaña: una sola marca «cambiado» de color
    expect(html.split(`>${es.theme.changed}<`).length - 1).toBe(1);
  });

  test("trae los botones de guardar, restablecer, exportar e importar y los estilos listos", () => {
    const html = render();
    for (const label of [
      es.theme.actions.save,
      es.theme.actions.reset,
      es.theme.actions.export,
      es.theme.actions.import,
    ]) {
      expect(html).toContain(label);
    }
    expect(html).toContain("Pergamino");
    expect(html).toContain("Cyberpunk");
  });

  test("la vista previa aplica las variables del tema a su propio contenedor", () => {
    const html = render();
    expect(html).toContain("data-theme-preview");
    expect(html).toContain("--wiki-accent:#c9a24a");
  });

  test("en el móvil se avisa que es para escritorio", () => {
    expect(render()).toContain(es.theme.desktopOnly);
  });
});

describe("ContrastWarnings", () => {
  test("sin problemas dice que todo se lee bien", () => {
    const html = renderToStaticMarkup(<ContrastWarnings colors={FACTORY_THEME.colors} />);
    expect(html).toContain(es.theme.contrast.ok);
  });

  test("con un texto casi igual al lienzo avisa con la proporción y los dos colores", () => {
    const html = renderToStaticMarkup(
      <ContrastWarnings colors={{ ...FACTORY_THEME.colors, text: "#1c1f27" }} />,
    );
    expect(html).toContain('role="status"');
    expect(html).toContain(es.theme.colors.text);
    expect(html).toContain(es.theme.colors.canvas);
    expect(html).toMatch(/\d+(\.\d+)?:1/);
  });
});
