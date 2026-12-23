import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { esDungeons } from "@/i18n/dungeons";
import type { Token } from "@/lib/dungeons/tokens";
import { TokenMarks, type TokenLayer } from "./token-marks";

const token = (id: string, extra: Partial<Token> = {}): Token => ({
  id,
  participationId: `p-${id}`,
  label: "Lyra del Bosque",
  floorId: "f1",
  col: 2,
  row: 3,
  ...extra,
});

const render = (layer: Partial<TokenLayer> = {}) =>
  renderToStaticMarkup(
    <svg>
      <TokenMarks
        cell={40}
        layer={{
          items: [token("t1")],
          colors: { "p-t1": "red" },
          offsets: { t1: { dx: 0, dy: 0 } },
          ...layer,
        }}
      />
    </svg>,
  );

const tag = (html: string, attr: string) =>
  new RegExp(`<g[^>]*${attr}[^>]*>`).exec(html)?.[0] ?? "";

describe("TokenMarks", () => {
  it("dibuja un círculo con las iniciales, el color del jugador y los datos de la ficha", () => {
    const html = render();
    const group = tag(html, "data-token-id");
    expect(group).toContain('data-token-id="t1"');
    expect(group).toContain('data-token-participation="p-t1"');
    expect(group).toContain("translate(100 140)");
    expect(html).toContain('fill="red"');
    expect(html).toContain(">LD<");
    expect(html).toContain(esDungeons.play.players.tokenName("Lyra del Bosque"));
  });

  it("sin manejador son solo para mirar (no atrapan el puntero)", () => {
    const group = tag(render(), "data-token-id");
    expect(group).toContain('pointer-events="none"');
    expect(group).toContain('role="img"');
  });

  it("con manejador se arrastran, pero sin fingir un botón: no reciben el foco del teclado", () => {
    const group = tag(render({ onPointerDown: () => {} }), "data-token-id");
    expect(group).toContain('role="img"');
    expect(group).not.toContain("tabindex");
    expect(group).not.toContain('pointer-events="none"');
    expect(group).toContain("cursor:grab");
  });

  it("dos fichas en la misma casilla se dibujan corridas, una de la otra", () => {
    const html = render({
      items: [token("t1"), token("t2")],
      colors: { "p-t1": "red", "p-t2": "blue" },
      offsets: { t1: { dx: 0, dy: 0 }, t2: { dx: 0.1, dy: 0.1 } },
    });
    expect(tag(html, 'data-token-id="t1"')).toContain("translate(100 140)");
    expect(tag(html, 'data-token-id="t2"')).toContain("translate(104 144)");
  });

  it("la que se arrastra va donde está el puntero y se dibuja al final", () => {
    const html = render({
      items: [token("t1"), token("t2", { col: 5 })],
      colors: {},
      offsets: {},
      dragging: { id: "t1", x: 33, y: 44 },
    });
    expect(tag(html, 'data-token-id="t1"')).toContain("translate(33 44)");
    expect(tag(html, 'data-token-id="t1"')).toContain("data-token-dragging");
    expect(html.indexOf('data-token-id="t1"')).toBeGreaterThan(html.indexOf('data-token-id="t2"'));
  });

  it("una ficha suelta (sin participación) usa un color neutro", () => {
    const html = render({ items: [token("t1", { participationId: null })], colors: {} });
    expect(html).toContain("var(--wiki-text-muted)");
    expect(tag(html, "data-token-id")).not.toContain("data-token-participation");
  });

  it("el jugador elegido lleva un aro", () => {
    expect(render({ selectedParticipationId: "p-t1" })).toContain("var(--wiki-accent)");
    expect(render({ selectedParticipationId: "otro" })).not.toContain("var(--wiki-accent)");
  });

  it("el texto de la ficha sale como texto, nunca como HTML", () => {
    const html = render({ items: [token("t1", { label: "<img src=x>" })] });
    expect(html).not.toContain("<img src=x>");
  });
});
