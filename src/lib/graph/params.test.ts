import { describe, expect, it } from "vitest";
import { graphHref, parseGraphParams } from "./params";

const ID = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

describe("parseGraphParams", () => {
  it("sin nada da los valores por defecto", () => {
    expect(parseGraphParams({})).toEqual({
      collectionIds: [],
      focus: null,
      hops: 1,
      orphans: false,
    });
  });

  it("acota los saltos a 1..3 y cae a 1 si no es un entero", () => {
    expect(parseGraphParams({ saltos: "99" }).hops).toBe(3);
    expect(parseGraphParams({ saltos: "0" }).hops).toBe(1);
    expect(parseGraphParams({ saltos: "abc" }).hops).toBe(1);
    expect(parseGraphParams({ saltos: "2" }).hops).toBe(2);
  });

  it("de las colecciones se queda solo con los uuid válidos (máx. 10)", () => {
    expect(parseGraphParams({ c: `no-uuid,${ID}` }).collectionIds).toEqual([ID]);
    const many = Array.from(
      { length: 15 },
      (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    );
    expect(parseGraphParams({ c: many.join(",") }).collectionIds).toHaveLength(10);
  });

  it("foco repetido toma el primero válido", () => {
    expect(parseGraphParams({ foco: ["x", ID, OTHER] }).focus).toBe(ID);
    expect(parseGraphParams({ foco: "nope" }).focus).toBeNull();
  });

  it("huerfanas solo vale con 1", () => {
    expect(parseGraphParams({ huerfanas: "quizas" }).orphans).toBe(false);
    expect(parseGraphParams({ huerfanas: "1" }).orphans).toBe(true);
  });
});

describe("graphHref", () => {
  it("omite lo que está en su valor por defecto", () => {
    expect(graphHref("eldoria", {})).toBe("/w/eldoria/grafo");
    expect(graphHref("eldoria", { hops: 1, orphans: false, collectionIds: [], focus: null })).toBe(
      "/w/eldoria/grafo",
    );
  });

  it("escribe foco y saltos", () => {
    expect(graphHref("eldoria", { focus: ID, hops: 2 })).toBe(
      `/w/eldoria/grafo?foco=${ID}&saltos=2`,
    );
  });

  it("codifica los valores: un foco con & no añade parámetros", () => {
    const href = graphHref("eldoria", { focus: "a&b=1" });
    expect(href).toBe("/w/eldoria/grafo?foco=a%26b%3D1");
    expect(new URL(href, "http://x").searchParams.get("saltos")).toBeNull();
    expect([...new URL(href, "http://x").searchParams.keys()]).toEqual(["foco"]);
  });

  it("codifica el slug y cada colección, pero deja la coma separadora", () => {
    expect(graphHref("a/b?x", {})).toBe("/w/a%2Fb%3Fx/grafo");
    expect(graphHref("eldoria", { collectionIds: ["x&saltos=3", "y"] })).toBe(
      "/w/eldoria/grafo?c=x%26saltos%3D3,y",
    );
  });

  it("escribe colecciones y huérfanas", () => {
    expect(graphHref("eldoria", { collectionIds: [ID, OTHER], orphans: true })).toBe(
      `/w/eldoria/grafo?c=${ID},${OTHER}&huerfanas=1`,
    );
  });
});
