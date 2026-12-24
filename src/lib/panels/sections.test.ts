import { describe, expect, it } from "vitest";
import { belongsTo, isWideScreen, screenSection, sectionHref, startSection } from "./sections";

describe("las pantallas de los apartados", () => {
  it("cada apartado tiene su dirección y se reconoce por ella", () => {
    for (const id of ["wiki", "people", "world", "tools"] as const) {
      expect(screenSection("x", sectionHref("x", id))).toBe(id);
    }
    expect(sectionHref("x", "people")).toBe("/w/x/personajes");
    expect(sectionHref("x", "world")).toBe("/w/x/mundo");
  });

  it("al entrar directo a algo, la barra marca su apartado", () => {
    expect(startSection("x", "/w/x/fichas/1")).toBe("people");
    expect(startSection("x", "/w/x/linea?vista=todas")).toBe("world");
    expect(startSection("x", "/w/x/bestiario")).toBe("world");
    // Con un lienzo abierto la lista es la de la Wiki: de ahí se arrastran las tarjetas
    expect(startSection("x", "/w/x/tableros/1")).toBe("wiki");
    expect(startSection("x", "/w/x/mazmorras/1")).toBe("world");
    expect(startSection("x", "/w/x/combate")).toBe("tools");
    expect(startSection("x", "/w/x/solicitudes")).toBe("tools");
    expect(startSection("x", "/w/x/fichas/1/objeto/2")).toBe("people");
    expect(startSection("x", "/w/x")).toBe("wiki");
    expect(startSection("x", "/panel")).toBe("wiki");
  });

  it("no restaura en un apartado la pantalla de otro", () => {
    expect(belongsTo("x", "world", "/w/x/herramientas")).toBe(false);
    expect(belongsTo("x", "world", "/w/x/mazmorras")).toBe(true);
    expect(belongsTo("x", "world", "/w/x/mundo")).toBe(true);
    expect(belongsTo("x", "world", "/w/x/mazmorras/1")).toBe(true);
  });

  it("Personajes, Mundo, Herramientas y Mazmorras van a lo ancho", () => {
    expect(isWideScreen("x", "/w/x/personajes")).toBe(true);
    expect(isWideScreen("x", "/w/x/herramientas")).toBe(true);
    expect(isWideScreen("x", "/w/x/mazmorras")).toBe(true);
    expect(isWideScreen("x", "/w/x/wiki")).toBe(false);
    expect(isWideScreen("x", "/w/x/mazmorras/1")).toBe(false);
  });
});
