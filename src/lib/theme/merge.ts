import type { Theme, ThemeDiff, ThemeGroup } from "./schema";

// La herencia (THEME-01): una campaña guarda solo lo que cambia y se mezcla encima del tema del mundo.

/** El tema que se ve: la base con el diferencial encima. */
export function mergeTheme(base: Theme, diff: ThemeDiff): Theme {
  return {
    colors: { ...base.colors, ...diff.colors },
    fonts: { ...base.fonts, ...diff.fonts },
    shape: { ...base.shape, ...diff.shape },
    background: { ...base.background, ...diff.background },
  };
}

/** Solo las claves en que `edited` se aparta de `base`. */
export function diffAgainst(base: Theme, edited: Theme): ThemeDiff {
  const out: Record<string, Record<string, unknown>> = {};
  for (const group of Object.keys(base) as ThemeGroup[]) {
    const before = base[group] as Record<string, unknown>;
    const after = edited[group] as Record<string, unknown>;
    const changed: Record<string, unknown> = {};
    for (const key of Object.keys(after)) {
      if (after[key] !== before[key]) changed[key] = after[key];
    }
    if (Object.keys(changed).length > 0) out[group] = changed;
  }
  return out as ThemeDiff;
}

/** ¿Ese campo se hereda del mundo (la campaña no lo cambió)? */
export function fieldIsInherited(diff: ThemeDiff, group: ThemeGroup, key: string): boolean {
  const changes = diff[group] as Record<string, unknown> | undefined;
  return !changes || !Object.hasOwn(changes, key);
}

/** «Volver a heredar»: quita ese campo del diferencial (y el grupo si queda vacío). */
export function inheritField(diff: ThemeDiff, group: ThemeGroup, key: string): ThemeDiff {
  const changes = diff[group] as Record<string, unknown> | undefined;
  if (!changes || !Object.hasOwn(changes, key)) return diff;
  const rest = Object.fromEntries(Object.entries(changes).filter(([name]) => name !== key));
  const others = Object.fromEntries(Object.entries(diff).filter(([name]) => name !== group));
  return (Object.keys(rest).length > 0 ? { ...others, [group]: rest } : others) as ThemeDiff;
}
