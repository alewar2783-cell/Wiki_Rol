import { describe, expect, it } from "vitest";
import { parsePropertyValue, propertyConfigSchema, propertyKey, propertyTypes } from "./schema";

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
    expect(parsePropertyValue("multi_select", { option_ids: ["a", "b"] }).success).toBe(true);
    expect(
      parsePropertyValue("relation", { page_ids: ["e1d00000-0000-4000-8000-000000000102"] })
        .success,
    ).toBe(true);
  });

  it("rechaza valores que no corresponden al tipo", () => {
    expect(parsePropertyValue("number", { number: "dieciséis" }).success).toBe(false);
    expect(parsePropertyValue("image", { asset_id: "no-es-un-id" }).success).toBe(false);
    expect(parsePropertyValue("relation", { page_ids: ["no-es-un-id"] }).success).toBe(false);
    expect(parsePropertyValue("multi_select", { option_id: "a" }).success).toBe(false);
  });
});

describe("propiedad audio", () => {
  it("es un tipo de propiedad y su valor guarda el asset", () => {
    expect(propertyTypes).toContain("audio");
    expect(
      parsePropertyValue("audio", { asset_id: "e1d00000-0000-4000-8000-000000000f90" }).success,
    ).toBe(true);
    expect(parsePropertyValue("audio", { asset_id: null }).success).toBe(true);
    expect(parsePropertyValue("audio", { asset_id: "x" }).success).toBe(false);
  });
});

describe("propiedad fecha", () => {
  it("el valor es un número de día (o vacío) y una precisión", () => {
    expect(propertyTypes).toContain("date");
    expect(parsePropertyValue("date", { day: -41, precision: "day" }).success).toBe(true);
    expect(parsePropertyValue("date", { day: null, precision: "year" }).success).toBe(true);
    expect(parsePropertyValue("date", { day: 1.5, precision: "day" }).success).toBe(false);
    expect(parsePropertyValue("date", { day: 1e13, precision: "day" }).success).toBe(false);
    expect(parsePropertyValue("date", { day: 1, precision: "hora" }).success).toBe(false);
    expect(parsePropertyValue("date", { day: 1 }).success).toBe(false);
  });

  it("la configuración guarda el calendario", () => {
    const id = "e1d00000-0000-4000-8000-000000000f90";
    expect(propertyConfigSchema.parse({ calendar_id: id })).toEqual({ calendar_id: id });
    expect(propertyConfigSchema.safeParse({ calendar_id: "x" }).success).toBe(false);
  });
});
