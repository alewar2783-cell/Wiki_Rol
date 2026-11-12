import { describe, expect, it } from "vitest";
import { editorHref, parseTarget, safeReturnPath, singleParam, targetQuery } from "./targets";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

describe("parseTarget", () => {
  it("bloque con página", () => {
    expect(parseTarget(`bloque:${A}`, B)).toEqual({ kind: "bloque", id: A, pageId: B });
  });
  it("bloque sin página (o con una inválida) -> null", () => {
    expect(parseTarget(`bloque:${A}`, undefined)).toBeNull();
    expect(parseTarget(`bloque:${A}`, "no-uuid")).toBeNull();
  });
  it("mapa y capa no necesitan página", () => {
    expect(parseTarget(`mapa:${A}`, undefined)).toEqual({ kind: "mapa", id: A });
    expect(parseTarget(`capa:${A}`, undefined)).toEqual({ kind: "capa", id: A });
  });
  it("id que no es UUID -> null", () => {
    expect(parseTarget("mapa:no-uuid", undefined)).toBeNull();
  });
  it("tipo desconocido, vacío o sin dos puntos -> null", () => {
    expect(parseTarget(`otra:${A}`, B)).toBeNull();
    expect(parseTarget(undefined, B)).toBeNull();
    expect(parseTarget("", B)).toBeNull();
    expect(parseTarget(A, B)).toBeNull();
  });
});

describe("targetQuery", () => {
  it("bloque lleva la página; mapa y capa solo el destino", () => {
    expect(targetQuery({ kind: "bloque", id: A, pageId: B })).toBe(`para=bloque:${A}&pagina=${B}`);
    expect(targetQuery({ kind: "mapa", id: A })).toBe(`para=mapa:${A}`);
    expect(targetQuery({ kind: "capa", id: A })).toBe(`para=capa:${A}`);
  });
  it("ida y vuelta con parseTarget", () => {
    const t = { kind: "bloque", id: A, pageId: B } as const;
    const params = new URLSearchParams(targetQuery(t));
    expect(parseTarget(params.get("para") ?? undefined, params.get("pagina") ?? undefined)).toEqual(
      t,
    );
  });
});

describe("safeReturnPath", () => {
  const fallback = "/w/eldoria";
  it.each([
    ["//evil.com"],
    ["https://x"],
    ["/w/otro/p/abc"],
    ["/w/eldoria/../x"],
    ["\\x"],
    ["/w/eldoria\\x"],
    ["/w/eldorian"],
    ["/w/eldoria/%2e%2e/x"],
    ["/w/eldoria//x"],
    [""],
    [undefined],
  ])("%s -> /w/eldoria", (raw) => {
    expect(safeReturnPath(raw, "eldoria")).toBe(fallback);
  });
  it("acepta rutas del mismo mundo tal cual", () => {
    expect(safeReturnPath(`/w/eldoria/p/${A}`, "eldoria")).toBe(`/w/eldoria/p/${A}`);
    expect(safeReturnPath("/w/eldoria", "eldoria")).toBe("/w/eldoria");
    expect(safeReturnPath("/w/eldoria?x=1", "eldoria")).toBe("/w/eldoria?x=1");
  });
});

describe("editorHref", () => {
  it("arma la ruta del editor con destino y vuelta codificada", () => {
    const back = `/w/eldoria/p/${A}`;
    const href = editorHref("eldoria", A, { kind: "bloque", id: B, pageId: A }, back);
    expect(href).toBe(
      `/w/eldoria/imagen/${A}/editar?para=bloque:${B}&pagina=${A}&volver=${encodeURIComponent(back)}`,
    );
  });
  it("mapa", () => {
    const href = editorHref("eldoria", A, { kind: "mapa", id: B }, "/w/eldoria/mapas");
    expect(href).toBe(
      `/w/eldoria/imagen/${A}/editar?para=mapa:${B}&volver=${encodeURIComponent("/w/eldoria/mapas")}`,
    );
  });
});

describe("singleParam", () => {
  it("una cadena pasa tal cual", () => {
    expect(singleParam("bloque:x")).toBe("bloque:x");
  });
  it("nada, o un parámetro repetido (lista), no es un valor único", () => {
    expect(singleParam(undefined)).toBeUndefined();
    expect(singleParam(["a", "b"])).toBeUndefined();
    expect(singleParam([])).toBeUndefined();
  });
});
