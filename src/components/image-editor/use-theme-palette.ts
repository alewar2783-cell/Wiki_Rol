import { useMemo, useSyncExternalStore } from "react";
import { THEME_COLOR_TOKENS, buildPalette, type PaletteColor } from "./palette";

const subscribe = () => () => {};

/** Lee las variables CSS del tema activo. En el servidor devuelve "" (solo se verán los 8 colores fijos). */
function readSnapshot(): string {
  const style = getComputedStyle(document.documentElement);
  return THEME_COLOR_TOKENS.map((t) => style.getPropertyValue(t.cssVar).trim()).join("|");
}

/**
 * Paleta del editor: 8 colores fijos + los tokens `--wiki-*` del tema, leídos con `getComputedStyle`.
 * `useSyncExternalStore` da la misma salida en servidor y en la primera pintura del cliente (sin desajuste de hidratación).
 */
export function useThemePalette(): PaletteColor[] {
  const snapshot = useSyncExternalStore(subscribe, readSnapshot, () => "");
  return useMemo(() => {
    const values = snapshot === "" ? [] : snapshot.split("|");
    return buildPalette(
      (cssVar) => values[THEME_COLOR_TOKENS.findIndex((t) => t.cssVar === cssVar)] ?? "",
    );
  }, [snapshot]);
}
