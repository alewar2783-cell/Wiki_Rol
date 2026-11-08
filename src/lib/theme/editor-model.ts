import { diffAgainst, mergeTheme } from "./merge";
import { presetToTheme, type ThemePreset } from "./presets";
import type { Theme, ThemeDiff, ThemeGroup } from "./schema";

// La lógica del editor de temas, sin pantalla (para probarla): el borrador de cada pestaña y sus cambios.

/** El borrador de una pestaña: el mundo parte de su tema; una campaña, del mundo con su diferencial encima. */
export function initialDraft(base: Theme, diff: ThemeDiff | null): Theme {
  return diff ? mergeTheme(base, diff) : base;
}

/** Cambia un campo (copia nueva; el borrador anterior no se toca). */
export function setField(draft: Theme, group: ThemeGroup, key: string, value: unknown): Theme {
  return { ...draft, [group]: { ...draft[group], [key]: value } } as Theme;
}

/** «Volver a heredar»: ese campo vuelve al valor que tiene el mundo. */
export function inheritFromBase(base: Theme, draft: Theme, group: ThemeGroup, key: string): Theme {
  return setField(draft, group, key, (base[group] as Record<string, unknown>)[key]);
}

/** ¿El borrador difiere de lo guardado? (no importa el orden de las claves) */
export function isDirty(saved: Theme, draft: Theme): boolean {
  return Object.keys(diffAgainst(saved, draft)).length > 0;
}

/** Aplicar un estilo listo a una pestaña: reemplaza todo, pero conserva la imagen de fondo que ya tenía. */
export function applyPresetToTab(preset: ThemePreset, current: Theme): Theme {
  const theme = presetToTheme(preset);
  return { ...theme, background: { ...theme.background, assetId: current.background.assetId } };
}

/**
 * Cuando se guarda el mundo, lo que una campaña hereda cambia: se vuelve a poner encima del mundo nuevo solo lo que ELLA
 * había cambiado respecto del mundo viejo (así los valores heredados no se vuelven «cambios» falsos).
 */
export function rebaseOnWorld(oldWorld: Theme, newWorld: Theme, campaign: Theme): Theme {
  return mergeTheme(newWorld, diffAgainst(oldWorld, campaign));
}
