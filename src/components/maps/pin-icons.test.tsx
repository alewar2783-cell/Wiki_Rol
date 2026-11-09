import { describe, expect, it } from "vitest";
import { PIN_ICONS } from "@/lib/maps/pins";
import { pinIconSvg } from "./pin-icons";

describe("pinIconSvg", () => {
  it("devuelve el SVG del ícono como texto", () => {
    expect(pinIconSvg("castle")).toContain("<svg");
  });

  it("todas las claves salvo «page» devuelven un SVG", () => {
    for (const key of PIN_ICONS.filter((icon) => icon !== "page")) {
      const svg = pinIconSvg(key);
      expect(svg, key).toMatch(/^<svg[\s>]/);
      expect(svg, key).toContain("</svg>");
    }
  });

  it("«page» tiene un ícono de reserva (cuando la página no trae emoji)", () => {
    expect(pinIconSvg("page")).toContain("<svg");
  });

  it("no hay dos claves con el mismo dibujo", () => {
    const drawings = PIN_ICONS.filter((icon) => icon !== "page").map(pinIconSvg);
    expect(new Set(drawings).size).toBe(drawings.length);
  });
});
