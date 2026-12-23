import { describe, expect, it } from "vitest";
import { dateLabel, extractTags, groupEntries, pickView } from "./journal-groups";

const entry = (id: string, session: string | null, tags: string[]) => ({
  id,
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

describe("dateLabel", () => {
  it("escribe la fecha en español", () => {
    expect(dateLabel(new Date(2026, 0, 3, 12).toISOString())).toBe("3 de enero de 2026");
  });
});

describe("pickView", () => {
  it("respeta lo guardado, también lo de antes", () => {
    expect(pickView("day", true)).toBe("day");
    expect(pickView("none", true)).toBe("none");
  });
  it("sin nada válido, por capítulo solo si hay capítulos", () => {
    expect(pickView(null, true)).toBe("chapter");
    expect(pickView("raro", false)).toBe("none");
  });
});

describe("groupEntries", () => {
  const list = [
    entry("a", "Sesión 1", ["magia"]),
    entry("b", null, []),
    entry("c", "Sesión 1", ["magia", "plan"]),
  ];
  it("sin agrupar deja todo junto y en orden", () => {
    const [only] = groupEntries(list, "none");
    expect(only?.entries.map((e) => e.id)).toEqual(["a", "b", "c"]);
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
