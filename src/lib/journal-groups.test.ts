import { describe, expect, it } from "vitest";
import { dayOf, extractTags, groupEntries } from "./journal-groups";

const entry = (id: string, day: string, session: string | null, tags: string[]) => ({
  id,
  day,
  session,
  tags,
});

describe("extractTags", () => {
  it("encuentra #palabras sin tildes ni mayúsculas y sin repetir", () => {
    expect(extractTags("Hoy #Importante y #acción; otra vez #importante, no#tag")).toEqual([
      "accion",
      "importante",
    ]);
  });
  it("ignora un # suelto o muy corto", () => {
    expect(extractTags("# solo y #a")).toEqual([]);
  });
});

describe("dayOf", () => {
  it("devuelve año-mes-día con ceros", () => {
    expect(dayOf(new Date(2026, 0, 5, 12).toISOString())).toBe("2026-01-05");
  });
});

describe("groupEntries", () => {
  const list = [
    entry("a", "2026-12-01", "Sesión 1", ["magia"]),
    entry("b", "2026-12-01", null, []),
    entry("c", "2026-12-02", "Sesión 1", ["magia", "plan"]),
  ];
  it("sin agrupar deja todo junto y en orden", () => {
    const [only] = groupEntries(list, "none");
    expect(only?.entries.map((e) => e.id)).toEqual(["a", "b", "c"]);
  });
  it("por día", () => {
    expect(groupEntries(list, "day").map((g) => [g.label, g.entries.length])).toEqual([
      ["2026-12-01", 2],
      ["2026-12-02", 1],
    ]);
  });
  it("por sesión deja lo suelto al final", () => {
    expect(groupEntries(list, "session").map((g) => g.label)).toEqual(["Sesión 1", null]);
  });
  it("por etiqueta pone cada entrada en una sola y lo sin etiqueta al final", () => {
    const groups = groupEntries(list, "tag");
    expect(groups.map((g) => g.label)).toEqual(["magia", null]);
    expect(groups.flatMap((g) => g.entries).length).toBe(3);
  });
});
