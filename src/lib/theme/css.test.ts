import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildThemeCss, colorSchemeOf, themeStyleVars } from "./css";
import { FACTORY_THEME, LEGACY_FACTORY_THEME } from "./defaults";
import type { Theme } from "./schema";

const ASSET = "e1d00000-0000-4000-8000-000000000f77";

describe("buildThemeCss", () => {
  it("con la fábrica escribe los colores de siempre", () => {
    const css = buildThemeCss(FACTORY_THEME, "eldoria");
    expect(css.startsWith(":root{")).toBe(true);
    expect(css).toContain("--wiki-accent:#e2a44f");
    expect(css).toContain("--wiki-bg:#090f1a");
    expect(css).toContain("--wiki-radius:6px");
    expect(css).toContain("--wiki-font-display:var(--font-wiki-numeros), var(--font-alegreya)");
    expect(css).toContain("--wiki-bg-image:none");
    expect(css).toContain("color-scheme:dark");
  });

  it("una imagen de fondo válida usa la ruta estable del mundo", () => {
    const theme: Theme = {
      ...FACTORY_THEME,
      background: { ...FACTORY_THEME.background, assetId: ASSET, fit: "repeat", fixed: false },
    };
    const css = buildThemeCss(theme, "eldoria");
    expect(css).toContain(`--wiki-bg-image:url("/w/eldoria/imagen/${ASSET}")`);
    expect(css).toContain("--wiki-bg-repeat:repeat");
    expect(css).toContain("--wiki-bg-attachment:scroll");
    // sin fijar, la capa del fondo recorre toda la página; fija, cubre la pantalla
    expect(css).toContain("--wiki-bg-layer:absolute");
    expect(buildThemeCss(FACTORY_THEME, "eldoria")).toContain("--wiki-bg-layer:fixed");
  });

  it("descarta cualquier intento de inyección y deja los valores de fábrica", () => {
    const evil = {
      colors: {
        ...FACTORY_THEME.colors,
        bg: "#000;}</style><script>alert(1)</script>",
        accent: "red",
        desconocido: "#ffffff",
      },
      fonts: { display: "x;}", body: "inter" },
      shape: { radius: 9999, borderWidth: -4, shadow: "0 0 0 red;}" },
      background: { assetId: 'x") ;}', fit: "cover;}", veil: 500, fixed: true },
    } as unknown as Theme;
    const css = buildThemeCss(evil, "eldoria");
    expect(css).not.toMatch(/[<>]/);
    expect(css).not.toContain("script");
    expect(css).not.toContain("red");
    expect(css).not.toContain("desconocido");
    expect(css).not.toContain("x;}");
    expect(css).not.toMatch(/;}/);
    expect(css.endsWith("}")).toBe(true);
    expect(css.match(/}/g)).toHaveLength(1);
    expect(css).toContain("--wiki-bg:#090f1a");
    expect(css).toContain("--wiki-accent:#e2a44f");
    expect(css).toContain("--wiki-font-display:var(--font-wiki-numeros), var(--font-alegreya)");
    expect(css).toContain("--wiki-radius:6px");
    expect(css).toContain("--wiki-bg-image:none");
  });

  it("un slug raro no entra a la dirección del fondo", () => {
    const theme: Theme = {
      ...FACTORY_THEME,
      background: { ...FACTORY_THEME.background, assetId: ASSET },
    };
    const css = buildThemeCss(theme, 'x"); background:url(//evil');
    expect(css).toContain("--wiki-bg-image:none");
    expect(css).not.toContain("evil");
  });
});

describe("themeStyleVars", () => {
  it("da las mismas variables como objeto de estilo", () => {
    const vars = themeStyleVars(FACTORY_THEME, "eldoria");
    expect(vars["--wiki-accent"]).toBe("#e2a44f");
    expect(vars["--wiki-radius"]).toBe("6px");
    expect(Object.keys(vars).every((key) => key.startsWith("--"))).toBe(true);
  });
});

describe("las variables que nadie edita", () => {
  it("la hoja de estilos trae los mismos valores que el tema de fábrica", () => {
    const css = readFileSync("src/styles/theme-tokens.css", "utf8");
    for (const [name, value] of Object.entries(themeStyleVars(FACTORY_THEME, "eldoria"))) {
      const written = new RegExp(`\\s${name}:\\s*([^;]+);`).exec(css)?.[1];
      expect(written, name).toBe(value);
    }
  });

  it("un tema de antes del rediseño conserva su aspecto: un solo redondeo, una letra y foco de acento", () => {
    const vars = themeStyleVars(LEGACY_FACTORY_THEME, "eldoria");
    expect(vars["--wiki-radius-panel"]).toBe("6px");
    expect(vars["--wiki-focus"]).toBe("var(--wiki-accent)");
    expect(vars["--wiki-title"]).toBe("var(--wiki-accent)");
    expect(vars["--wiki-decor"]).toBe("var(--wiki-accent)");
    expect(vars["--wiki-font-read"]).toBe("var(--font-inter)");
    expect(vars["--wiki-read-size"]).toBe("1em");
    // hover y elegido ya no los escribe el tema: theme-tokens.css los deriva del texto para todos (sirven sobre vidrio)
    expect(vars["--wiki-hover"]).toBeUndefined();
  });

  it("el velo nunca baja del mínimo del vidrio, y sin imagen no se desenfoca nada", () => {
    const veil0 = { ...FACTORY_THEME, background: { ...FACTORY_THEME.background, veil: 0 } };
    expect(themeStyleVars(veil0, "eldoria")["--wiki-bg-veil"]).toBe("60%");
    expect(themeStyleVars(FACTORY_THEME, "eldoria")["--wiki-scene-blur"]).toBe("0px");
    const withImage = {
      ...FACTORY_THEME,
      background: { ...FACTORY_THEME.background, assetId: ASSET },
    };
    expect(themeStyleVars(withImage, "eldoria")["--wiki-scene-blur"]).toBe("28px");
  });
});

describe("colorSchemeOf", () => {
  it("la fábrica es oscura y un pergamino claro es claro", () => {
    expect(colorSchemeOf(FACTORY_THEME.colors)).toBe("dark");
    expect(colorSchemeOf({ ...FACTORY_THEME.colors, bg: "#f4ecd8" })).toBe("light");
  });
});
