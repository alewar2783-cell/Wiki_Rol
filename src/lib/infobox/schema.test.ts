import { describe, expect, it } from "vitest";
import { parsePropertyValue, propertyKey } from "./schema";

describe("propertyKey", () => {
  it("convierte el nombre en una clave para fórmulas", () => {
    expect(propertyKey("Fuerza", [])).toBe("fuerza");
    expect(propertyKey("Verdadera lealtad", [])).toBe("verdadera_lealtad");
    expect(propertyKey("Año de nacimiento", [])).toBe("ano_de_nacimiento");
  });

  it("si empieza por número o no tiene letras, le pone un prefijo", () => {
    expect(propertyKey("1ª aparición", [])).toBe("p_1_aparicion");
    expect(propertyKey("¿?", [])).toBe("p");
  });

  it("no repite claves de la misma página", () => {
    expect(propertyKey("Rango", ["rango"])).toBe("rango_2");
    expect(propertyKey("Rango", ["rango", "rango_2"])).toBe("rango_3");
  });
});

describe("parsePropertyValue", () => {
  it("acepta el formato de cada tipo", () => {
    expect(parsePropertyValue("number", { number: 16 }).success).toBe(true);
    expect(parsePropertyValue("checkbox", { checked: true }).success).toBe(true);
    expect(parsePropertyValue("text", { text: "Rey" }).success).toBe(true);
  });

  it("rechaza valores que no corresponden al tipo", () => {
    expect(parsePropertyValue("number", { number: "dieciséis" }).success).toBe(false);
    expect(parsePropertyValue("image", { asset_id: "no-es-un-id" }).success).toBe(false);
  });
});
