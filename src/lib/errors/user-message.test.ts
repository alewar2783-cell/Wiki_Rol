import { describe, expect, test } from "vitest";
import { es } from "@/i18n/es";
import { describeError } from "./user-message";

describe("describeError (lo que ve el jugador)", () => {
  test("usa el código y NUNCA el mensaje técnico", () => {
    const error = Object.assign(new Error('relation "paginas_ocultas_del_gm" does not exist'), {
      digest: "E-7K3QX9",
    });
    const shown = describeError(error);
    expect(shown).toEqual({ title: es.errors.title, body: es.errors.body, code: "E-7K3QX9" });
    expect(JSON.stringify(shown)).not.toContain("paginas_ocultas");
  });

  test("sin código (error de otro tipo): texto fijo y sin código", () => {
    expect(describeError(new Error("secreto")).code).toBeNull();
    expect(describeError("secreto")).toMatchObject({ code: null, body: es.errors.body });
    expect(describeError(null).code).toBeNull();
  });

  test("un código raro se recorta", () => {
    expect(describeError({ digest: "x".repeat(100) }).code).toHaveLength(24);
  });
});
