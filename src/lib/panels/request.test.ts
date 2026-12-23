import { describe, expect, it } from "vitest";
import { PANEL_REQUEST, panelRequestPath } from "./request";

const body = (...args: unknown[]) => JSON.stringify([PANEL_REQUEST, ...args]);

describe("panelRequestPath", () => {
  it("lleva el pedido a la dirección del panel, sin su consulta ni su ancla", () => {
    expect(
      panelRequestPath("/w/eldoria/misiones", body("eldoria", "/w/eldoria/p/la-cueva?a=1#b-2")),
    ).toBe("/w/eldoria/p/la-cueva");
    expect(
      panelRequestPath("/w/eldoria", body("eldoria", "/w/eldoria/fichas/los-lobos/lyra")),
    ).toBe("/w/eldoria/fichas/los-lobos/lyra");
  });

  it("deja en paz lo que no es un panel de ese mundo", () => {
    const here = "/w/eldoria/misiones";
    for (const other of [
      "",
      `["${PANEL_REQUEST}"`,
      '["eldoria","/w/eldoria/mapas"]',
      body(),
      body("eldoria", 3),
      body("eldoria", "/w/eldoria"),
      body("eldoria", "/w/otro/mapas"),
      body("eldoria", "/w/eldoria/imagen/1"),
      body("eldoria", "https://otro.sitio/w/eldoria/mapas"),
      body("otro", "/w/otro/mapas"),
    ])
      expect(panelRequestPath(here, other)).toBeNull();
    expect(panelRequestPath("/panel", body("eldoria", "/w/eldoria/mapas"))).toBeNull();
  });
});
