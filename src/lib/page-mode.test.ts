import { describe, expect, it } from "vitest";
import { isBlankPage, latestDate, startsInEdit, timeAgo, visibleCrumbs } from "./page-mode";

const noBox = { images: [], properties: [] };
const paragraph = (text?: string) => ({
  type: "paragraph",
  content: text
    ? { rich: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] } }
    : {},
  children: [],
});

describe("visibleCrumbs", () => {
  it("omite los ancestros ocultos sin dejar rastro", () => {
    const crumbs = [
      { id: "a", title: "Lugares" },
      { hidden: true as const },
      { id: "c", title: "Torre" },
    ];
    expect(visibleCrumbs(crumbs)).toEqual([crumbs[0], crumbs[2]]);
  });

  it("queda vacía si todos están ocultos", () => {
    expect(visibleCrumbs([{ hidden: true as const }])).toEqual([]);
  });
});

describe("isBlankPage", () => {
  it("sin bloques, o solo con párrafos sin nada", () => {
    expect(isBlankPage([], noBox)).toBe(true);
    expect(isBlankPage([paragraph(), paragraph()], noBox)).toBe(true);
  });

  it("no, si hay texto, otro tipo de bloque o recuadro de datos", () => {
    expect(isBlankPage([paragraph("Hola")], noBox)).toBe(false);
    expect(isBlankPage([{ type: "divider", content: {}, children: [] }], noBox)).toBe(false);
    expect(isBlankPage([], { images: [], properties: [{}] })).toBe(false);
    expect(isBlankPage([], { images: [{}], properties: [] })).toBe(false);
  });
});

describe("startsInEdit", () => {
  const read = { blank: false, justCreated: false, draft: false, sessionSummary: false };

  it("una página con contenido se abre para leer", () => {
    expect(startsInEdit(read)).toBe(false);
  });

  it.each(["blank", "justCreated", "draft", "sessionSummary"] as const)(
    "se abre en edición: %s",
    (reason) => {
      expect(startsInEdit({ ...read, [reason]: true })).toBe(true);
    },
  );
});

describe("última edición", () => {
  const now = Date.parse("2026-03-10T12:00:00Z");

  it("toma la fecha más nueva", () => {
    expect(latestDate([null, "2026-03-01T00:00:00Z", "2026-03-09T00:00:00Z"])).toBe(
      "2026-03-09T00:00:00Z",
    );
    expect(latestDate([undefined])).toBeNull();
  });

  it("la dice en palabras", () => {
    expect(timeAgo("2026-03-10T11:59:40Z", now)).toBeNull();
    expect(timeAgo("2026-03-10T09:00:00Z", now)).toBe("hace 3 horas");
    expect(timeAgo("2026-03-09T11:00:00Z", now)).toBe("ayer");
    expect(timeAgo("2026-03-05T11:00:00Z", now)).toBe("hace 5 días");
  });
});
