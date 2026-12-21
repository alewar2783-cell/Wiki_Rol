import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { presetToTheme, THEME_PRESETS } from "@/lib/theme/presets";
import { isPreset, presetForWorld, ThemeGallery } from "./theme-gallery";

vi.mock("@/server/actions/theme", () => ({ saveTheme: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const [first, second] = THEME_PRESETS as [(typeof THEME_PRESETS)[0], (typeof THEME_PRESETS)[0]];
const withImage = {
  ...presetToTheme(second),
  background: {
    ...presetToTheme(second).background,
    assetId: "b1000000-0000-0000-0000-000000000000",
  },
};

describe("ThemeGallery", () => {
  it("reconoce el estilo del mundo aunque tenga imagen propia", () => {
    expect(isPreset(withImage, second)).toBe(true);
    expect(isPreset(withImage, first)).toBe(false);
  });

  it("la vista previa de cada estilo lleva la imagen del mundo", () => {
    expect(presetForWorld(first, withImage).background.assetId).toBe(withImage.background.assetId);
    expect(presetForWorld(first, withImage).colors).toEqual(first.theme.colors);
  });

  it("muestra un estilo por tarjeta, con el mundo, y marca el actual", () => {
    const html = renderToStaticMarkup(
      <ThemeGallery base={withImage} worldSlug="costa" worldName="Costa Gris" />,
    );
    expect(html.match(/aria-pressed=/g)).toHaveLength(THEME_PRESETS.length);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html.match(/Costa Gris/g)).toHaveLength(THEME_PRESETS.length);
    expect(html.match(/data-theme-scope/g)).toHaveLength(THEME_PRESETS.length);
  });
});
