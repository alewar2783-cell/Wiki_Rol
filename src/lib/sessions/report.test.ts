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
