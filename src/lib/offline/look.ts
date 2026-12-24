import { colorSchemeOf, themeStyleVars } from "@/lib/theme/css";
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
  const all = themeStyleVars(theme, "");
  return {
    vars: {
      ...Object.fromEntries(Object.entries(all).filter(([name]) => !LEFT_OUT.includes(name))),
      // (las listas y las barras del navegador, claras u oscuras, como en buildThemeCss)
      "color-scheme": colorSchemeOf({ ...FACTORY_THEME.colors, bg: all["--wiki-bg"]! }),
    },
    // Alegreya lleva delante las cifras de la otra letra (fontVar)
    fonts: [...new Set([...fonts, ...(fonts.includes("alegreya") ? ["wiki-numeros"] : [])])],
    scene: scene && UUID.test(scene) ? scene : null,
  };
}
