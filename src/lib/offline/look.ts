import { themeStyleVars } from "@/lib/theme/css";
import { FACTORY_THEME } from "@/lib/theme/defaults";
import { isFontId } from "@/lib/theme/fonts";
import { type Theme, UUID } from "@/lib/theme/schema";
import type { CopyLook } from "./own-copy";

// Los colores y las letras con que se ve la ficha sin internet (T6e): los mismos que en la web, ya verificados por
// themeStyleVars. La imagen del mundo viaja como id: sin internet no hay dirección que pedir.

const LEFT_OUT = ["--wiki-bg-image", "--wiki-scene-blur"];

export function copyLook(theme: Theme): CopyLook {
  const { display, body } = theme.fonts;
  const fonts = [
    isFontId(display) ? display : FACTORY_THEME.fonts.display,
    isFontId(body) ? body : FACTORY_THEME.fonts.body,
  ];
  const scene = theme.background.assetId;
  return {
    vars: Object.fromEntries(
      Object.entries(themeStyleVars(theme, "")).filter(([name]) => !LEFT_OUT.includes(name)),
    ),
    // Alegreya lleva delante las cifras de la otra letra (fontVar)
    fonts: [...new Set([...fonts, ...(fonts.includes("alegreya") ? ["wiki-numeros"] : [])])],
    scene: scene && UUID.test(scene) ? scene : null,
  };
}
