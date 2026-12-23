import { expect, type Locator, test } from "@playwright/test";
import { person } from "./helpers";

// Paneles laterales de otro tipo que la pantalla principal. Solo fallaba en la app compilada (`pnpm verificar`): en
// desarrollo, Next busca los componentes de cliente en todas las rutas. Datos de supabase/seed.sql.
const ANA = "aaaaaaaa-0000-4000-8000-000000000002";

// Cada pantalla, con algo suyo que solo aparece si cargaron sus componentes de cliente
const SCREENS = {
  page: {
    href: "/w/eldoria/p/capitana-vesna",
    sign: (panel: Locator) => panel.getByRole("heading", { name: "Capitana Vesna", level: 1 }),
  },
  sheet: {
    href: "/w/eldoria/fichas/los-lobos/lyra",
    sign: (panel: Locator) => panel.getByRole("heading", { name: "Lyra", level: 1 }),
  },
  map: {
    href: "/w/eldoria/mapas/e1d00000-0000-4000-8000-000000000e93",
    sign: (panel: Locator) => panel.locator(".leaflet-container"),
  },
  quests: {
    href: "/w/eldoria/misiones",
    sign: (panel: Locator) => panel.getByText("Cartas para el norte").first(),
  },
};
type Screen = keyof typeof SCREENS;

const PAIRS: [main: Screen, side: Screen][] = [
  ["quests", "page"],
  ["quests", "sheet"],
  ["page", "quests"],
  ["page", "map"],
];

test("Paneles 1. una pantalla abre al lado de otra de otro tipo", async ({ browser }) => {
  const ana = await person(browser, "ana@wiki.local");
  for (const [main, side] of PAIRS) {
    await test.step(`${side} al lado de ${main}`, async () => {
      await ana.evaluate(
        ([key, href]) => localStorage.setItem(key!, JSON.stringify({ side: [href], active: 1 })),
        [`wiki:mesa:${ANA}:eldoria`, SCREENS[side].href],
      );
      await ana.goto(SCREENS[main].href);
      const panel = ana.locator('[data-panel="1"]');
      const failed = panel.getByText("No se pudo cargar este panel");
      await expect(SCREENS[side].sign(panel).or(failed)).toBeVisible();
      await expect(failed).toBeHidden();
    });
  }
  await ana.context().close();
});
