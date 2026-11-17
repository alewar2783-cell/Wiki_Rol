import { describe, expect, it } from "vitest";
import { roomHasContent } from "./room-has-content";

describe("roomHasContent", () => {
  const empty = {
    lengthText: "",
    widthText: "",
    heightText: "",
    readAloud: "",
    description: "",
  };

  it("una sala sin textos ni pines no tiene contenido que reemplazar", () => {
    expect(roomHasContent(empty, 0)).toBe(false);
  });

  it("con pines, con descripción, con texto para leer o con medidas sí", () => {
    expect(roomHasContent(empty, 1)).toBe(true);
    expect(roomHasContent({ ...empty, description: "Algo." }, 0)).toBe(true);
    expect(roomHasContent({ ...empty, readAloud: "Algo." }, 0)).toBe(true);
    expect(roomHasContent({ ...empty, lengthText: "6 m" }, 0)).toBe(true);
    expect(roomHasContent({ ...empty, widthText: "6 m" }, 0)).toBe(true);
    expect(roomHasContent({ ...empty, heightText: "3 m" }, 0)).toBe(true);
  });

  it("los espacios solos no cuentan como texto", () => {
    expect(roomHasContent({ ...empty, description: "  \n " }, 0)).toBe(false);
  });
});
