import { describe, expect, it } from "vitest";
import { auditChanges, describeSheetChange, IDLE_MS, reportText, sessionEnd } from "./report";

describe("sessionEnd", () => {
  const now = Date.parse("2026-11-02T20:00:00Z");
  const ago = (ms: number) => new Date(now - ms).toISOString();

  it("una sesión terminada acaba cuando terminó", () => {
    expect(sessionEnd({ endedAt: ago(1000), auto: true, lastActivityAt: ago(5000) }, now)).toBe(
      ago(1000),
    );
  });

  it("una automática con 3 h sin actividad ya se da por cerrada", () => {
    const last = ago(IDLE_MS + 1);
    expect(sessionEnd({ endedAt: null, auto: true, lastActivityAt: last }, now)).toBe(last);
    expect(sessionEnd({ endedAt: null, auto: true, lastActivityAt: ago(60_000) }, now)).toBeNull();
  });

  it("una del GM sigue en curso hasta que la termine", () => {
    expect(
      sessionEnd({ endedAt: null, auto: false, lastActivityAt: ago(IDLE_MS * 2) }, now),
    ).toBeNull();
  });
});

describe("describeSheetChange", () => {
  it("campos de ficha: antes → después, según su tipo", () => {
    const field = (kind: string, value: unknown) => ({ label: "Campo", kind, value });
    const change = (kind: string, from: unknown, to: unknown) =>
      describeSheetChange("sheet_field", field(kind, from), field(kind, to));
    expect(change("number", { number: 16 }, { number: 17 })).toEqual(["Campo: 16 → 17"]);
    expect(change("number", {}, { number: 2.5 })).toEqual(["Campo: — → 2,5"]);
    expect(change("number", { number: 1 }, { number: 1, override: 9 })).toEqual(["Campo: 1 → 9"]);
    expect(change("resource", { current: 9, max: 10 }, { current: 8, max: 10 })).toEqual([
      "Campo: 9/10 → 8/10",
    ]);
    expect(change("training", { current: 0, target: null }, { current: 1, target: null })).toEqual([
      "Campo: 0/? → 1/?",
    ]);
    expect(change("status", { on: false }, { on: true })).toEqual(["Campo: sí"]);
    expect(change("checkbox", { checked: true }, { checked: false })).toEqual(["Campo: no"]);
    expect(change("text", { text: "a" }, { text: "b" })).toEqual(["Campo: a → b"]);
    expect(change("dice", {}, { notation: "D34" })).toEqual(["Campo: — → D34"]);
  });

  it("contadores y barras: antes → después", () => {
    expect(
      describeSheetChange("counter", { label: "Vida", value: 10 }, { label: "Vida", value: 7 }),
    ).toEqual(["Vida: 10 → 7"]);
    expect(
      describeSheetChange("progress", { label: "Maná", value: 3 }, { label: "Maná", value: 1.5 }),
    ).toEqual(["Maná: 3 → 1,5"]);
    expect(describeSheetChange("counter", null, { value: 2 })).toEqual(["?: 0 → 2"]);
  });

  it("casillas: solo las que cambiaron", () => {
    const before = {
      items: [
        { key: "veneno", label: "Envenenada", on: false },
        { key: "ciega", label: "Cegada", on: true },
      ],
    };
    const after = {
      items: [
        { key: "veneno", label: "Envenenada", on: true },
        { key: "ciega", label: "Cegada", on: true },
      ],
    };
    expect(describeSheetChange("status_list", before, after)).toEqual(["Envenenada: sí"]);
    expect(describeSheetChange("status_list", after, before)).toEqual(["Envenenada: no"]);
  });

  it("otros bloques no cuentan", () => {
    expect(describeSheetChange("paragraph", {}, {})).toEqual([]);
  });
});

describe("auditChanges", () => {
  it("lista lo que cambió, sin columnas internas", () => {
    expect(
      auditChanges(
        { id: "1", title: "Antes", visibility: "gm", updated_at: "x", eff_visibility: "gm" },
        { id: "1", title: "Después", visibility: "all", updated_at: "y", eff_visibility: "all" },
      ),
    ).toEqual([
      { field: "title", before: "Antes", after: "Después" },
      { field: "visibility", before: "gm", after: "all" },
    ]);
  });

  it("al crear o borrar, un lado está vacío; los valores largos se recortan", () => {
    const long = "x".repeat(200);
    const [change] = auditChanges(null, { title: long });
    expect(change?.before).toBe("—");
    expect(change?.after).toHaveLength(80);
    expect(auditChanges({ content: { value: 1 } }, undefined)).toEqual([
      { field: "content", before: '{"value":1}', after: "—" },
    ]);
  });
});

describe("reportText", () => {
  it("un título por apartado; los apartados vacíos no salen", () => {
    expect(
      reportText("Sesión 3: La cripta", [
        { heading: "Tiradas", lines: [{ time: "18:42", text: "Lyra (Ana) · Ataque: 17" }] },
        { heading: "Revelaciones", lines: [] },
      ]),
    ).toBe("Sesión 3: La cripta\n\n## Tiradas\n- 18:42 · Lyra (Ana) · Ataque: 17");
  });
});
