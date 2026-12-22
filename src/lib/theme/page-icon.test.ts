import { describe, expect, test } from "vitest";
import { assetIcon, galleryIcon, hasPageIcon, iconPrefix, parsePageIcon } from "./page-icon";

const ID = "e1d00000-0000-4000-8000-000000000f77";

describe("parsePageIcon", () => {
  test("un emoji es texto", () => {
    expect(parsePageIcon("🏰")).toEqual({ kind: "emoji", text: "🏰" });
  });

  test("asset:<uuid> es una imagen", () => {
    expect(parsePageIcon(`asset:${ID}`)).toEqual({ kind: "image", assetId: ID });
  });

  test("asset:xyz no se muestra como texto raro: no hay ícono", () => {
    expect(parsePageIcon("asset:xyz")).toEqual({ kind: "none" });
  });

  test("nulo, vacío o solo espacios: no hay ícono", () => {
    expect(parsePageIcon(null)).toEqual({ kind: "none" });
    expect(parsePageIcon("")).toEqual({ kind: "none" });
    expect(parsePageIcon("   ")).toEqual({ kind: "none" });
  });

  test("un texto largo (más de 16 letras) no es un ícono", () => {
    expect(parsePageIcon("x".repeat(17))).toEqual({ kind: "none" });
    expect(parsePageIcon("x".repeat(16))).toEqual({ kind: "emoji", text: "x".repeat(16) });
  });

  test("assetIcon y parsePageIcon son inversas", () => {
    expect(assetIcon(ID)).toBe(`asset:${ID}`);
    expect(parsePageIcon(assetIcon(ID))).toEqual({ kind: "image", assetId: ID });
  });

  test("icon:<clave> es un ícono de la galería", () => {
    expect(parsePageIcon("icon:espada")).toEqual({ kind: "gallery", key: "espada" });
    expect(parsePageIcon(galleryIcon("espada"))).toEqual({ kind: "gallery", key: "espada" });
  });

  test("una clave desconocida no se muestra como texto: no hay ícono", () => {
    for (const icon of ["icon:nada", "icon:", "icon:Espada", "icon:toString"]) {
      expect(parsePageIcon(icon)).toEqual({ kind: "none" });
    }
  });

  test("delante de un nombre, donde solo entra texto, va el emoji o nada", () => {
    expect(iconPrefix("🏰")).toBe("🏰 ");
    for (const icon of [null, "icon:espada", "icon:nada", `asset:${ID}`]) {
      expect(iconPrefix(icon)).toBe("");
    }
  });

  test("hasPageIcon dice si hay algo que dibujar", () => {
    expect(hasPageIcon("🏰")).toBe(true);
    expect(hasPageIcon(`asset:${ID}`)).toBe(true);
    expect(hasPageIcon(null)).toBe(false);
    expect(hasPageIcon("asset:xyz")).toBe(false);
  });
});
