import { es } from "@/i18n/es";
import type { Theme } from "./schema";
import { themeSchema } from "./schema";

// Exportar e importar un tema como archivo (THEME-09). La imagen de fondo NO viaja: es un archivo de un mundo concreto.

const VERSION = 1;

type Imported = { ok: true; theme: Theme } | { ok: false; error: string };

export function exportTheme(theme: Theme): string {
  return JSON.stringify(
    {
      wikiRolTheme: VERSION,
      colors: theme.colors,
      fonts: theme.fonts,
      shape: theme.shape,
      background: {
        fit: theme.background.fit,
        veil: theme.background.veil,
        fixed: theme.background.fixed,
      },
    },
    null,
    2,
  );
}

export function importTheme(text: string): Imported {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: es.theme.import.notJson };
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ok: false, error: es.theme.import.invalid };
  }
  const { wikiRolTheme, background, ...rest } = raw as Record<string, unknown>;
  if (wikiRolTheme !== VERSION) {
    return {
      ok: false,
      error:
        typeof wikiRolTheme === "number" ? es.theme.import.wrongVersion : es.theme.import.invalid,
    };
  }
  const parsed = themeSchema.safeParse({
    ...rest,
    background:
      typeof background === "object" && background !== null && !Array.isArray(background)
        ? { ...background, assetId: null }
        : background,
  });
  return parsed.success
    ? { ok: true, theme: parsed.data as Theme }
    : { ok: false, error: es.theme.import.invalid };
}
