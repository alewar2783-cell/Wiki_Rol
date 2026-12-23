import { describe, expect, it } from "vitest";
import { plainText } from "@/lib/blocks/plain-text";
import {
  crumbsLabel,
  mentionAlias,
  mentionItems,
  mentionQuery,
  normalize,
  type PageOption,
  parseAliases,
  splitBlockQuery,
} from "./mentions";

const page = (title: string, extra: Partial<PageOption> = {}): PageOption => ({
  id: `id-${title}`,
  title,
  icon: null,
  pageKind: "page",
  matchedAlias: null,
  crumbs: [],
  ...extra,
});

describe("normalize", () => {
  it("quita tildes, mayúsculas y espacios de más", () => {
    expect(normalize("  Áldric   III ")).toBe("aldric iii");
    expect(normalize("Peñón")).toBe("penon");
  });
});

describe("mentionQuery", () => {
  it("quita los ]] de cierre y los espacios de más", () => {
    expect(mentionQuery("Aldric III]]")).toBe("Aldric III");
    expect(mentionQuery("  Puerto   Niebla ")).toBe("Puerto Niebla");
  });
});

describe("mentionAlias", () => {
  it("lo que va después de la barra es el alias, y no se busca", () => {
    expect(mentionQuery("Mímicos|un  mímico]]")).toBe("Mímicos");
    expect(mentionAlias("Mímicos|un  mímico]]")).toBe("un mímico");
    expect(mentionAlias("Mímicos|")).toBeNull();
    expect(mentionAlias("Mímicos")).toBeNull();
  });
});

describe("mentionItems", () => {
  it("ofrece crear la página si ninguna se llama exactamente así", () => {
    expect(mentionItems([page("Aldric III")], "Aldric").at(-1)).toEqual({
      kind: "create",
      title: "Aldric",
    });
  });

  it("no ofrece crear si ya existe (sin importar tildes ni mayúsculas)", () => {
    const items = mentionItems([page("Áldric")], "aldric");
    expect(items).toHaveLength(1);
    expect(items[0]?.kind).toBe("page");
  });

  it("sin texto solo muestra las páginas", () => {
    expect(mentionItems([page("Mapa")], "  ")).toEqual([{ kind: "page", ...page("Mapa") }]);
  });
});

describe("crumbsLabel", () => {
  it("muestra los tramos ocultos como ???", () => {
    expect(crumbsLabel([{ id: "1", title: "Lugares" }, { hidden: true }])).toBe("Lugares › ???");
  });
});

describe("parseAliases", () => {
  it("separa por comas y renglones, sin vacíos ni repetidos", () => {
    expect(parseAliases("Rey Aldric, rey  aldric\nEl Viejo,, ")).toEqual([
      "Rey Aldric",
      "El Viejo",
    ]);
  });
});

describe("plainText con menciones", () => {
  const doc = (attrs: Record<string, unknown>) => ({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "mention", attrs }] }],
  });

  it("una mención cuenta como texto (el bloque no está vacío)", () => {
    expect(plainText(doc({ page_id: "x", title: "Aldric" }))).toBe("@Aldric");
  });

  it("una mención oculta se lee como ???", () => {
    expect(plainText(doc({ hidden: true }))).toBe("???");
  });
});

describe("menciones a bloques (F6.5, NAV-09)", () => {
  it("«Aldric › Trasf» o «Aldric>Trasf»: busca bloques de esa página", () => {
    expect(splitBlockQuery("Aldric › Trasf")).toEqual({ page: "Aldric", block: "Trasf" });
    expect(splitBlockQuery("Aldric>")).toEqual({ page: "Aldric", block: "" });
    expect(splitBlockQuery("Rey Aldric > La guerra]]")).toEqual({
      page: "Rey Aldric",
      block: "La guerra",
    });
  });

  it("sin › ni >, o sin página delante, busca páginas", () => {
    expect(splitBlockQuery("Aldric")).toBeNull();
    expect(splitBlockQuery("> Trasfondo")).toBeNull();
  });

  it("su texto es «@Aldric › Trasfondo»", () => {
    const doc = {
      type: "doc",
      content: [
        {
          type: "mention",
          attrs: { page_id: "p", title: "Aldric", block_id: "b", block_label: "Trasfondo" },
        },
      ],
    };
    expect(plainText(doc)).toBe("@Aldric › Trasfondo");
  });
});
