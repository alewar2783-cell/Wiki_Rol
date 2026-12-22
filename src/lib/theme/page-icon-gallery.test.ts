import fs from "node:fs";
import { describe, expect, test } from "vitest";
import source from "../../../scripts/iconos/galeria.json";
import { es } from "@/i18n/es";
import { galleryIcon } from "./page-icon";
import { PAGE_ICON_ART } from "./page-icon-art";
import { ICON_GALLERY, isGalleryIcon } from "./page-icon-gallery";

const keys = Object.values(ICON_GALLERY).flat();

describe("la galería de íconos de página", () => {
  test("cada clave está una sola vez y entra en la columna (16 letras)", () => {
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) expect(galleryIcon(key).length).toBeLessThanOrEqual(16);
  });

  test("la lista, los dibujos y los nombres dicen lo mismo", () => {
    const sorted = [...keys].sort();
    const sprite = fs.readFileSync("public/iconos-pagina.svg", "utf8");
    expect(Object.keys(source).sort()).toEqual(sorted);
    expect(Object.keys(PAGE_ICON_ART).sort()).toEqual(sorted);
    expect(Object.keys(es.theme.pageIcon.icons).sort()).toEqual(sorted);
    expect([...sprite.matchAll(/<symbol id="([^"]+)"/g)].map((m) => m[1]).sort()).toEqual(sorted);
  });

  test("solo reconoce las suyas", () => {
    expect(isGalleryIcon("espada")).toBe(true);
    expect(isGalleryIcon("constructor")).toBe(false);
  });
});
