import { describe, expect, it } from "vitest";
import { MAX_SLUG_LENGTH, slugify } from "./slug";

describe("slugify", () => {
  it("pasa a minúsculas y cambia espacios por guiones", () => {
    expect(slugify("La Guerra del Norte")).toBe("la-guerra-del-norte");
  });

  it("quita tildes y la ñ", () => {
    expect(slugify("Tierras de Ébano y Ñandú")).toBe("tierras-de-ebano-y-nandu");
  });

  it("quita símbolos y junta guiones repetidos", () => {
    expect(slugify("¡Eldoria!  --  Edición #2")).toBe("eldoria-edicion-2");
  });

  it("no deja guiones al principio ni al final", () => {
    expect(slugify("  ...Mundo...  ")).toBe("mundo");
  });

  it("recorta nombres muy largos sin dejar un guion colgando", () => {
    const slug = slugify("palabra ".repeat(20));
    expect(slug.length).toBeLessThanOrEqual(MAX_SLUG_LENGTH);
    expect(slug.endsWith("-")).toBe(false);
  });

  it("devuelve vacío si no queda ninguna letra", () => {
    expect(slugify("¿¡!?")).toBe("");
  });
});
