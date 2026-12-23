import { describe, expect, it } from "vitest";
import {
  isPagePath,
  pageAddressHref,
  pageHref,
  pageSegment,
  parsePageSegment,
  samePagePath,
} from "./page-path";

const ID = "d03cf18b-de26-46b7-8089-fbdaf5270756";

describe("pageSegment / pageHref", () => {
  it("junta el título legible con el id corto", () => {
    expect(pageSegment(ID, "La cueva de Lyra")).toBe("la-cueva-de-lyra-f5270756");
    expect(pageHref("rolleandou", ID, "Ficha de Kael · Los Lobos")).toBe(
      "/w/rolleandou/p/ficha-de-kael-los-lobos-f5270756",
    );
  });

  it("sin título (o con uno sin letras) queda solo el id corto", () => {
    expect(pageSegment(ID)).toBe("f5270756");
    expect(pageSegment(ID, "???")).toBe("f5270756");
  });
});

describe("parsePageSegment", () => {
  it("entiende la dirección nueva, la corta y la vieja", () => {
    expect(parsePageSegment("la-cueva-de-lyra-f5270756")).toEqual({ shortId: "f5270756" });
    expect(parsePageSegment("f5270756")).toEqual({ shortId: "f5270756" });
    expect(parsePageSegment(ID)).toEqual({ fullId: ID });
  });

  it("el título no importa: si cambia, la dirección sigue llevando a la página", () => {
    expect(parsePageSegment("nombre-viejo-f5270756")).toEqual({ shortId: "f5270756" });
  });

  it("rechaza lo que no termina en un id", () => {
    expect(parsePageSegment("la-cueva")).toBeNull();
    expect(parsePageSegment("xf5270756")).toBeNull();
    expect(parsePageSegment("zzzzzzzz")).toBeNull();
  });

  it("ni una dirección linda con partida, ni una mal escrita", () => {
    expect(parsePageSegment("los-lobos/la-cueva-f5270756")).toBeNull();
    expect(parsePageSegment("los-lobos%2Fla-cueva-f5270756")).toBeNull();
    expect(parsePageSegment("%")).toBeNull();
  });
});

describe("isPagePath", () => {
  it("reconoce la página en cualquiera de sus direcciones", () => {
    expect(isPagePath("/w/eldoria/p/la-cueva-de-lyra-f5270756", "eldoria", ID)).toBe(true);
    expect(isPagePath(`/w/eldoria/p/${ID}`, "eldoria", ID)).toBe(true);
    expect(isPagePath("/w/eldoria/p/otra-1234abcd", "eldoria", ID)).toBe(false);
    expect(isPagePath("/w/otro/p/f5270756", "eldoria", ID)).toBe(false);
    expect(isPagePath("/w/eldoria/ajustes", "eldoria", ID)).toBe(false);
    expect(isPagePath(pageAddressHref("eldoria", "los-lobos/la-cueva"), "eldoria", ID)).toBe(false);
  });
});

describe("samePagePath", () => {
  it("compara por la página, no por cómo está escrita la dirección", () => {
    expect(samePagePath("/w/eldoria/p/la-cueva-f5270756", `/w/eldoria/p/${ID}`)).toBe(true);
    expect(samePagePath("/w/eldoria/p/f5270756", "/w/eldoria/p/otra-1234abcd")).toBe(false);
    expect(samePagePath("/w/eldoria/p/f5270756", "/w/otro/p/f5270756")).toBe(false);
    expect(samePagePath("/w/eldoria/ajustes", "/w/eldoria/ajustes")).toBe(false);
  });
});
