import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { esDungeons } from "@/i18n/dungeons";
import type { PlayerRow } from "@/lib/dungeons/token-view";
import { TokenPanelView } from "./token-panel";

const t = esDungeons.play.players;
const noop = () => {};

const token = (id: string, participationId: string) => ({
  id,
  participationId,
  label: "x",
  floorId: "f1",
  col: 0,
  row: 0,
});

const rows: PlayerRow[] = [
  {
    participationId: "p1",
    name: "Lyra",
    color: "red",
    token: token("t1", "p1"),
    place: "here",
    floorName: "",
  },
  {
    participationId: "p2",
    name: "Brann",
    color: "blue",
    token: token("t2", "p2"),
    place: "other",
    floorName: "Cripta",
  },
  {
    participationId: "p3",
    name: "<b>Cael</b>",
    color: "green",
    token: null,
    place: "none",
    floorName: "",
  },
];

const render = (extra: Partial<Parameters<typeof TokenPanelView>[0]> = {}) =>
  renderToStaticMarkup(
    <TokenPanelView
      rows={rows}
      rosterFailed={false}
      selectedId={null}
      revealOnEnter
      busy={false}
      onSelect={noop}
      onPut={noop}
      onRemove={noop}
      onPutAll={noop}
      onRevealOnEnter={noop}
      {...extra}
    />,
  );

const tag = (html: string, name: string, attr: string) =>
  new RegExp(`<${name}[^>]*${attr}[^>]*>`).exec(html)?.[0] ?? "";
const isDisabled = (markup: string) => /\sdisabled(=|\s|>)/.test(markup);

describe("TokenPanelView", () => {
  it("lista a cada jugador con su estado: en el plano, en otro piso o sin ficha", () => {
    const html = render();
    expect(html).toContain(t.title);
    expect(tag(html, "li", 'data-token-row="p1"')).toContain('data-token-place="here"');
    expect(html).toContain(t.onPlan);
    expect(html).toContain(t.onFloor("Cripta"));
    expect(html).toContain(t.noToken);
    expect(html).toContain("Lyra");
  });

  it("el nombre del personaje sale como texto, nunca como HTML", () => {
    const html = render();
    expect(html).not.toContain("<b>Cael</b>");
    expect(html).toContain("&lt;b&gt;Cael&lt;/b&gt;");
  });

  it("Poner solo donde la ficha no está en este piso; Quitar solo donde hay ficha", () => {
    const html = render();
    expect(html).not.toContain('data-token-put="p1"');
    expect(html).toContain('data-token-put="p2"');
    expect(html).toContain('data-token-put="p3"');
    expect(html).toContain('data-token-remove="t1"');
    expect(html).toContain('data-token-remove="t2"');
    expect(html).not.toContain('data-token-remove="p3"');
  });

  it("el botón de cada jugador se llama con su nombre y su estado (el texto visible), sin aria-label que lo tape", () => {
    const pick = tag(render(), "button", 'data-token-pick="p1"');
    expect(pick).not.toContain("aria-label");
    expect(render()).toContain(
      `Lyra<span data-token-state="" class="text-wiki-muted block text-xs font-normal">${t.onPlan}`,
    );
  });

  it("traer una ficha de otro piso se llama «Traer»; poner una nueva, «Poner»", () => {
    const html = render();
    expect(html).toContain(t.bringAria("Brann"));
    expect(html).toContain(t.putAria("<b>Cael</b>".replace(/</g, "&lt;").replace(/>/g, "&gt;")));
    expect(html).toContain(`</svg> ${t.bring}</button>`);
    expect(html).toContain(`</svg> ${t.put}</button>`);
  });

  it("la ficha de un jugador inactivo o suelta se lista con su texto y solo se puede quitar", () => {
    const orphans: PlayerRow[] = [
      {
        participationId: "gone",
        name: "Zed",
        color: "grey",
        token: token("tz", "gone"),
        place: "inactive",
        floorName: "",
      },
      {
        participationId: null,
        name: "Trampa",
        color: "grey",
        token: { ...token("ta", "x"), participationId: null },
        place: "loose",
        floorName: "",
      },
    ];
    const html = render({ rows: orphans });
    expect(html).toContain(t.inactiveToken);
    expect(html).toContain(t.looseToken);
    expect(html).toContain('data-token-remove="tz"');
    expect(html).toContain('data-token-remove="ta"');
    expect(html).not.toContain("data-token-pick");
    expect(html).not.toContain("data-token-put=");
    expect(tag(html, "li", 'data-token-row="ta"')).toContain('data-token-place="loose"');
  });

  it("el jugador elegido queda presionado y se muestra qué hacer", () => {
    const html = render({ selectedId: "p2" });
    expect(tag(html, "button", 'data-token-pick="p2"')).toContain('aria-pressed="true"');
    expect(tag(html, "button", 'data-token-pick="p1"')).toContain('aria-pressed="false"');
    expect(html).toContain(t.picked("Brann"));
    expect(render()).not.toContain('data-token-picked=""');
  });

  it("«Poner a todos» se apaga si todos tienen ficha o hay algo en vuelo", () => {
    expect(isDisabled(tag(render(), "button", "data-token-put-all"))).toBe(false);
    expect(isDisabled(tag(render({ busy: true }), "button", "data-token-put-all"))).toBe(true);
    const all = rows.map((row) => ({
      ...row,
      token: token(`t-${row.participationId}`, row.participationId ?? "x"),
    }));
    expect(isDisabled(tag(render({ rows: all }), "button", "data-token-put-all"))).toBe(true);
    expect(isDisabled(tag(render({ busy: true }), "button", 'data-token-put="p3"'))).toBe(true);
  });

  it("una ficha que todavía no tiene su id real no se puede quitar", () => {
    const fresh: PlayerRow[] = [{ ...rows[0]!, token: token("new:p1", "p1") }];
    expect(isDisabled(tag(render({ rows: fresh }), "button", 'data-token-remove="new:p1"'))).toBe(
      true,
    );
  });

  it("el interruptor «Revelar al entrar» refleja el valor", () => {
    expect(tag(render(), "input", "data-tokens-reveal-on-enter")).toContain("checked");
    expect(
      tag(render({ revealOnEnter: false }), "input", "data-tokens-reveal-on-enter"),
    ).not.toContain("checked");
    expect(render()).toContain(esDungeons.play.revealOnEnter);
  });

  it("si no se pudo leer la lista avisa, en vez de decir que no hay jugadores", () => {
    const html = render({ rows: [], rosterFailed: true });
    expect(html).toContain(t.readFailed);
    expect(html).not.toContain(t.empty);
  });

  it("sin jugadores en la partida lo dice", () => {
    const html = render({ rows: [] });
    expect(html).toContain(t.empty);
    expect(html).not.toContain(t.readFailed);
  });
});
