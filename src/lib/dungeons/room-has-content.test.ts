import { describe, expect, it, vi } from "vitest";
import { esDungeons } from "@/i18n/dungeons";
import { confirmGenerate, roomHasAnything, roomHasContent } from "./room-has-content";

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

describe("confirmGenerate", () => {
  it("una sala con algo pregunta con el texto de la confirmación (avisa del estado que se pierde)", () => {
    const ask = vi.fn<(text: string) => boolean>(() => true);
    expect(confirmGenerate(true, ask)).toBe(true);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask).toHaveBeenCalledWith(esDungeons.roomForm.generateConfirm);
    const text = ask.mock.calls[0]?.[0] ?? "";
    expect(text).toContain("pines resueltos");
    expect(text).toContain("todas las partidas");
    expect(text).toContain("Visible para jugadores");
  });

  it("si el GM dice que no, no se genera", () => {
    expect(confirmGenerate(true, () => false)).toBe(false);
  });

  it("una sala vacía no pregunta nada y se genera", () => {
    const ask = vi.fn<(text: string) => boolean>(() => false);
    expect(confirmGenerate(false, ask)).toBe(true);
    expect(ask).not.toHaveBeenCalled();
  });
});

describe("roomHasAnything", () => {
  const empty = {
    name: "",
    gmNotes: "",
    lengthText: "",
    widthText: "",
    heightText: "",
    readAloud: "",
    description: "",
  };

  it("es false con la sala vacía y true con solo nombre o solo gmNotes", () => {
    expect(roomHasAnything(empty, 0)).toBe(false);
    expect(roomHasAnything({ ...empty, name: "Cripta" }, 0)).toBe(true);
    expect(roomHasAnything({ ...empty, gmNotes: "Hay trampa" }, 0)).toBe(true);
  });
});
