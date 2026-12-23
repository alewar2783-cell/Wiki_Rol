import { describe, expect, it } from "vitest";
import { gmAttention, playerAttention } from "./attention";

const sheet = (sheetId: string, count: number) => ({ sheetId, characterName: "Lyra", count });

describe("para atender", () => {
  it("sin nada pendiente no hay renglones", () => {
    expect(gmAttention("eldoria", 0, [sheet("a", 0)])).toEqual([]);
    expect(playerAttention("eldoria", [sheet("a", 0)])).toEqual([]);
  });

  it("el GM ve las solicitudes y el total de entregas", () => {
    expect(gmAttention("eldoria", 2, [sheet("a", 1), sheet("b", 2)])).toEqual([
      {
        kind: "request",
        text: "2 solicitudes de conocimiento pendientes",
        href: "/w/eldoria/solicitudes",
      },
      { kind: "delivery", text: "3 entregas de objetos sin aceptar", href: "/w/eldoria/fichas" },
    ]);
  });

  it("con una sola ficha, la entrega lleva a esa ficha", () => {
    expect(gmAttention("eldoria", 0, [sheet("a", 1), sheet("b", 0)])[0]?.href).toBe(
      "/w/eldoria/fichas/a",
    );
  });

  it("el jugador ve lo que le ofrecieron, por ficha", () => {
    expect(playerAttention("eldoria", [sheet("a", 1)])).toEqual([
      { kind: "delivery", text: "Lyra: 1 objeto que te ofrecieron", href: "/w/eldoria/fichas/a" },
    ]);
  });
});
